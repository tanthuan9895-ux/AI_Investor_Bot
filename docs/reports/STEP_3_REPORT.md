# Step 3 Report — Cost Engine in Backtesting

- **Branch:** `step-3-backtest-costs` (from `da07209`, Step 2). Not committed yet.
- **Design:** [`TRADING_COST_ENGINE.md` §8](../architecture/TRADING_COST_ENGINE.md#8-backtest-integration-step-3)
- **Strategy parameters:** unchanged. No strategy parameter was tuned. The only behavioural changes to the replay are fidelity fixes, listed in §3.

## 1. Headline result

On real Binance data from 2026-02-01 to 2026-12-20, using strategy v1, **the strategy loses money after costs on all four pairs, in every scenario.**

Without costs it is roughly break-even. Three of the four pairs have no gross edge at all.

### Full-period backtest

| Pair | NO_COSTS net (PF) | NORMAL net (PF) | Win rate | E[R] | Max DD | CONSERVATIVE net | Break-even |
|---|---|---|---|---|---|---|---|
| BTCUSDT | −171 (0.95) | −1,630 (0.59) | 32.3 % | −0.38 | 18.8 % | −2,034 | no gross edge |
| ETHUSDT | +132 (1.05) | −781 (0.74) | 34.7 % | −0.21 | 10.8 % | −1,046 | **3.6 bps** round trip (λ\* = 0.14) |
| SOLUSDT | −218 (0.92) | −1,000 (0.70) | 31.7 % | −0.25 | 12.5 % | −1,228 | no gross edge |
| BNBUSDT | −317 (0.90) | −1,621 (0.58) | 31.1 % | −0.39 | 17.2 % | −1,986 | no gross edge |

- Starting equity is 10,000 USDT, with 0.5 % risk per trade, LONG only.
- Each pair made 75–93 trades.
- Net PnL is in USDT.
- Run ids 5, 21, 37 and 53 can be inspected with `GET /api/quality-gate/backtests/{id}/cost-report`.

### Walk-forward, pooled out-of-sample

7 windows; each test window is 1 month, preceded by 3 months of in-sample data; test windows run from 2026-05-02 to 2026-11-28.

| Pair | OOS trades | NO_COSTS net (PF) | NORMAL net (PF) | CONSERVATIVE net |
|---|---|---|---|---|
| BTCUSDT | 97 | −58 (0.98) | −1,680 (0.60) | −2,158 |
| ETHUSDT | 76 | +203 (1.08) | −747 (0.75) | −1,031 |
| SOLUSDT | 80 | −163 (0.94) | −952 (0.70) | −1,189 |
| BNBUSDT | 93 | −352 (0.89) | −1,790 (0.56) | −2,213 |

The out-of-sample result agrees with the full period. This is not a split artefact.

### Why costs dominate

- The NORMAL round trip costs about **26 bps**:
  - 20 bps is fees: 0.1 % on each side, *unconfirmed* rates.
  - About 2 bps is spread.
  - About 4 bps is slippage.
- The stop is 1.5 × ATR(1h). Notional is therefore large relative to the planned risk, and **each trade gives up about 0.20–0.35 R to costs**. This is E[R] without costs minus E[R] with NORMAL costs:

  | Pair | R lost per trade |
  |---|---|
  | BTC | 0.35 |
  | ETH | 0.25 |
  | SOL | 0.20 |
  | BNB | 0.32 |

- Even OPTIMISTIC (BNB-discounted fees at 0.075 %, minimal spread and slippage) loses on every pair.
- The fee sweep shows the edge is gone even with **zero fees** on all four pairs. Spread and slippage alone remove it.
- The impact estimate is 0 in every run. At these sizes the square-root model stays below the fallback slippage, and by design only the excess over slippage is counted.

> These numbers are evidence about strategy v1. They are not a reason to tune it here, which the roadmap forbids. Any change, such as wider stops, a higher timeframe or fewer trades, belongs to the owner, as a new strategy version validated out of sample (Step 5 experiments).

## 2. What was built

| Area | Files |
|---|---|
| Pure cost application: paths → scenarios, metrics, sensitivity, break-even | `src/app/costs/backtest.py` |
| Backtester: path replay, scenario pricing, persistence, walk-forward | `src/app/quality_gate/backtester.py` |
| In-memory fee resolver and hash-verified scenario builder | `src/app/costs/service.py` |
| `backtest_runs.gross_pnl`, `total_costs`, `net_return_pct`, `cost_scenario`, `cost_report` | `src/alembic/versions/0004_backtest_cost_report.py`, `models.py` |
| API: cost fields in `/backtests`, new `/backtests/{id}/cost-report` | `src/app/api/quality_gate.py` |
| Tests (25) | `src/tests/test_backtest_costs.py` |

The existing response keys of `POST /backtest` and `POST /walk-forward` are kept, so the frontend is unaffected.

- `avg_test_profit_factor` now carries the **pooled** OOS PF.
- `net_pnl`, `profit_factor` and the other headline keys are the NORMAL scenario's values.

### Requirement coverage

| Roadmap requirement | How it is met |
|---|---|
| Buy and sell fees | Each leg prices its own fee from `fee_schedules` at the fill time. |
| Spread and slippage | Fallback bps per scenario, tagged `ASSUMED` (there are no historical order books). |
| Market impact when applicable | Square-root model on 1h candles closed by the fill time. Only the excess over slippage is counted. |
| Net PnL after all costs; no double counting | `net = gross − (fees + spread + slippage + impact)`, tested per trade and in aggregate. The entry fee is counted once; this was a bug before. |
| Conservative, normal and optimistic scenarios | Plus `NO_COSTS`, all priced on identical trades. |
| Reproducible assumptions | The report stores the assumption set id, version, params and `params_hash`. Fee schedules are chosen by date. Legs are persisted in `trade_cost_records`. Re-running gives identical metrics (tested). |
| All four pairs | Real runs above. |
| Report fields: gross, fees, spread, slippage, impact, total cost, net, net return, PF, win rate, expectancy after costs, max DD | Every scenario has all of them. Drawdown is marked to market. |
| Sensitivity: slippage up, fees up, edge-loss cost level | Fee and slippage sweeps, and break-even λ\* in round-trip bps. |
| No look-ahead or leakage | Higher-timeframe bars are used only after they close. Impact statistics use only bars closed by the fill time. An entry cannot exit on its own signal bar. All of this is tested and mutation-checked. |
| Out-of-sample and walk-forward | Contiguous OOS windows; pooled PF from trades. A failing window fails the run. |
| Tests with vs without costs | Same trades; net difference = total cost; scenario ordering. |

## 3. Fixes to the old backtester

These are fidelity fixes, not tuning.

1. **The entry fee was counted twice** in `total_fees`.
2. **"Gross" was derived from net.** Gross is now measured at reference prices, and costs are reported separately.
3. **Gaps through the stop filled exactly at the stop**, which was optimistic. They now fill at the bar open. A gap through the target also fills at the open.
4. **SHORT trades were simulated** although Spot is LONG-only by owner decision. They are now skipped unless `allow_short`, the same as live.
5. **Drawdown was realized-only.** It is now marked to market at every held bar's close.
6. **Walk-forward left gaps.** It rolled by the train length, so with 3 + 1 months only every third month was ever tested. It now rolls by the test length.
   - It also averaged per-window PFs; it now pools the trades.
   - It silently included errored windows; it now fails.
7. **Fees used `StrategyConfig.taker_fee_pct`.** Backtests now use `fee_schedules`; the config fields remain for paper trading until Step 4.

## 4. Evidence

- **pytest:** **126 passed** (101 before, plus 25 new).
- **Migrations:** `alembic check` reports no drift. Migration 0004 applied on the live stack.
- **pyflakes:** the new and changed files are clean. `app/` still has 24 warnings, all pre-existing.

### Hand-computed fixture

LONG, entry 100, stop 95, exit at TP 110. Equity 10,000 with 1 % risk gives quantity 20. Scenario: 1 bp half-spread, 2 bp slippage, 0.1 % fee.

| Item | Value |
|---|---|
| Entry fill | 100.03 |
| Exit fill | 109.967 |
| Gross | 200 |
| Fees | 4.19994 |
| Spread | 0.42 |
| Slippage | 0.84 |
| **Net** | **194.54006** |

The identity `(P_exit − P_entry)·Q − fees = net` holds.

### Mutation tests

Each code change below was applied, the tests were run, and the code was restored. **All 7 were caught.**

| Mutation | Result |
|---|---|
| Entry fee counted twice | caught |
| Realized-only drawdown | caught |
| Gap filled at the level | caught |
| SHORT trades allowed | caught |
| Walk-forward gaps | caught |
| Higher-timeframe look-ahead | caught |
| Impact statistics with look-ahead | caught |

### Live data

1h and 4h candles were backfilled for 365 days and 1d candles for 730 days, from Binance public klines: 0 gaps, 0 duplicates. Indicators were recomputed.

**Caveat:** 1h and 4h indicator rows computed before this backfill (from 2026-09-22 and 2026-06-24) are frozen. Their EMA200 was seeded from a shorter history. The difference decays geometrically and is negligible after a few hundred bars, but those rows are not bit-identical to a from-scratch recompute.

## 5. Owner decisions and open items

1. **Strategy v1 has no robust edge after costs.** Continuing to Step 4 (paper trading with costs) is still useful for infrastructure. Treat any paper results as validation of the cost pipeline, not of the strategy.
   - A redesign would be a new strategy version, validated out of sample. Options include wider or higher-timeframe stops and fewer trades.
   - Whether to redesign is your decision.
2. **Confirm the fee rates.** They are still unconfirmed. Fees are about 75 % of the NORMAL cost, so confirming the real rate, or BNB payment, changes the numbers most.
3. **Calibrate the fallback spread and slippage from recorded snapshots** once 1–2 weeks exist. Live BTC and ETH spreads (about 0.002–0.07 bps) are far below the 1 bp fallback, while SOL and BNB (about 1.7–2.2 bps) are close to it.
   - This will not rescue v1: its edge is gone even with zero fees.
4. **TP exits are priced as taker.** A resting limit TP would pay maker fees. That rate is the same 0.1 % on the Regular tier, so the effect is small today.

## 6. How to run

```bash
cd src && make test
curl -XPOST localhost:8000/api/quality-gate/backtest -H 'content-type: application/json' \
  -d '{"symbol":"ETHUSDT","strategy_version":1,"start_date":"2026-02-01T00:00:00Z","end_date":"2026-12-20T00:00:00Z"}'
curl localhost:8000/api/quality-gate/backtests/{id}/cost-report
curl -XPOST localhost:8000/api/quality-gate/walk-forward -H 'content-type: application/json' \
  -d '{"symbol":"ETHUSDT","strategy_version":1,"start_date":"2026-02-01T00:00:00Z","end_date":"2026-12-20T00:00:00Z","train_months":3,"test_months":1}'
```
