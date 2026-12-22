# Research Execution Plan (proposal for owner review)

> **Update 2026-12-22:** the owner approved this plan (decisions recorded in registry entry `FREEZE-1` and
> `VALIDATION_METHODOLOGY.md`) and it was executed. Outcome: `FINAL_RECOMMENDATION.md`. The text below is the
> original proposal, kept unchanged for the record.

Date 2026-12-22. Status: **PROPOSAL. Nothing below has been run.** Phase 0 (audit) is complete; its findings
are in `DATA_INVENTORY.md`, `DATA_QUALITY_REPORT.md`, `EXISTING_STRATEGY_AUDIT.md`,
`BACKTEST_ENGINE_AUDIT.md` and `RESEARCH_LIMITATIONS.md`. No strategy has been designed or tested for this
program. Research starts only after the owner answers section 9.

Scope: BTC/ETH/SOL/BNB against USDT, 1h/4h/1d, paper only. Longs are spot. Shorts are a hypothetical 1x
USD-M perp simulation, reported separately. No real orders, no leverage, no changes to the application or to
the active strategy without owner approval.

## 1. The partition problem and the proposal

### 1.1 What the code says (source of truth, unchanged)

`src/app/learning/experiments.py:63`: `HOLDOUT_START = datetime(2026, 7, 1, tzinfo=utc)  # fixed; never moves`.
Development is everything before it. This boundary is kept exactly as it is.

### 1.2 What actually happened to each period

The brief's split (Development 2017-2022, Validation 2023-2026, Holdout) assumes periods that are still
unseen. They are not (`RESEARCH_LIMITATIONS.md` section 1):
- 2017-2023 was used to select among 264 logged configurations.
- 2023-01..2026-06 has had 10 logged validation looks and heavy in-app use at 1h.
- The sealed holdout from 2026-07-01 had its single look spent on F1b-01, and five more systems were then
  validated through 2026-12-21.

### 1.3 Proposed tiers

The calendar boundaries stay. Each period gets an honest label and a rule.

| Tier | Period | Label | Allowed use |
|---|---|---|---|
| **D** | first bar .. 2022-12-31 | Development (heavily mined) | All exploration, feature discovery, hypothesis design, grids, selection. Results reported as in-sample |
| **V** | 2023-01-01 .. 2026-06-30 | Validation, **contaminated** | Replication check of frozen specs only. Never selection. Fixed look budget. Reported as "contaminated out-of-sample" |
| **H** | 2026-07-01 .. snapshot end (2026-12-22) | Holdout, **spent** | Same look as V, reported on its own line. Not called a holdout result |
| **F** | after the snapshot end | Forward, **clean** | Evaluation of frozen specs only, by a separate script, on a pre-registered schedule. Research code never loads it |

Why D ends at 2022-12-31: it matches the owner's brief and research round 2, and it keeps 4 years (V + H)
that the new program's selection never touches. Inside this program V and H are untouched by *new*
hypotheses even though the periods are known; that is the most that can be honestly offered.

Mechanics that make the tiers real:
- One frozen data snapshot (section 5.1) split into physically separate files per tier. Development code can
  only open the D files. The validation script requires a registry entry id to open V and H.
- Features that need warm-up may read earlier bars across a boundary (backwards only). No statistic,
  threshold, normalisation or parameter is ever computed with data after the boundary of the tier in use.
- **Purging and embargo** inside D for any cross-validated choice: test blocks are separated from training
  blocks by a purge equal to the longest feature lookback that overlaps the label horizon, plus an embargo
  equal to the longest holding period (proposal: 30 days for daily rules, 5 days for 1h/4h rules). Trades
  open at a tier boundary are closed at the boundary and flagged.
- Selection inside D uses combinatorially symmetric / purged cross-validation over about 6 contiguous blocks
  to estimate the probability of backtest overfitting (PBO) for each family grid.

### 1.4 Optional sources of genuinely untouched data (owner decision)

