# Learning Engine Integration (Phase 9, design only)

Date 2026-12-22. **Design proposal. Nothing in `src/` was changed.** It describes how the research discipline built
in `research/` could be connected to the application's learning engine (`src/app/learning/`), and what must be
fixed first. Findings about the current engine are in `EXISTING_STRATEGY_AUDIT.md` section 5.

## 1. Principle

The learning engine may **observe, measure and propose**. It may not select on data it will later be judged on,
and it may not change a live rule. Every proposal becomes a registered experiment; every experiment has a trial
number; every promotion is a human decision.

## 2. What exists and what is wrong with it today

| Component | Keep | Problem to fix before it is trusted |
|---|---|---|
| `experiments.py` protocol v2 (fixed holdout, paired weekly bootstrap, alpha / trials) | yes | works only for PULLBACK overrides; counters live in a table that was wiped; holdout is open-ended and overlaps the forward paper period |
| `edge_study.py` (stage-by-stage return against random entries) | idea | PULLBACK only; cost hurdle uses the NORMAL scenario |
| `pattern_detector.py`, `performance_analyzer.py` | as descriptive reports | no significance test, no multiple-testing control |
| `quality_gate.py` | human decision record | no benchmark, no confidence interval; 10 % drawdown limit contradicts v12's researched drawdown |
| `backtester.py` | PULLBACK replay | cannot run v12 or any portfolio; reads the non-reproducible `indicators` table |

## 3. Proposed architecture

```
 candles / funding (DB, read-only)
        |
        v
 [snapshot builder]  -> frozen files per tier + manifest (sha256)          research/snapshot.py
        |
        v
 [research engine]   -> portfolio simulation, costs, funding                research/engine.py
        |
        v
 [trial registry]    <- every hypothesis, grid, look; hash-chained          research/registry.py
        |
        +--> development studies (tier D)            proposals from the learning engine enter here
        +--> validation looks (budgeted)             never from the learning engine directly
        +--> forward shadow evaluation (tier F)      STRATEGY_GOVERNANCE.md
        |
        v
 [report + human decision]  quality gate records the decision; nothing is activated automatically
```

### 3.1 One ledger

- A single persistent trial ledger replaces `strategy_experiments` row counts as the source of N and of holdout
  looks. Minimum: the `research/registry/trials.jsonl` format (id, kind, spec hash, tier, result, previous hash).
- It must survive a database wipe: stored in the repository (or exported to it on every write), seeded with the
  274 prior trials and the 34 of this program (N = 308 today).
- `experiments_tried`, `holdout_looks` and `already_tested` read this ledger.

### 3.2 Tiers for the learning engine

| Data | Who may read it | For what |
|---|---|---|
| History up to the snapshot end | research engine | development (all of it is already mined; labels D / V / H as in the plan) |
| Forward paper trades and forward bars of the **active** strategy | performance and cost monitoring | health, drift, cost calibration: descriptive only |
| Forward bars for a **candidate** | shadow evaluator only | scheduled, pre-registered looks |

The present leak (pattern detection on paper trades that lie inside the "holdout" the experiment framework later
uses) is closed by rule: **a pattern found in forward paper data may only be tested on bars that come after the
day it was registered.** The fixed constant `HOLDOUT_START = 2026-07-01` stays in the code as the historical
boundary; the forward tier gets its own moving boundary per hypothesis (the registration timestamp).

### 3.3 What the learning engine is allowed to produce

1. **Monitoring** (no trial cost): realised against assumed costs, fill latency, slippage against the book,
   signal counts against the backtest distribution, drawdown against the researched range.
2. **Hypotheses** (cost one trial each when tested): written to the ledger with rationale, exact rule and grid
   *before* any backtest. The 15 surviving features of `FEATURE_DISCOVERY_REPORT.md` are the current feature
   store; new features need a registered test and the false-discovery control over all tests so far (40).
3. **Never**: parameter changes to the active strategy, re-optimisation on recent paper trades, promotion.

### 3.4 Statistics the engine should report for any comparison

Net of CONSERVATIVE costs; paired stationary bootstrap against the active strategy on the same days; deflated
Sharpe with the ledger's N; random-entry percentile; per-year, per-coin and long/short split. The functions are in
`research/stats.py` and have no application dependencies.

## 4. Changes that would be needed in the application (for the owner to schedule; not done)

| # | Change | Why |
|---|---|---|
| 1 | Persist the trial ledger outside the wipeable tables and read counters from it | N and holdout looks restart at zero today |
| 2 | Let the experiment framework and the backtester run `SMA_TREND` (or call the research engine) | the app cannot test its own active strategy |
| 3 | Separate "forward monitoring" from "holdout" in `experiments.py`; forward looks only on bars after registration | closes the leak described above |
| 4 | Stop reading `indicators.ema_200` for backtests and regime labels, or rebuild the table from candles | stored values are not reproducible |
| 5 | Use one definition of CONSERVATIVE (20.5 / 15.5 bps per side) in app and research | two definitions exist |
| 6 | Give the quality gate a benchmark, a confidence interval and a drawdown limit consistent with the strategy | 50 trades with PF 1.2 is compatible with no edge |

Each item touches `src/` and is outside this research program.

## 5. Cost-model feedback loop

The one thing forward paper trading can measure quickly is costs. Proposal: the learning engine keeps, per symbol
and per hour-of-day bucket, the distribution of (fill price - mid) and of the book-walk cost at the paper size,
from the 5-minute snapshots. Once 90 days exist, the research cost scenarios are re-expressed as percentiles of
that distribution (for example CONSERVATIVE = 95th percentile + fee). This is calibration of an assumption, not a
strategy trial, and costs no trial budget; it is still logged in the ledger.

## 6. What this integration does not solve

It does not create clean historical data, it does not shorten forward validation (`RESEARCH_LIMITATIONS.md`
section 4), and it does not confirm the fee tier. It only prevents the system from fooling itself faster.
