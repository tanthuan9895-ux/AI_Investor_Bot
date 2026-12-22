# Backtest Engine and Cost Model Audit (Phase 0)

Audit date 2026-12-22, commit `c6b8e79`. Files: `src/app/quality_gate/backtester.py` (650 lines),
`src/app/costs/backtest.py`, `costs/engine.py`, `costs/service.py`, `costs/funding.py`, `costs/params.py`.
The code was read in full. It was not executed against production (a run writes `backtest_runs` rows).

## Verdict

The in-app backtester is a careful **replay of one strategy family** (PULLBACK) for one symbol at a time.
Its look-ahead handling is correct in the paths read. It is **not usable as the research engine** for a
strategy-discovery program: it cannot express other strategies, portfolios, or next-bar execution, and it
depends on the non-reproducible `indicators` table. A separate research backtester is required.
The cost engine is well structured and worth mirroring; its numeric assumptions are mostly uncalibrated.

## 1. What the backtester does

- `run_backtest(symbol, version, start, end)` (`backtester.py:56`) loads closed 1h candles and the stored
  1h/4h/1d indicators (`_load_series`, `:161-233`), then `_simulate_bars` (`:301-490`) walks the 1h bars.
- Decision at the close of each 1h bar, using the latest 4h and 1d bars with `open_time + tf <= decision
  time` (`_latest_closed`, `:348-352`). Higher-timeframe closes come from their own candles, not the 1h bar.
- Entry at the decision bar's close; stop/target checked from the next bar with the shared `exit_hit` rule:
  stop first when both are in range, gaps fill at the open (`strategy/exit_rules.py`).
- Paths are cost-free. `costs/backtest.py:apply_costs` then prices the same paths under NO_COSTS, OPTIMISTIC,
  NORMAL and CONSERVATIVE, sizes each trade from current equity, adds funding for shorts and tracks a
  mark-to-market drawdown on the held bars (`:133-202`).
- Walk-forward (`:508-616`): rolling train/test windows of 90/30 days. Nothing is fitted, so the "train"
  window is a reference only (the docstring says so).

## 2. Look-ahead review

| Check | Result |
|---|---|
| Uses only closed candles | Yes (`is_closed` filters, `:170, 223`) |
| Higher-timeframe bar must have closed by the decision time | Yes (`:350-351`) |
| Indicators causal | Yes in formula; **stored EMA200 values are not what a point-in-time system would have had** (frozen rows seeded from shorter histories, see `DATA_QUALITY_REPORT.md` section 5). This is an input-reproducibility defect, not a peek at the future |
| Entry at the same bar's close that produced the signal | Yes (`:452`). Not a look-ahead in data terms, but it assumes a fill at the exact closing price with zero latency. The live system fills minutes later. Optimistic by an unknown amount |
| Cost inputs causal | Yes: sigma and volume from bars with `close_time <= t` (`costs/backtest.py:112-121`) |
| Funding window | `entry < funding_time <= exit` (`costs/funding.py:60-64, 88`). Correct |
| Edge-study controls | Random bars within +-15 days, both sides of the event (`learning/edge_study.py:74-76`). Acceptable for a control group; it is not a tradable rule |

No look-ahead bug was found. There is **no automated guard** against one being introduced (for example a
truncation-invariance test: signals up to t must not change when data after t is removed). The test suite
has look-ahead and gap tests for this engine (`tests/test_backtester.py`); they were not run here.

## 3. Limitations of the backtester

1. **PULLBACK only.** `run_backtest` returns an error for any other `strategy_type` (`:78-80`). The active
   strategy v12 cannot be backtested in the app.
2. **One symbol, one position.** Each symbol is simulated alone with the full equity. No shared cash, no
   `max_concurrent_positions`, no aggregate-risk cap, no correlation between positions. The live risk manager
   enforces all of these, so backtest and live differ structurally.
3. **No portfolio equity curve.** Pooled results are sums of per-symbol PnL (`learning/experiments.py:313-333`).
   Portfolio drawdown, Sharpe and exposure cannot be computed.
4. **Execution model is fixed**: market at the bar close; no next-open fills, no limit or stop entries, no
   partial exits, no trailing stops, no signal exits, no scaling.
5. **Reads the `indicators` table.** Results are not reproducible from candles (section 2).
6. **No freshness or gap logic.** Live scanning blocks on stale data; the replay just uses the latest bar
   before a gap. Stops are evaluated on the first bar after an outage as if nothing happened.
7. **Costs before 2020 are undefined.** No fee schedule is in force before 2020-01-01, so pricing a 2017-2019
   trade raises `NO_FEE_SCHEDULE` (`costs/service.py:375`). The engine therefore cannot cover the first
   2.4 years of data even for PULLBACK.
8. **No liquidation, no margin** for shorts; acceptable at 1x with tight stops, wrong for stopless shorts.
9. **Shorts use spot prices** as the perp reference (`costs/backtest.py` docstring). Basis moves are ignored;
   they reached -1,690 bps for SOL in November 2022.
10. **Metrics**: trade count, win rate, PF, expectancy in R, net PnL, per-symbol MTM drawdown, cost
    decomposition, cost sensitivity and break-even cost scale. Missing: Sharpe/Sortino, exposure, turnover,
    time under water, benchmark comparison, confidence intervals, per-year and per-regime breakdown.
11. **Walk-forward** resets equity in every window and uses 30-day "months". With nothing fitted it adds no
    out-of-sample information beyond a single run.
12. **Every run writes to the production DB** (`backtest_runs`, `trade_cost_records`). A research sweep of
    hundreds of configurations would bloat production and is ruled out by the read-only rule of this program.
