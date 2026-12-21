# Step 5 Report — Cost Analysis in the Learning Engine

- **Branch:** `step-5-learning-costs` (from `43b4e47`, Step 4).
- **Code:** [`src/app/learning/cost_analysis.py`](../../src/app/learning/cost_analysis.py), integrated in [`learning_engine.py`](../../src/app/learning/learning_engine.py).
- **Safety:** the analysis is read-only. It never changes a strategy, a threshold, a deployment or the trading mode. Recommendations are stored as `PENDING` proposals. The only thing approving one does is set `TESTING`, which was already the existing behaviour. A static test checks every file in `app/learning/` for writes to strategy configuration, thresholds or weights, and for any trading-mode or order code.

## 1. Decisions taken without the owner

| Open question | Chosen | Why |
|---|---|---|
| Data sources | Closed **paper** trades (observed costs); the longest completed cost-engine **backtest** per symbol (NORMAL trade log); **order book snapshots** (observed) | Only paper trades and snapshots can show *real* market conditions. Backtest spread and slippage are assumed constants, and every finding says so. |
| "Excessive" slippage for an order size | Median > **5 bps** (half the taker fee), or deeper than the 50 visible levels | Past that point, size is a cost driver comparable to fees. The value is a constant and can be changed. |
| Confidence | `HIGH` needs n ≥ 100 **and** \|t\| ≥ 2.5 when two groups are compared. `MEDIUM` needs n ≥ 30 and \|t\| ≥ 2. Otherwise `LOW`. Findings based on snapshots are `LOW` until the snapshots span ≥ 7 days. | Sample size alone overstated certainty. This is a heuristic, not a pre-registered test, and that is documented. |
| Independent observations for snapshots | Distinct (symbol, hour) windows, not raw snapshots | Snapshots taken 5 minutes apart share the same closed-candle conditions. The first live run showed 40 snapshots giving only 8 windows. |
| Duplicate proposals | Skipped while an open (`PENDING`/`TESTING`) proposal with the same title exists | Before this step, every run re-created the same proposals. |

## 2. What was built

| Requirement | Implementation |
|---|---|
| Symbols with highest trading costs | `HIGHEST_COST_SYMBOLS`: cost per trade in bps and in R, plus the median observed spread per symbol |
| Market conditions that create high slippage | `HIGH_SLIPPAGE_CONDITIONS`: a 25k USDT reference order is walked through each observed book. Results are grouped by volatility and volume terciles (within each symbol, using 1h candles closed before the snapshot) and by UTC hour, with a Welch t-test from HIGH to LOW. |
| Low-volume periods vs profitability | `LOW_VOLUME_PROFITABILITY`: net and gross expectancy in R by entry-volume tercile, with a Welch t-test |
| Order size vs impact | `ORDER_SIZE_IMPACT`: slippage at 1k–100k USDT walked through the real books (median and p90), the size where it becomes excessive, and how that compares with typical position notional |
| Profitable under conservative costs | `CONSERVATIVE_PROFITABILITY`: NO_COSTS / NORMAL / CONSERVATIVE net, PF and expectancy per symbol, plus break-even status |
| Gross profit consumed by costs | `GROSS_CONSUMED_BY_COSTS`: costs as % of gross per source and symbol. Verdicts are CONSUMED, PARTLY_CONSUMED, MINOR or NO_GROSS_EDGE. |
| Every recommendation carries evidence, sample size, period, symbols, limitations and confidence, plus a validation experiment | Every finding and recommendation dict has these fields. They are persisted in the new columns on `strategy_proposals` and `learning_insights` (migration `0006`). The pattern-based proposals that already existed now fill them too. |
| Reports | The learning run report has a new **COST ANALYSIS** section. Each finding is stored as a `LearningInsight` (`category=COST`, full JSON in `details`). |
| API | New `GET /api/learning/cost-analysis?snapshot_days=30`, computed on demand. `/insights` and `/proposals` gain the new fields; nothing was removed. |

Each finding returns `status = ANSWERED` or `INSUFFICIENT_DATA`. With insufficient data the finding says what is missing and is never filled with zeros.

