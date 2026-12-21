# Step 2 Report — Trading Cost Engine

- **Branch:** `step-2-cost-engine` (from `cc6bcd5`). Not committed yet.
- **Design:** [`docs/architecture/TRADING_COST_ENGINE.md`](../architecture/TRADING_COST_ENGINE.md)
- **Scope:** standalone engine, storage, API, scheduler job and tests. **Not** integrated into backtesting (Step 3) or paper trading (Step 4), as the roadmap requires.
- **Safety:** only the public `GET /api/v3/depth` endpoint is added. No API key, no signed request, no order endpoint. The existing order-capability scan in the quality gate still passes.

## 1. What was built

| Area | Files |
|---|---|
| Pure engine (Decimal, no I/O) | `src/app/costs/engine.py` |
| Scenario params and hashing | `src/app/costs/params.py` |
| Service (DB and Binance public data) | `src/app/costs/service.py` |
| API `/api/costs/*` | `src/app/api/costs.py`, registered in `src/app/main.py` |
| Public depth fetch | `src/app/collector/binance_client.py` (`fetch_depth`) |
| Snapshot job, every 5 min, 4 symbols | `src/app/scheduler/data_scheduler.py` (`run_cost_snapshots`) |
| Tables and seeds | `src/alembic/versions/0003_trading_cost_engine.py`, `src/app/database/models.py` |
| Tests | `src/tests/test_cost_engine.py` (21), `src/tests/test_cost_service.py` (30) |

### Requirement coverage

| Roadmap requirement | How it is met |
|---|---|
| Buy and sell fees, configurable rate | `fee_schedules` table with maker and taker rates. Taker for crossing orders, maker for passive limits. |
| Fee asset | Base asset on a BUY and quote asset on a SELL (what Binance charges), or BNB with the discount. A BNB amount is only reported when a BNB price exists. |
| Per-pair or per-tier fees | Lookup by `symbol` and `account_tier` at time `t`. A symbol-specific row wins over the NULL default. |
| No single hardcoded rate | Rates live only in versioned rows. Seeds are per pair and flagged unconfirmed. |
| Best bid, best ask, mid, spread, spread % | `market_snapshots` (observed), plus spread bps statistics per window |
| Expected vs simulated price, BUY and SELL, configurable models | mid → touch → VWAP → simulated price. Scenario multipliers and fallbacks come from `cost_assumption_sets`. |
| Market impact as an estimate | Square-root model on the chosen timeframe's closed candles, tagged `ESTIMATED` |
| No double counting | Disjoint price segments. Impact = `max(0, model − book slippage)`. |
| Gross PnL, net PnL, net return % | `round_trip()`. The identity `net = (P_exit − P_entry)·Q − fees` is tested. |
| Configured, observed and estimated kept apart | A per-component `provenance` map: CONFIGURED / OBSERVED / DERIVED_FROM_OBSERVED / ESTIMATED / ASSUMED / NOT_APPLIED / UNAVAILABLE, plus warnings |
| Save the assumptions and snapshot per simulated trade | `trade_cost_records` has foreign keys to the snapshot, assumption set and fee schedule. In Step 2 it is written by `/estimate` with `record: true`. |
| Reproducible history | Assumption sets are immutable, with a SHA-256 hash checked on every use. Fees are looked up by effective date. Snapshots are taken at or before `at`, never after. A test proves the same result after new data and a new version arrive. |
| BTC, ETH, SOL, BNB and 1H, 4H, 1D | Symbol and timeframe are validated. Market statistics are tested for all three timeframes. |

## 2. Evidence

### Tests

`make test` (Postgres 16 on :55432): **101 passed** (50 before Step 2, plus 51 new).

| Check | Result |
|---|---|
| Hand-computed BUY and SELL legs | Book asks 101/102 with mid 100 and quantity 2: VWAP 101.5, spread 2, slippage 1, fee 0.203 paid in BTC (0.002) |
| Round-trip identity | Gross 20, costs 6.42, net 13.58, equal to `(P_exit − P_entry)·Q − fees` |
| 300 random books | All costs ≥ 0; BUY price ≥ mid ≥ SELL price; identity holds within 1e-15; buying and selling on the same book loses exactly the total cost |
| Partial depth, marketable limit, passive limit | `INSUFFICIENT_DEPTH`, `LIMIT_NOT_REACHED` and `ASSUMED_FULL_FILL` raised; spread cost is negative for a price improvement |
| Missing data | No book: `NO_ORDER_BOOK` and every component `ASSUMED`. No candles: `NO_VOLUME_DATA` and impact `UNAVAILABLE`. Nothing at all: HTTP 503 `NO_MARKET_DATA`. |
| Seeds | Migration values equal `params.SCENARIOS_V1`; stored hashes match; 4 per-pair fee rows, all unconfirmed |
| Tampering | Editing params in the DB is refused (`ASSUMPTIONS_TAMPERED`), and `hash_valid=false` shows in the API |
| API validation | Unknown symbol 400, 15m timeframe 422, both or neither of quantity and notional 422, LIMIT without a price 400 |

