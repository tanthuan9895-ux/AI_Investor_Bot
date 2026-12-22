# Existing Strategy, Feature, Learning Engine and Quality Gate Audit (Phase 0)

Audit date 2026-12-22, repository at commit `c6b8e79` (branch `develop`). Code was read, not assumed.
File references are `path:line` under `src/app/`.

## 1. Architecture in one paragraph

FastAPI + SQLAlchemy + Postgres. A scheduler (`scheduler/data_scheduler.py:348-357`) collects candles
(1h every 5 min, 4h every 15 min, 1d every 60 min), order books every 5 min and funding every 15 min; scans
for signals every 10 min; auto-approves paper signals every 5 min; checks exits every 5 min. Signals become
simulated trades in `strategy/paper_executor.py`, which has no trading client and no API keys. Costs come
from `costs/` (engine, service, funding). Learning (`learning/`) and the quality gate (`quality_gate/`) read
the simulated results. 331 backend tests exist in `src/tests/` (counted with `grep -c "def test_"`); they were
not run in this audit.

## 2. Feature inventory

### 2.1 Stored features (`indicators` table, `collector/indicator_engine.py`)

| Feature | Definition | Line |
|---|---|---|
| `ema_20`, `ema_50`, `ema_200` | EMA seeded with the SMA of the first n closes | 55-57, 107-109 |
| `rsi_14` | Wilder RSI | 65-74 |
| `macd_line`, `macd_signal`, `macd_histogram` | 12/26/9 | 77-85 |
| `atr_14`, `atr_percent` | Wilder ATR and ATR / close | 88-101, 115-116 |
| `volume_ratio` | volume / 20-bar mean volume | 117-118 |

Computed for closed candles only, per symbol and timeframe (1h, 4h, 1d). Causal by construction (no centred
windows, no future bars). **But the stored EMA200 values are not reproducible** (`DATA_QUALITY_REPORT.md`
section 5): rows are frozen once complete, and history arrived in three generations.

### 2.2 Features computed on the fly

- v12: SMA(50) and SMA(100) of daily closes, 30-day realised volatility, 3-day and 5-day highs, previous low
  (`strategy/sma_trend.py:65-97, 171-184`), read straight from candles.
- Cost engine: 20-bar sigma of 1h log returns and mean quote volume (`costs/service.py:193-207`), closed bars
  with `close_time <= at` only.
- Learning: a simple regime label from the 1d EMAs and ATR % at signal time
  (`learning/outcome_collector.py:32-52`).

### 2.3 Not present anywhere

