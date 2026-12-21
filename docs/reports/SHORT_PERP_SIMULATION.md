# SHORT paper trades simulated as USD-M perpetuals

Date: 2026-12-21. Branch `enable-short`. Migrations `0007` (strategy v2 = v1 + `allow_short`) and `0008` (this change).

Paper trading only. Every futures input comes from Binance **public** endpoints (`/fapi/v1/depth`, `/fapi/v1/fundingRate`). There are no keys, no account access and no order submission.

## Why

Binance Spot cannot short. Before this change, a v2 SHORT would have been simulated with the Spot order book and Spot fees (0.1 %) and no carry. In practice, shorting on Binance means USD-M perpetual futures, where fees are lower and funding is paid or received every 8 hours.

## Model

| Aspect | LONG | SHORT |
|---|---|---|
| Market | `SPOT` | `USDM_PERP`, 1x (no leverage) |
| Fees | Spot schedule, 0.1 % / 0.1 % | Perp schedule, 0.02 % maker / 0.05 % taker, 10 % BNB discount |
| Book shape (spread, depth, slippage) | Spot snapshot | Perp snapshot, recentred on the spot reference |
| Reference prices (entry, SL/TP, gross PnL) | Spot | Spot |
| Carry | none | Funding from stored public history |
| Net PnL | gross − costs | gross − costs + funding |

- **Fees are unconfirmed.** Both the spot and perp rates come from third-party sources (`is_confirmed=false`). The owner should check them against Binance's official fee page.
- **Funding sign:** a position of signed size q receives −q × rate × mark price. A SHORT receives funding when the rate is positive.
- **Funding window:** an event counts if `entry < funding_time <= exit`, i.e. the position is open at that instant.
- **Funding mark price:** the event's own mark price is used. When it is missing, the last closed 1h spot close is used instead and the trade is flagged `FUNDING_MARK_FROM_SPOT_CANDLE`.
- **Funding coverage:** if the stored data does not cover the holding period, the trade is flagged `FUNDING_DATA_INCOMPLETE` and counted. It is never silently treated as zero.
- **Funding sync timing:** funding is synced every 15 minutes. It is also synced right before an exit check that has open perp positions, and before a manual close, so a close settles every event that has already happened.
- **Funding is carry, not a cost.** It is applied identically in every backtest scenario, including `NO_COSTS`, and it is never scaled by cost stresses.
- **Entry safeguard:** a SHORT entry is refused (`NO_PERP_ORDER_BOOK` / `STALE_PERP_ORDER_BOOK`) unless a fresh perp book is available.
- **Basis:** the perp−spot basis is recorded at entry and exit (`entry_basis_bps` / `exit_basis_bps`) but not traded. On 2026-12-21 it was −8 to +8 bps.

## Known limitations

- **Gross PnL uses spot prices.** Any change in the perp basis during the holding period is not included. It is measured going forward via the basis columns.
- **Backtests have no historical perp order books.** Backtests use the fallback spread and slippage, exactly as for spot.
- **No liquidation model.** It is not needed at 1x with a stop-loss 1–2 % away; a 1x short liquidates near +100 %.

## Data on the live system after deploy

- Perp books are captured every 5 minutes next to the spot books.
- **Funding history:** 1,185 events per symbol (2025-11-21 → now). None is missing a mark price.

Mean funding rate per 8 hours:

| Symbol | Mean rate |
|---|---|
| BTC | +0.0032 % |
| ETH | +0.0022 % |
| BNB | +0.0025 % |
| SOL | +0.0001 % |

## Backtest: v2 (LONG+SHORT) vs v1 (LONG only), 2026-02-01 → 2026-12-20

Equity is 10,000 and risk is 0.5 % per trade. In the tables, Net and Max DD are for the NORMAL scenario.

### v1 (LONG only)

| Symbol | Trades | Net (USDT) | Profit factor | Max DD |
|---|---|---|---|---|
| BTC | 93 | −1,630 | 0.59 | 18.8 % |
| ETH | 75 | −781 | 0.74 | 10.8 % |
| SOL | 82 | −1,000 | 0.70 | 12.5 % |
| BNB | 90 | −1,621 | 0.58 | 17.2 % |

### v2 (LONG+SHORT)

| Symbol | Trades (of which SHORT) | Net, no costs (USDT) | Net, NORMAL (USDT) | Profit factor | Funding (USDT) | Max DD |
|---|---|---|---|---|---|---|
| BTC | 332 (239) | +862 | −2,624 | 0.77 | +51 | 33.8 % |
| ETH | 293 (218) | +205 | −1,853 | 0.82 | +18 | 22.1 % |
| SOL | 357 (275) | −63 | −2,283 | 0.81 | +5 | 29.0 % |
| BNB | 359 (269) | +847 | −2,777 | 0.78 | +58 | 32.4 % |

**Reading:**

- v2 trades about 4x as often.
- Before costs it has a thin gross edge on BTC, BNB and ETH (profit factor 1.02–1.08 without costs).
- Costs on about 300+ round trips per symbol erase that edge in every scenario, OPTIMISTIC included. NORMAL net is about −19 % to −28 % of equity, worse than v1.
- Funding is a small positive contribution (+5 to +58 USDT).
- No strategy parameter was changed to improve these numbers.

Integrity after the runs: `per-trade net = gross - costs + funding` PASS on 73 runs / 2,972 trades with 0 violations; scenario consistency PASS.

## Tests

- New or updated tests:
  - `tests/test_funding.py`: 15 tests covering settlement signs, window, coverage, mark fallback, perp fees and funding in backtests, carry vs cost, sync backfill/pagination/idempotency, and a full DB backtest with SHORT on perp.
  - SHORT paper tests in `tests/test_paper_execution.py`: perp book shape and fees, refusal without a fresh perp book, funding received and paid, missing-data flag, accrued funding in the positions API, LONG unaffected.
- Migrations: `0008` up → down → up on the test DB; `alembic check` clean.
- **Full backend suite: 240 passed.**