1. **Forward data** (tier F). Clean, slow (`RESEARCH_LIMITATIONS.md` section 4).
2. **Out-of-universe replication**: public Binance klines of other liquid USDT pairs the project has never
   examined, used only to check that a frozen rule is not specific to four hand-picked coins. Not traded.
   Caveats: correlated with BTC, survivorship. Needs a new public-data download.
3. **Pre-2017 BTC daily history** from an older venue, for daily BTC rules only. Different market structure.
   Needs an external download.

Options 2 and 3 are replication evidence, not a holdout for the four target pairs.

## 2. Multiple-testing accounting

- The trial ledger starts at **N0 = 274** (264 logged research configurations + 10 in-app PULLBACK
  configurations). Unlogged looks are acknowledged as uncounted.
- Every evaluated configuration is one trial: each parameter set, each symbol subset, each variant. Feature
  studies count too: each (feature, horizon, direction) test is one logged hypothesis.
- **Proposed budget for this program**: at most 40 feature-level tests (Phases 2-4) and at most
  60 strategy configurations in at most 6 families (Phase 6). Cumulative N <= 334 strategy trials.
  Validation looks: at most 3 frozen specifications, one look each, V and H in the same run.
- Statistics reported for every candidate:
  - net Sharpe, its stationary-bootstrap confidence interval, and the t-statistic;
  - deflated Sharpe ratio with cumulative N (expected to be low; reported regardless);
  - a family-wise test **within this program**: White's Reality Check / Hansen SPA-style stationary bootstrap
    of the best configuration against the benchmark, plus Holm-adjusted p-values across the shortlist;
  - feature-level tests: Benjamini-Hochberg false discovery rate at 10 % on D;
  - PBO from the family grid;
  - percentile against a random-entry baseline with matched exposure and holding times.
- For reference (computed in Phase 0): with N = 274-334 the expected best z of pure-noise trials is 2.9, and
  a Bonferroni 5 % threshold is z = 3.6. Candidates with t below about 3 on D are expected to be noise.

## 3. Pre-registered decision rules (proposed; fixed before any run)

Development (tier D), CONSERVATIVE costs, all required:
1. Net PnL > 0 and Sharpe confidence interval reported; t >= 3.0 for a stand-alone strategy, or for an add-on
   to v12 a paired bootstrap of the difference with P(no gain) < 0.05 after Holm adjustment.
2. Sample: >= 100 trades, or >= 30 independent episodes over >= 4 calendar years for low-turnover rules.
3. Above the 95th percentile of the random-entry baseline.
4. Parameter neighbours on the registered grid are also profitable (a plateau, not a peak); PBO < 0.2.
5. Majority of calendar years positive; positive on at least 3 of the 4 coins, or the restriction to fewer
   coins was registered in advance with a reason.
6. Still net positive at 1.5 x CONSERVATIVE costs and with a one-bar execution delay.
7. No single trade or month contributes more than 25 % of net PnL.

Validation (V and H, one look): net > 0 at CONSERVATIVE costs, same sign of edge on both V and H lines,
Sharpe at least half the D Sharpe, short book (if any) positive on its own.

Statuses: **PASS** = all D rules + validation. **FAIL** = net <= 0 on D at CONSERVATIVE, or fails validation
on sign. **INCONCLUSIVE** = positive but misses a statistical rule. **NEEDS MORE DATA** = sample rule not met.
PASS is research success only. Production readiness additionally needs the forward shadow evaluation
(Phase 10) and an owner decision. No status triggers any change in the application.

Benchmarks for every table: cash, equal-weight buy and hold, and the frozen v12 specification
(F1b-01 + RS-1) recomputed in the research engine.

## 4. Cost model for the research engine

All numbers come from the application's configuration; where the app is ambiguous one definition is fixed here.

