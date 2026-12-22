# Validation Methodology (Phase 5, frozen)

Date 2026-12-22. This is the text of registry entry `FREEZE-1` (`research/freeze.py`), written to
`research/registry/trials.jsonl` before the first research run, plus the mechanics that enforce it. Nothing here was
changed after results were seen. Deviations and judgement calls are listed in section 8.

## 1. Data tiers

| Tier | Period | Label | Use |
|---|---|---|---|
| D | first bar .. 2022-12-31 | development (heavily mined) | all exploration, tests, grids, selection |
| V | 2023-01-01 .. 2026-06-30 | validation, **contaminated** | one replication look at frozen specifications |
| H | 2026-07-01 .. 2026-12-21 | holdout, **spent** | same look, own line, never used to select |
| F | after 2026-12-21 | forward, clean | not in the snapshot; never loaded by research code |

Enforcement: the snapshot (`research_data/`, sha256 of every file in `manifest.json`, manifest hash
`82729b3d507fe0ad4fde641dc2828256e7c9478b143bea9023c1fa0990fe65cd`) is split into physically separate files per
tier. `research/data.py` opens tier D by default and refuses V or H unless it is given the id of a pre-registered
`validation_look` entry. Features may read earlier bars across a boundary; no statistic is computed with later data.
`HOLDOUT_START = 2026-07-01` in the application is unchanged.

## 2. Trial accounting

N0 = 274 prior trials. Budget: 40 feature tests, 60 configurations in 6 families, 3 validation looks. The registry
refuses a pre-registration that would exceed the budget. Counters are computed from the file. Used: 40 feature
tests, 34 configurations in 4 families, validation looks as reported in `EXPERIMENT_RESULTS.md`.

Tamper evidence: the parent session owns git, so instead of "one commit before the run, one after", the registry
is an append-only hash chain: every entry stores the sha256 of the previous entry
(`registry.verify_chain()`). Pre-registration and result are separate entries with timestamps.

## 3. Engine

`research/engine.py`. One account, shared cash, no leverage; sleeves in priority order (v12 first). 1h execution
grid: a decision at a 4h/1d bar close is filled at the open of the first available 1h bar at or after the close
(plus an optional delay). Stops and targets are checked on every 1h bar, stop before target, gaps fill at the open;
outage hours cannot trade. Shorts are priced on perp 1h klines and exist only once the perp is listed; funding is
`+units x rate x mark` for events with entry < t <= exit (mark: event mark, else mark-price kline, else perp open,
else spot close); a 1x short is liquidated at entry x 1.95 with loss of the margin. Equity is marked at 00:00 UTC.

Tests that passed before any research run (`research/tests/test_engine.py`):
- cost, funding, stop/target, gap, liquidation and shared-cash arithmetic against hand-computed examples;
- **truncation invariance** of every builder (v12 and all 34 configurations): signals, closed trades and equity up
  to three cut dates are identical when all later data is removed;
- **reconciliation**: frozen F1b-01 on D gives CAGR 67.53 %, Sharpe 1.778, max drawdown -34.20 % (round-2 registry:
  67.5 / 1.78 / -34.2); F1b-01 + RS-1 gives 73.47 % / 1.900 / -29.17 % (registry 73.5 / 1.9 / -29.2).

## 4. Costs

| Scenario | Spot per side | Perp per side | Use |
|---|---|---|---|
| zero | 0 | 0 | diagnostic |
| normal | 13 bps | 8 bps | sensitivity |
| **cons** | **20.5 bps** (10 fee + 10.5 spread/slippage) | **15.5 bps** (5 + 10.5) | primary |
| stress | 30.75 bps | 23.25 bps | 1.5 x cons, rule 6 |

Fee tier: standard spot 0.10 % taker, **no BNB discount** (not confirmed by the owner; the fee rows stay
unconfirmed). Impact: `k x sigma_1h x sqrt(notional / average 1h quote volume)`, charged above the slippage
allowance, with a 10,000 USDT paper equity that compounds. Funding for perp shorts only. Maker fills are not modelled.

## 5. Decision rules on D (CONSERVATIVE costs, all required)

1. Net PnL > 0; Sharpe confidence interval reported; stand-alone t >= 3.0 on daily returns, **or**, as an add-on,
   a paired stationary bootstrap of the Sharpe difference (v12 + candidate) - (v12) with P(no gain) < 0.05 after
   Holm adjustment across the family-best configurations.
2. Sample: >= 100 trades, or >= 30 independent episodes over >= 4 calendar years.
3. Above the 95th percentile of a random-entry baseline (300 repetitions; matched number of entries per coin,
   matched holding times, same sizing, stops and costs).