### Migrations and lint

- **Migrations:** `alembic check` reports no drift. Upgrade → downgrade to base → upgrade works, and the round trip recreates the seeds rather than duplicating them.
- **`test_migrations.py`:** now reads the head revision from the scripts instead of hardcoding `"0002"`.
- **pyflakes:** the new and changed files are clean. The whole `app/` has 24 warnings both before and after this change, all pre-existing unused imports.

### Mutation tests

Each code change below was applied, the tests were run, and the code was restored.

| Mutation | Result |
|---|---|
| Impact counted in full (double counting) | caught |
| Fee asset on a BUY switched to quote | caught |
| BNB discount removed | caught |
| Snapshots after `at` allowed (look-ahead) | caught |
| Hash check removed | caught |
| `is_closed` filter removed in candle statistics | not caught. This mutation changes nothing, because the `close_time <= at` filter already excludes the forming candle. |

### Live check (Docker stack, real Binance public data, 2026-12-21)

- Migration `0003` was applied at startup.
- `POST /api/costs/snapshots/capture` captured all 4 symbols. Spread: BTC 0.0022 bps, ETH 0.066 bps, SOL 1.69 bps, BNB 2.25 bps.
- The scheduled job ran on its own at 04:34:13 UTC.
- `POST /estimate` for BTC, BUY 1000 USDT, NORMAL scenario:

  | Component | Value |
  |---|---|
  | Spread | 0.0001 USDT |
  | Slippage | 0 (filled at the first level) |
  | Impact (estimated) | 0.020 USDT |
  | Fee | 1.00 USDT |
  | **Total** | **10.2 bps** |

  Warning: `FEE_SCHEDULE_UNCONFIRMED`.

  At these order sizes **fees dominate**. Spread and slippage on BTC and ETH are almost negligible; SOL and BNB spreads are about 1.7–2.2 bps.

## 3. Changes to existing code

All changes are additive.

- **`tests/conftest.py`:** the per-test truncate now keeps migration seed rows and removes only the rows that tests add. Previously it would have wiped the fee and scenario seeds.
- **Cost API errors:** returned as `{"detail": "CODE: message"}`, the same string shape as the rest of the API, so the frontend's `extractErrorMessage` displays them.

## 4. Owner decisions needed

1. **Confirm fee rates.** The seed is 0.1 % maker / 0.1 % taker with a 25 % BNB discount, Binance.com Regular tier. The source is third-party reports, not Binance's official fee page.
   - Until confirmed, every estimate carries `FEE_SCHEDULE_UNCONFIRMED`.
   - If your account has a different tier or pays fees in BNB, a new `fee_schedules` row is needed. It is not edited in place.
2. **Historical cost data (Step 3).** Binance has no public historical order books, so backtests before snapshot recording began can only use either:
   - (a) `ASSUMED` fallbacks, or
   - (b) values calibrated from the snapshots now being recorded.

   Recommendation: record for at least 1–2 weeks, then calibrate (b). Until then, use (a) and label it.
3. **Fill price at approval (Step 4).** Still open from the gap analysis.

## 5. Known limitations

These are also in the design doc, §7.

- The impact coefficient `k` and the fallback bps are uncalibrated placeholders. They are always labelled `ESTIMATED` or `ASSUMED`.
- There is no snapshot retention job yet. Growth is about 1,150 rows a day, a few MB.
- No frontend for costs yet. That is Step 6.

## 6. How to run

```bash
cd src
make test                                   # 101 tests
curl -XPOST localhost:8000/api/costs/snapshots/capture
curl -XPOST localhost:8000/api/costs/estimate -H 'content-type: application/json' \
  -d '{"symbol":"BTCUSDT","side":"BUY","notional_quote":"1000","scenario":"NORMAL"}'
curl -XPOST localhost:8000/api/costs/round-trip -H 'content-type: application/json' \
  -d '{"symbol":"ETHUSDT","notional_quote":"1000","exit_mid":"5000","scenario":"CONSERVATIVE"}'
```