Volatility regime features beyond ATR %, breakout/range structure, cross-sectional or relative-strength
features, BTC-relative features (except v12's BTC SMA100 gate), calendar or session features, funding-derived
features, basis, order-book imbalance, volume-profile features. Research rounds 1 and 2 built some of these
ad hoc in scratch code, not in the application.

## 3. Strategy inventory (`strategy_configs`, 12 rows)

| Version | Type | Role | Active | What it is |
|---|---|---|---|---|
| v1 | PULLBACK | LIVE | no | 1D trend + 4H pullback + 1H confirmation, long only |
| v2 | PULLBACK | LIVE | no | v1 with shorts allowed |
| v3 | PULLBACK | CANDIDATE | no | v2 with stop 2.5 x ATR(4h) |
| v4 | PULLBACK | LIVE | no | v2 with a 25 % notional cap |
| v5-v10 | PULLBACK | CANDIDATE | no | v4 with cooldown 24h / 72h, max hold 48h, long only, wide stop, wide stop + cooldown (the pre-registered H1-H6) |
| v11 | SMA_TREND | LIVE | no | daily SMA50, long-only spot (research spec F1b-01) |
| **v12** | SMA_TREND | LIVE | **yes** | v11 + RS-1 bear-regime short book; `ledger_start = 2026-12-22 02:49 UTC` |

### 3.1 PULLBACK engine (v1-v10), `strategy/strategy_engine.py`, `trend_detector.py`, `signal_scorer.py`

- 1D trend: a point score from EMA20 vs EMA50, close vs EMA200, EMA50 vs EMA200, RSI vs 50, EMA spread;
  UP if >= 40, DOWN if <= -40 (`trend_detector.py:56-141`).
- 4H pullback: closeness of the 4h close to EMA20/EMA50 within 0.5 ATR, RSI zone (`:144-247`).
- 1H confirmation: MACD histogram sign, RSI zone, volume ratio (`:250-332`). The `confirmed` flag itself does
  not gate a trade; only the weighted score does (`strategy_engine.py:288-296, 309`).
- Plan: entry at the 1h close, stop 1.5 x ATR(1h), target 2R, 0.5 % of equity at risk (`:124-181`).
- Look-ahead: the live path takes the newest indicator row, and indicator rows exist only for closed candles
  (verified in the DB: 0 indicator rows on unclosed candles). No look-ahead found.
- Evidence so far (`docs/reports/LEARNING_REVIEW_AND_PROTOCOL_V2.md`): v4 on 2021-07..2026-06 at
  CONSERVATIVE costs, 6,558 trades, expectancy -0.26R; every pre-registered variant negative; the edge study
  found the 1D trend condition worse than random entries. Those rows are now wiped from the DB; the report is
  the remaining record. This audit did not rerun them.
- About 10 hand-set thresholds and 5 weights were never fitted or tested individually. The family has had
  ten configurations tried in the app.

### 3.2 SMA_TREND v12 (live), `strategy/sma_trend.py`

Long book (F1b-01): flat and daily close > SMA50 -> buy; in position and daily close <= SMA50 -> sell all.
Size min(25 %, 10 % / annualised 30-day vol) of equity. No stop.

Short book (RS-1): BTC close <= BTC SMA100, coin SMA50 below its value 5 days earlier, a high of the last
3 days >= SMA50, close < SMA50, close < previous low -> short 1x perp. Stop = 5-day high (at least 0.5 %
above entry), target 2R, time exit after 15 daily bars, exit when BTC closes above SMA100, re-arm rule.

Checks done in this audit:
- **Signal parity with the research spec**: reran `prior_research/verify/parity.py` on the round-2 CSVs.
  The bot's `short_condition_series` and the research condition agree on every bar: 168 true signals, 0
  mismatches across the four coins.
- **Look-ahead**: decisions use `daily_bars(... until=now)`, i.e. closed 1d candles with
  `open_time <= now - 1 day` (`sma_trend.py:107-117`). The BTC regime uses BTC closes up to the same bar
  (`:191-192`). No future data.
- **Indicator table**: not used. v12 is immune to the EMA200 problem.

Differences between the live implementation and the research backtests that produced its numbers. None is a
look-ahead; all are untested execution assumptions:

| # | Research (rounds 1-2) | Live v12 | Where |
|---|---|---|---|
| 1 | Fill at the next daily open (00:00 UTC) | Fill when the 1d bar has been collected (hourly job), scanned (10 min) and auto-approved (5 min): **up to about 70-75 minutes after the close**, at the then-current book | `data_scheduler.py:352-356` |
| 2 | Long positions trimmed back to 25 % daily | No trim (no partial exits). The module docstring says Sharpe 1.80 instead of 1.90 on the old selection window | `sma_trend.py:23-25` |
| 3 | Shorts filled, stopped and marked on **perp** daily klines | Shorts priced on **spot** references; stop/target watched on spot 1h bars and 5-minute mids | `paper_executor.py` docstring, `_find_level_exit` |
| 4 | Costs: CONSERVATIVE, 20.5 bps per side spot, 15.5 bps perp | Paper fills use the NORMAL scenario on the observed book | `paper_executor.py` `PAPER_COST_SCENARIO` |
| 5 | Every signal is filled | A signal lives 4 hours; if auto-approval fails three times or the book is stale, the entry is skipped. A long signal is regenerated next day if still valid; a failed-rally short is a one-day event and is lost | `sma_trend.py:49`, `auto_approval.py:28` |
| 6 | Liquidation of a 1x short modelled at +95 % | No liquidation model | `SHORT_PERP_SIMULATION.md` |

Evidence status of v12, as recorded in `prior_research/round2/registry.md` (not recomputed here):
F1b-01 passed its validation and the single sealed-holdout look. The RS-1 short book has 73 trades in 7.3
years, PF 2.13, t = 1.92, bootstrap Sharpe CI [-0.04, 1.37]; the Sharpe gain over F1b-01 is about +0.1 and
not significant alone; with N = 264 trials the deflated Sharpe ratio is 0.10-0.17 on the full period. The
registry's own words: "by the deflated Sharpe nothing is proven". v12 is a paper trial, not a validated edge.

## 4. Risk manager and paper executor (as they bear on research)

- One position per symbol, at most `max_concurrent_positions` (4), positions must be payable from virtual
  cash, no leverage (`risk_manager.py:96-203`). For SMA_TREND the per-trade and aggregate risk checks are
  skipped because there is no stop (`:128-130`); risk is bounded only by the 25 % cap and volatility sizing.
- Exits: shared stop/target rule, stop first when both are inside one bar, gaps fill at the open
  (`strategy/exit_rules.py`).
- Portfolio equity includes unrealised PnL marked on a snapshot mid or the last 1h close
  (`risk_manager.py:225-273`, `strategy/marks.py`).

## 5. Learning engine (`learning/`)

| Module | What it does | Research value |
|---|---|---|
| `performance_analyzer.py`, `pattern_detector.py` | Group closed paper trades by symbol, direction, score band, regime label; report win rate, PF, expectancy | Descriptive only. No significance test, no multiple-testing control across the groupings |
| `cost_analysis.py` | Cost findings from backtest and paper trades and from snapshots; drops backtest trades entered on or after the holdout start (`:156-176`) | Sound guard for backtests; see the leak below for paper trades |
| `experiments.py` | Protocol v2: fixed holdout from 2026-07-01 (`:63`), paired weekly block bootstrap, alpha = 0.05 / experiments tried, holdout looks counted | Well designed, but only for PULLBACK parameter overrides (`ALLOWED_OVERRIDES`, `:79-89`) |
| `edge_study.py` | Stage-by-stage forward return vs random same-direction entries | Good idea; PULLBACK only (`:168-171`) |
| `stats.py` | Weekly sums and moving-block bootstrap | Reusable |
| `decision_replay.py`, `outcome_collector.py` | Replay and outcome bookkeeping, including hypothetical outcomes of unexecuted signals | Bookkeeping |

Findings:

1. **The experiment framework is switched off for the active strategy.** `active_baseline` returns a
   config only if the active version is PULLBACK (`experiments.py:190-195`); `run_backtest` refuses
   SMA_TREND (`quality_gate/backtester.py:78-80`); the edge study skips it. With v12 active, the application
   cannot backtest, experiment on, or edge-test its own live strategy.
2. **The multiple-testing ledger lived in rows that were wiped.** `experiments_tried` and `holdout_looks`
   count `strategy_experiments` rows (`experiments.py:443-456`), and `already_tested` looks for a row with
   the same spec hash (`:198-203`). The table is empty since 2026-12-22. If a PULLBACK version were
   reactivated, H1-H6 would be queued again, the Bonferroni divisor would restart at 1 and the holdout-look
   counter at 0. The application has forgotten its own trial history. The only surviving record is the
   backup dump and the markdown reports.
3. **The holdout is defined as [2026-07-01, data end)** and data end moves forward every day
   (`experiments.py:275-301`). Live paper trades all fall inside it. The learning engine's pattern and
   performance analyses read those paper trades (`learning_engine.py:83-104`, `cost_analysis.py:186-195`)
   and generate proposals from them, which the experiment framework would then "validate" on a holdout that
   contains the same period. This is a leak by design once enough paper trades exist. It has had no effect
   yet (no trades), but it must be closed before the loop is trusted.
4. The regime label used for the quality gate's "regimes covered" comes from the stored 1d EMAs, including
   the non-reproducible EMA200.
5. The edge study's cost hurdle is the **NORMAL** scenario, not CONSERVATIVE: `round_trip_cost_bps` reads
   `cost_report["trades"]` (`edge_study.py:113-126`), which is the primary-scenario log
   (`backtester.py:296`, `PRIMARY_SCENARIO = "NORMAL"`). The report quotes "about 18.5 bps round trip" under
   a CONSERVATIVE heading. The verdict (no edge) does not depend on it, since the measured edge was negative.

## 6. Quality gate (`quality_gate/quality_gate.py`)

Criteria (`:39-44`): >= 50 closed paper trades, >= 2 regime labels, >= 90 forward days, then PF >= 1.2,
max drawdown <= 10 %, expectancy > 0 R. Otherwise INCONCLUSIVE. System-validation track separately.
No automatic promotion; a human decision is recorded (`review_gate`, `:337-369`). That part is sound.

Limitations:
- No statistical test: 50 trades with PF 1.2 is compatible with zero edge. No confidence interval, no
  benchmark (buy and hold, the previous version), no multiple-testing memory.
- The 10 % drawdown limit does not fit v12: its research drawdowns were -23 % (validation) and -34 %
  (development) at the same sizing. As configured, v12 would be failed by the gate for behaving as researched.
  Either the gate or the sizing has to be reconciled by the owner.
- Expectancy in R is ill-defined for the stopless long book: planned risk is set to the full notional
  (`sma_trend.py:284`), so "R" is just the return on notional.
- 50 trades: v12's research turnover is about 44 long trades a year (111 trades in 2.5 validation years) plus
  about 10 shorts a year (73 in 7.3 years). The gate needs roughly a year before it can say anything but
  INCONCLUSIVE.
- Drawdown is taken over all portfolio snapshots, not the active ledger (`quality_gate.py:208` calls
  `portfolio_max_drawdown_pct(db)` without `since`). Harmless today because the table was wiped.

## 7. Summary of what the existing system can and cannot measure

Can: simulate paper trades of the live strategy with observed books and a decomposed cost record; replay the
PULLBACK engine historically with costs; compare PULLBACK parameter variants under a disciplined protocol.

Cannot: backtest any strategy other than PULLBACK; run portfolio-level or multi-asset backtests; test v12;
remember past trials after the wipe; evaluate a strategy against a benchmark with a significance test;
keep the holdout separate from the forward paper period.