4. All registered grid neighbours profitable; PBO < 0.2 (CSCV, 6 blocks, 20 splits, 30-day purge and embargo).
5. Majority of calendar years positive; positive on at least 3 of 4 coins.
6. Net positive at stress costs and with an execution delay of +1 h and +24 h.
7. No single trade or calendar month contributes more than 25 % of net PnL.

Validation (V and H in one run): net > 0 at CONSERVATIVE on both lines, Sharpe at least half the D Sharpe, short
book (if any) positive on its own.

Statuses: **PASS** = all D rules and validation. **FAIL** = net <= 0 on D, or fails validation on sign.
**INCONCLUSIVE** = positive but misses a statistical rule. **NEEDS MORE DATA** = sample rule not met.
PASS is research success only; it does not make a strategy production-ready.

Shortlist rule: at most 3 configurations, at most one per family (the family-best = highest stand-alone
CONSERVATIVE Sharpe on D among configurations meeting rule 2). A family-best is eligible for the validation look if
net > 0, the add-on Sharpe difference is > 0, and rules 2, 3 and 6 hold. A configuration that missed any D rule
can end at most INCONCLUSIVE whatever validation shows.

## 6. Statistics

- Sharpe from daily returns x sqrt(365); t = mean / sd x sqrt(n).
- Stationary bootstrap (Politis-Romano), mean block 10 days, 5,000 resamples, seed 7: Sharpe interval; paired
  Sharpe difference against v12 on the same resampled days.
- Deflated Sharpe ratio with N = 308 and the variance of the Sharpe ratios of this program's 34 configurations;
  a second figure with the round-2 threshold (SR0 = 2.03 annualised).
- White's Reality Check over all 34 configurations: stand-alone against cash, and add-on against v12.
- Holm adjustment of the add-on p-values across the family-best configurations.
- PBO by combinatorially symmetric cross-validation per family grid and over all 34 configurations.
- Random-entry baseline as in rule 3, seeds 1000 + i; for the market-neutral family the long/short slots are
  assigned to random eligible coins with the same persistence as the real assignment. The same random twins are
  also run as add-ons to v12 (150 repetitions).
- Feature tests: `FEATURE_DISCOVERY_REPORT.md` section 1; Benjamini-Hochberg at 10 %.

## 7. Benchmarks

Cash; equal-weight buy and hold (daily rebalanced, no costs); frozen v12 recomputed in the research engine (with
impact costs, which the round-2 figures did not have: CAGR 73.43 %, Sharpe 1.899, max drawdown -29.18 % on D).

## 8. Judgement calls and deviations (disclosed)

1. **Rule 1 has two forms.** The frozen text accepts a stand-alone t >= 3 *or* the paired add-on test. The owner's
   goal is an add-on to v12, so the final statuses treat the paired add-on test (1b) as binding and report the
   stand-alone t (1a) next to it. This is the stricter reading. It was decided after the development results were
   seen, and it changes a status only downwards.
2. **Evaluation start of CSMN** is 2020-02-10 (first date with three listed perps), registered with the family.
3. **Open positions at a tier end** are marked to market, not force-closed; they are counted in equity but not in
   the trade list.
4. **Git**: no commits were made by the research agent; the hash chain replaces commit-based pre-registration.
5. **4h perp and mark-price klines** were downloaded (public endpoints) along with 1h and 1d; only the 1h and 1d
   files are used by the engine and the tests.
6. The truncation-invariance test executes every configuration on D. It asserts equality only; no performance
   figure is produced or inspected by it. Its first execution (v12 and the ten TOM configurations, then an abort on
   a dtype bug in the test itself) happened a few minutes **before** the 34 registry entries were written; the grid
   was already fixed in `strategies.py` and was not changed afterwards. The full test passed before the
   development run.
7. The plan's "shift test" is implemented as the +1 h and +24 h delay runs for every configuration (section 2 of
   `OVERFITTING_AND_ROBUSTNESS_REPORT.md`).
8. **Tiers V and H were opened three times in total**, all logged: the validation run itself (three look ids, one
   run); a diagnostic of the frozen SHK-04 run that splits the joint account's PnL between v12 and the sleeve
   (no new configuration, no parameter change); and `BENCH-V12-EXEC`, the execution-sensitivity table of the
   frozen v12 (its V and H results were already known from round 2). None of them was used to select anything.
9. The Sharpe criterion of the validation rule ("at least half the D Sharpe") was applied to V and H combined;
   this was written into the look's registry entry before the tier files were opened.