13. **Speed**: pure-Python ORM objects and Decimal arithmetic per leg. Fine for one run, slow for sweeps and
    bootstraps. Not measured in this audit.

## 4. Cost model

### 4.1 Structure (`costs/engine.py`)

One leg: mid -> touch (spread) -> book VWAP (slippage) -> extra impact; fee on the simulated price
(`price_leg`, `:253-382`). With an observed order book the leg walks real levels. Without one (all
backtests) it uses the scenario's fallback bps. Impact = `k * sigma_bar * sqrt(notional / avg bar quote
volume) * notional`, charged only above what slippage already covers (`:243-247, 336-347`).
Provenance tags (OBSERVED / ASSUMED / ESTIMATED) and warnings are attached to every leg.

### 4.2 Parameters in force

| Item | Value | Source | Status |
|---|---|---|---|
| Spot fee | 10 bps maker, 10 bps taker; 25 % off if paid in BNB | `fee_schedules` rows 1-4 | **unconfirmed** (third-party, per row note) |
| Perp fee | 2 bps maker, 5 bps taker; 10 % off in BNB | `fee_schedules` rows 5-8 | **unconfirmed** |
| NORMAL | half-spread 1.0 bps, slippage 2.0 bps, impact k 0.5, fees not in BNB | `costs/params.py:27-31`, `cost_assumption_sets` id 2 | "uncalibrated placeholders (ASSUMED)" |
| CONSERVATIVE | half-spread 2.0, slippage 5.0, multipliers 1.5, k 1.0 | `params.py:32-36`, id 3 | same |
| OPTIMISTIC | 0.5 / 0.5 bps, k 0, fees in BNB | `params.py:22-26`, id 1 | same |
| Funding | stored public rates, `-q * rate * mark` | `costs/funding.py` | observed; mark price assumed before 2023-10-31 |
| Paper fills | NORMAL scenario on the observed book | `strategy/paper_executor.py` | - |
| Experiments | CONSERVATIVE | `learning/experiments.py:67` | - |

Resulting taker cost per side in a backtest (fee + fallback spread + fallback slippage, before impact):

| Scenario | Spot | Perp |
|---|---|---|
| NORMAL | 10 + 1 + 2 = **13 bps** | 5 + 1 + 2 = **8 bps** |
| CONSERVATIVE, as the app computes it | 10 + 2 + 5 = **17 bps** | 5 + 2 + 5 = **12 bps** |
| CONSERVATIVE, as research rounds 1-2 computed it | 10 + 1.5 x (2 + 5) = **20.5 bps** | 5 + 10.5 = **15.5 bps** |

The last two rows differ because the engine applies `spread_multiplier` and `slippage_multiplier` only on
the observed-book path (`engine.py:326-327`); the fallback path (`:331-332`) ignores them. The prior research
code (`prior_research/round2/code/lib.py:10`) applied them. So "CONSERVATIVE" means two different numbers in
the app and in the research that selected v12. The research figure is the more conservative one.

### 4.3 Limitations of the cost model

1. **Fees are the dominant cost and are unconfirmed.** At paper size the observed spread plus book walk is
   0-1.2 bps per side (29-hour sample), against a 10 bps spot fee. A wrong fee tier moves results more than
   any other cost input.
2. **Spread and slippage are flat constants in history.** There are no historical books. The only
   observations are 29 hours in December 2026. Costs in 2017-2020, during liquidations, and in the minutes
   after 00:00 UTC are unknown.
3. **Flat fee schedule over time** and none before 2020. Actual historical tiers and promotions are not
   modelled.
4. **The multiplier inconsistency** above.
5. **Impact is usually zero in backtests**: it is `max(0, model - slippage)`, and the fallback slippage (2-5
   bps) exceeds the model for liquid periods. In illiquid early history (BNB 2017, SOL 2020) the model can
   be material; it depends on `quote_volume` of 1h bars only.
6. **Shorts**: perp fees and funding are modelled; **basis is not**; the perp book shape is recentred on the
   spot mid; no liquidation or margin interest; funding uses spot price as mark before 2023-10-31.
7. **Maker fills** are assumed full when a limit is passive (`engine.py:308-315`, warning
   `ASSUMED_FULL_FILL`). There is no queue or adverse-selection model, so maker-based strategies cannot be
   evaluated honestly with this engine.
8. **No latency** between decision and fill in backtests.
9. **No borrow model.** Spot shorts do not exist in the system; all shorts are hypothetical 1x perps.
10. **Taxes, withdrawal and conversion costs** are out of scope and not modelled.

## 5. What a research backtester must add (input to `RESEARCH_PLAN.md`)

- Strategy-agnostic interface: features and signals computed from candles; next-bar-open execution with a
  configurable delay; stop, target, trailing, time and signal exits; partial exits.
- Portfolio accounting: shared cash, position caps, daily mark-to-market equity, long spot and hypothetical
  1x perp short books kept separate.
- Costs as parameters mirroring `fee_schedules` and `cost_assumption_sets`, with one documented definition of
  CONSERVATIVE, a stress multiple and a zero-cost diagnostic; funding from `funding_rates`; perp prices for
  shorts where perp klines exist.
- Gap and partial-bar awareness.
- Automated leakage tests (truncation invariance, shifted-signal test, random-entry baseline).
- A reconciliation test against known numbers: the frozen F1b-01 and RS-1 specs on already-seen windows
  (an engine check, not a new look).
- No writes to production. Inputs are frozen, hashed snapshot files.