| Component | Research assumption | Source |
|---|---|---|
| Spot fee | 10 bps per side, taker (maker = 10 bps) | `fee_schedules` rows 1-4, `is_confirmed = false` |
| Perp fee | 5 bps taker, 2 bps maker | `fee_schedules` rows 5-8, unconfirmed |
| Spread + slippage, NORMAL | 1.0 + 2.0 = 3 bps per side | `costs/params.py:27-31` |
| Spread + slippage, **CONSERVATIVE (primary)** | 1.5 x (2.0 + 5.0) = 10.5 bps per side | `params.py:32-36` with multipliers applied, as in prior research (`prior_research/round2/code/lib.py:10`) |
| Total per side | NORMAL: spot 13, perp 8 bps. **CONSERVATIVE: spot 20.5, perp 15.5 bps.** STRESS = 1.5 x CONSERVATIVE (30.75 / 23.25). ZERO as a diagnostic only | derived |
| Impact | square-root model `k * sigma_1h * sqrt(notional / avg 1h quote volume)`, k = 1.0, charged above the slippage allowance; matters only in thin early history | `costs/engine.py:243-247` |
| Funding (shorts only) | stored rates, cash flow `-q * rate * mark`, events with `entry < t <= exit`; mark = event mark price, else perp close, else spot 1h close (flagged) | `costs/funding.py`, `funding_rates` |
| Short prices | perp klines where they exist; otherwise the result is flagged "spot-priced hypothetical" | needs perp klines, section 9 |
| Liquidation | 1x isolated short liquidated at entry x 1.95, whole margin lost | round-2 convention |
| Execution | decide at bar close, fill at next bar open; sensitivity with one extra bar of delay (for 1d: fill at the 01:00 UTC 1h open, mirroring the live bot's latency) | `EXISTING_STRATEGY_AUDIT.md` 3.2 |
| Stops/targets | intrabar, stop first when both in range, gaps fill at the open; first bar after an exchange outage treated as a gap | `strategy/exit_rules.py` |
| Notional | 10,000 USDT paper equity, positions capped at 25 % | v12 configuration |

Stated weaknesses: fees unconfirmed; spread and slippage are constants because only 29 hours of books exist
(observed half-spread plus book walk at 2.5k USDT was 0-1.2 bps per side, so CONSERVATIVE is well above the
one observation there is); flat fees across history; no maker-fill model, so maker-dependent strategies are
out of scope. Order-book features are excluded from historical research.

## 5. Infrastructure to build (before Phase 1)

Separate from the application. Proposed location: a new top-level `research/` directory. It does not import
the app's database session and never writes to production.

### 5.1 Frozen data snapshot
- One read-only export (`COPY ... TO STDOUT`) of closed candles and funding. The Phase 0 export of all
  386,621 candles was a single short `COPY` (not timed).
- Files per tier (D, V, H) plus `manifest.json`: sha256, row counts, min/max times, the SQL, snapshot time.
- Loader adds `bar_complete` (partial outage bars), `gap_before`, and drops the forming candle.
- Storage: outside git, in a durable directory (not the scratchpad). Location is an owner decision.
- Features are always computed from candles. The `indicators` table is never read.

### 5.2 Research backtester
- Inputs: a signal function that sees a truncated panel; outputs orders. Event loop over bars with next-open
  execution, configurable delay, stop/target/trailing/time/signal exits, partial exits.
- Portfolio accounting: shared cash, per-position cap, daily mark-to-market, separate long (spot) and short
  (perp) books and a combined view.
- Cost and funding module as in section 4. Metrics: CAGR, Sharpe, Sortino, max drawdown, time under water,
  exposure, turnover, trades, PF, expectancy, per-year / per-coin / per-regime tables, cost decomposition.
- Statistics module: stationary and block bootstrap, PSR/DSR, Reality Check, Holm and BH, PBO, random-entry
  baseline.

### 5.3 Tests that must pass before any research run
- **Truncation invariance**: signals and trades up to time t are identical when all data after t is removed.
- **Shift test**: lagging every signal by one bar must not improve results systematically.
- Cost unit tests against hand-computed examples; funding parity with `app/costs/funding.py` on sample trades.
- **Reconciliation** with known results on already-seen windows (an engine check, not a new look): the frozen
  F1b-01 and RS-1 specifications must reproduce the registry figures (for example F1b-01 on the round-2
  development window: CAGR 67.5 %, max drawdown -34.2 %, Sharpe 1.78 at CONSERVATIVE costs).

### 5.4 Experiment registry
- Append-only `registry/trials.jsonl` plus a readable `REGISTRY.md`. Seeded with the 274 prior trials by
  reference to `prior_research/`.
- Each entry: id, time, phase, hypothesis and rationale, full specification, spec hash, code commit, data
  manifest hash, tier, cost scenario, random seed, result summary, status, and whether it was a validation look.
- **Pre-registration is a git commit made before the run**; the result is a later commit. Git history is the
  tamper-evidence. Failed and abandoned experiments stay in the file.
- Counters (N, feature tests, validation looks) are computed from the file, never typed by hand.

### 5.5 Compute estimate (estimate, not measured)
Data are small (about 387k bars). A daily portfolio simulation should take well under a second and a 1h
simulation of four coins a few seconds in NumPy. The budget of 60 configurations x 4 cost scenarios, 5,000
bootstrap resamples for a shortlist, 300 random-entry repetitions for up to 10 configurations and about 15
cross-validation splits is on the order of **1-3 CPU-hours in total** on this machine, run with
`nice -n 19`. One reference point measured in Phase 0: the existing pure-Python signal parity check over
12,485 symbol-days took 19.5 s. Production load: one snapshot export; nothing else touches the database.

## 6. Phase plan

The brief's Phases 2-10 were available to this audit only through its deliverable list; the mapping below
follows that list and should be corrected by the owner if a phase is misplaced.

| Phase | Work | Tier | Output | Gate |
|---|---|---|---|---|
| 0 | Audit (done) | all, read-only | the five audit files + this plan | owner review |
| 0b | Build snapshot, engine, tests, registry (section 5) | D for tests; seen windows for reconciliation | `research/`, passing tests | reconciliation within tolerance |
| 1 | Market behaviour: trend, momentum, mean reversion, volatility clustering, breakouts and failures, pullbacks, cross-asset correlation and lead-lag, cross-timeframe relations, per-coin differences | **D only** | `MARKET_BEHAVIOR_ANALYSIS.md` | descriptive; each conditional-return test is logged |
| 2 | Regime analysis: causal regime definitions, persistence, transition statistics, detection lag | D only | `MARKET_REGIME_ANALYSIS.md` | no hindsight labels in tradable rules |
| 3 | Feature discovery: candidate features from candles and funding; information coefficient by horizon with block-bootstrap intervals; stability by year and coin; redundancy | D only, <= 40 logged tests, BH-FDR 10 % | `FEATURE_DISCOVERY_REPORT.md` | only features that survive FDR and are stable go forward |
| 4 | Hypotheses: economic rationale, exact rules, grids and decision rules written and committed **before** any backtest | none | `STRATEGY_HYPOTHESES.md`, registry entries | owner sees the list before runs |
| 5 | Methodology freeze: section 3 rules, cost model, statistics, look budget | none | `VALIDATION_METHODOLOGY.md` | owner approval |
| 6 | Development experiments: <= 6 families, <= 60 configurations | D | registry entries, per-candidate result sheets | every run logged, including failures |
| 7 | Robustness and overfitting: PBO, parameter surfaces, cost and delay stress, random-entry baselines, subperiods, per-coin, bootstrap, DSR with cumulative N | D | `OVERFITTING_AND_ROBUSTNESS_REPORT.md` | shortlist of <= 3 frozen specifications, or none |
| 8 | Validation look: one run for the shortlist | V and H | validation section of the result sheets | no change after the look |
| 9 | Final comparison table and statuses | - | final recommendation (PASS / FAIL / INCONCLUSIVE / NEEDS MORE DATA) | owner review |
| 10 | Shadow evaluation design: frozen spec replayed on forward bars by a separate read-only script; look schedule (for example quarterly) and falsification rule registered in advance | F | shadow plan; no activation | owner decision |
| 11 | Deliverable package and, only if a candidate passed, an implementation proposal (rules, parameters, code changes, tests, integration points) | - | documents under `docs/research/` | **no implementation or activation without owner approval** |

Stopping rule: if Phase 3 finds no feature that survives, or Phase 7 leaves no candidate, the program stops
and reports that result. The budget is not extended to rescue it.

## 7. Standing rules

- Evidence before conclusions; net of costs; development never sees V, H or F.
- Every experiment is registered before it runs and stays in the registry whatever the outcome.
- Bugs found after a run: fix, rerun the same specification, log both; no new configuration without a new entry.
- Long and short results are always shown separately as well as combined. Shorts are labelled hypothetical.
- Nothing is promoted automatically. The active strategy (v12) and the application are not modified.
- Read-only access to production. Heavy local work runs with `nice -n 19`.

## 8. Issues found in Phase 0 that are outside the research program

These concern the application. None is fixed by this plan; each needs an owner decision.

1. `indicators.ema_200` is inconsistent with the candles for long stretches (frozen rows). Affects the
   PULLBACK engine's stored inputs and regime labels, not v12.
2. The in-app experiment ledger (trial count, holdout looks, tested specs) was lost in the wipe; the
   framework would restart its counters at zero.
3. The in-app holdout is open-ended and includes the forward paper period that the learning engine mines.
4. The quality gate's 10 % drawdown limit contradicts v12's researched drawdown (-23 % to -34 %).
5. v12 live execution lags the daily close by up to about 70 minutes; its research assumed the daily open.
6. CONSERVATIVE costs mean 17 bps per side in the app's backtests and 20.5 bps in the research that chose v12.
7. No fee schedule before 2020-01-01; fee rows unconfirmed.
8. The app cannot backtest or experiment on its own active strategy type.

## 9. Decisions needed from the owner

1. **Partition**: accept the tier labels in 1.3 (D to 2022-12-31; V contaminated; H spent; only forward data
   is clean), with the 2026-07-01 boundary in code unchanged?
2. **Trial budget**: accept <= 40 feature tests, <= 60 configurations in <= 6 families, <= 3 validation
   looks, on top of the 274 already spent? A larger budget lowers the credibility of any result.
3. **Decision rules** in section 3, including t >= 3 on development and the benchmark set?
4. **Goal**: is a candidate meant to replace v12, to be added alongside it, or either? This fixes the
   benchmark and the paired test.
5. **Costs**: CONSERVATIVE = 20.5 / 15.5 bps per side as primary? And please confirm the actual Binance fee
   tier and whether fees are paid in BNB, so the fee rows can be marked confirmed.
6. **Shorts and timeframes**: keep hypothetical perp shorts in scope? Keep 1h strategies in scope given
   round-trip costs of about 41 bps (spot, CONSERVATIVE) against a median 1h BTC move of 25 bps?
7. **New public data downloads** (read-only, public endpoints, stored in research files, not in the app DB):
   (a) perp klines at 1h/4h/1d and mark-price klines for the four symbols, needed for honest short
   simulation; (b) optional out-of-universe pairs for replication; (c) optional pre-2017 BTC daily data.
8. **Locations**: `research/` at the repository root for code and registry? A durable directory outside git
   for the data snapshot?
9. **Prior research archive**: keep `docs/research/prior_research/` (registries, code, frozen specs copied
   from the volatile scratchpad during this audit) in the repository?
10. **Application issues** in section 8: which, if any, should be fixed, and when (separately from research)?