Fixes to existing code found along the way:
- A learning run with **zero** closed trades always failed. The empty metrics dict had no `max_consecutive_losses`, but the report reads that key.
- `LearningRun.max_drawdown_pct` was hard-coded to 0 (marked TODO). It now uses the existing `portfolio_max_drawdown_pct`, which is `null` when there is no history.
- The run result's `insights` count now includes the cost insights.

## 3. Evidence

| Check | Result |
|---|---|
| `pytest` (full suite, Postgres) | **181 passed** (153 before this step). 28 are new in [`test_learning_costs.py`](../../src/tests/test_learning_costs.py). |
| What the new tests cover | Each finding against a fixture with a known answer (e.g. 1,000 USDT walked through the book = exactly 5.5 bps; verdict thresholds; tercile assignment); `INSUFFICIENT_DATA` paths; tied market conditions; confidence capping; every recommendation field non-empty; a full learning run leaves the `StrategyConfig` rows byte-identical; proposals stay `PENDING`; a second run creates no duplicates; the API contract; the static check for forbidden writes |
| Mutation testing | **12/12 caught**. The mutations were: book-walk reference price, depth check, cost-in-R denominator, tercile boundaries, net→gross expectancy, consumed threshold, NORMAL vs CONSERVATIVE, confidence separation, low-confidence gate, size-flag condition, proposal dedupe, dropped validation experiment. Two first survived (a boundary fixture, and a missing below-threshold case); both tests were strengthened. |
| `alembic check` / `0006` upgrade → downgrade → upgrade | Clean |
| pyflakes on `app/` | 19 warnings, all from before this step (20 before) |
| Live: dev Docker stack, real data | Migration 0006 applied. `/api/learning/cost-analysis` returned 200, and two daily learning runs completed. The `strategy_configs` MD5 was the same before and after. Proposals stayed at 3 PENDING after the second run, with no duplicates. |

## 4. Findings on real data (2026-02-01 → 2026-12-20 backtests, plus snapshots from 2026-12-21)

| Finding | Status / confidence | Answer |
|---|---|---|
| Highest cost symbols | ANSWERED / HIGH (n = 340 trades) | Per trade, **BTC is the costliest in R (0.34 R per round trip)** because its ATR stops are tight relative to fees. By observed spread, BNB is widest (2.25 bps median) and BTC tightest (≈ 0.002 bps). |
| Slippage conditions | **INSUFFICIENT_DATA** | 40 snapshots fall in only 8 hourly windows; 30 are needed. Answering this needs about 2 weeks of snapshot collection. |
| Low-volume profitability | ANSWERED / **LOW** | −0.36 R in low-volume vs −0.28 R in high-volume periods, t = −0.42. The difference is not reliable. |
| Order size impact | ANSWERED / **LOW** (< 7 days of books) | Up to 100k USDT, median slippage stays below 5 bps on all 4 symbols. Median position notional is 3.7k–5.8k USDT, far below that, so **market impact is not the problem.** |
| Conservative profitability | ANSWERED / HIGH | **0/4 symbols profitable.** BTC, SOL and BNB have no gross edge at all. ETH's small edge is lost at NORMAL costs. |
| Gross consumed by costs | ANSWERED / HIGH | Costs wipe out or exceed gross profit on **4/4 symbols**. |

Proposals generated (all `PENDING`, none applied):
1. *Experiment: reduce cost per unit of risk.* Test a new version with wider stops (2.5×ATR on 4h), validated walk-forward under CONSERVATIVE costs with ≥ 100 OOS trades.
2. *Experiment: re-examine signal edge before costs.* Three symbols lose money even with zero costs, so cost reduction alone cannot fix them.
3. *Calibrate per-symbol fallback spread* (LOW confidence; based on snapshots only).

**What this means:** the v1 strategy's problem is mainly **fees relative to tight stops**, together with **no gross edge** on three of the four symbols. Slippage and order size are not the cause. This confirms Step 3.

## 5. Not done in Step 5

- The analysis is computed on demand and per learning run. No scheduled job was added beyond the existing learning schedule.
- Paper-trade cost findings stay empty until closed paper trades exist (there are 0 today). The code handles this, and the source mix is reported.
- Dashboard panels for these findings are Step 6.
