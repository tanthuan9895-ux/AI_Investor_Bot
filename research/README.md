# research/

Strategy research program of 2026-12 (Phases 0b-11). Separate from the application: nothing here imports `src/`,
nothing writes to the production database. Reports are in `docs/research/`.

| File | Purpose |
|---|---|
| `snapshot.py` | builds the frozen data snapshot in `research_data/` (outside git): `db` = read-only `COPY ... TO STDOUT`, `perp` = public Binance USD-M klines and mark-price klines, `split` = tier files D / V / H + `manifest.json` (sha256) |
| `data.py` | tier-guarded loader: D by default; V and H only with a pre-registered validation-look id |
| `engine.py` | portfolio backtester: shared cash, 1h execution grid, next-open fills, intrabar stops, perp shorts with funding and liquidation, cost scenarios |
| `stats.py` | metrics, stationary bootstrap, paired test, Reality Check, Holm, BH, PSR / DSR, PBO |
| `strategies.py` | frozen v12 (F1b-01 + RS-1) and the four candidate families; `CONFIGS` is the registered grid |
| `registry.py`, `registry/trials.jsonl` | append-only, hash-chained experiment registry with budget enforcement; `registry/REGISTRY.md` is the generated view |
| `freeze.py` | decision rules frozen before the first run (entry `FREEZE-1`) |
| `features.py`, `descriptive.py` | Phases 1-3: 40 registered feature tests and descriptive statistics (tier D) |
| `run_dev.py` | Phase 6: all configurations on D, stand-alone and as add-on to v12, cost and delay grid |
| `robust.py` | Phase 7: random-entry baselines, PBO, Reality Check, DSR, rule table |
| `validate.py` | Phase 8: the single validation look on V and H |
| `tests/test_engine.py` | cost / funding / stop arithmetic, shared cash, truncation invariance of every builder, reconciliation with the round-2 registry |
| `results/` | small result tables (JSON / CSV) |

Reproduce (Python 3.12 with numpy and pandas; run heavy steps with `nice -n 19`):

```
python research/snapshot.py db && python research/snapshot.py perp && python research/snapshot.py split
python research/tests/test_engine.py
python research/freeze.py
python research/features.py prereg && python research/features.py run
python research/descriptive.py
python research/run_dev.py prereg && python research/run_dev.py run
python research/robust.py
python research/validate.py <ids on the shortlist>
python research/make_registry_md.py
```

The registry is idempotent on ids: re-running a script does not add trials, it appends a new result entry.
A new snapshot gets a new manifest hash; results are tied to the hash recorded with them
(`82729b3d507fe0ad4fde641dc2828256e7c9478b143bea9023c1fa0990fe65cd` for this program).
Seeds: bootstrap 7; random baselines 1000 + i (and 5000 + i for the regime-matched variant).

## Round 4 (2026-12-28): selective short research

Report: `docs/research/round4/SHORT_STRATEGY_REPORT.md`. Result: no candidate; RS-1 stays. Cumulative N = 357.

| File | Purpose |
|---|---|
| `r4_freeze.py` | acceptance rules (registry entry `FREEZE-R4`) and pre-registration of the 37 configurations |
| `r4_strategies.py` | four short families (RSF, EXH, TRL, M4H), the registered grid and the sensitivity perturbations |
| `r4_common.py` | frozen trade-level measurements (Wilson interval, losing streak, episodes, profile rules) |
| `r4_run.py` | Phase B: all configurations on D, stand-alone, as add-on to v12 and as replacement of RS-1 |
| `r4_robust.py` | Phase C: random-entry twins, family-best, sensitivity, PBO, deflated Sharpe, shortlist note |
| `r4_validate.py` | Phase D: the single validation run on V and H |
| `r4_tables.py` | renders `results/r4/tables.md` for the report |
| `tests/test_r4.py` | RS-1 identity, truncation invariance of every round-4 builder, helpers, round-4 budget |

`registry.py` keeps a separate round-4 budget (entries with `round=4`); the round-3 counters are unchanged.
Environment used: Python 3.12.16, numpy 2.2.1, pandas 2.2.3.

## Round 5 (2026-12-28): cycle-aware DCA research

Report: `docs/research/round5/CYCLE_DCA_REPORT.md`. Result: price-threshold DCA (Mayer multiple, drawdown) is not
materially better than plain monthly DCA; a halving-calendar rule with profit-taking passes the frozen rules on two
market tops only (weak evidence, paper-tracking at most). Nothing implemented. Cumulative N = 403.

| File | Purpose |
|---|---|
| `r5_core.py` | signals (Mayer multiple, drawdown from the high, months since halving), the 30 registered configurations and 16 perturbations, closed-budget contribution simulator, money-weighted metrics |
| `r5_freeze.py` | investor setup, metrics and acceptance rules (registry entry `FREEZE-R5`), pre-registration, full-history look `VL-R5-FULL` |
| `r5_run.py` | the single full-history run: benchmarks, epochs, tiers, every start month, cost / pay-day stress, random-timing baselines, single-decision neutralisation, leave-one-cycle-out, statuses, v12 correlation |
| `r5_shift.py` | lists the circular shifts of the registered random-timing baseline one by one (timing sensitivity; no new trial) |
| `r5_tables.py` | renders `results/r5/tables.md` for the report |
| `tests/test_r5.py` | contribution accounting, closed budget, no look-ahead (synthetic and tier D), rule zones, metrics, round-5 budget |

`registry.py` keeps a separate round-5 budget (entries with `round=5`: 30 configurations in 4 families, 16
perturbations, 1 full-history look); the counters of rounds 3 and 4 are unchanged.

## Round 6 (2026-12-28): price scenarios 2027-2030 (descriptive, not a strategy trial)

Report: `docs/research/round6/PRICE_SCENARIOS_2027_2030.md`. Probabilistic scenario bands per month for BTC / ETH / SOL /
BNB, not forecasts. Nothing selected, nothing implemented. Cumulative N unchanged (403).

| File | Purpose |
|---|---|
| `r6_projection.py` | joint stationary block bootstrap of monthly log returns (variants RAW / SHRUNK / ZERO drift), halving-cycle analogs, calibration from past anchors; writes `results/r6/` (`monthly_<COIN>.csv`, `summary.json`, `tables.md`, calibration CSVs) |
| `tests/test_r6.py` | seed reproducibility, nothing after the anchor is used, drift variants, analog alignment, budgets untouched |

Registry: `PROJ-R6-FULL`, kind `engine_check` with `round=6` (opens D+V+H, counts against no budget).

## Round 7 (2026-12-28): v12 with 2x / 3x leverage (diagnostic, not a strategy trial)

Report: `docs/research/round7/LEVERAGED_V12_REPORT.md`. Leverage raises the return less than proportionally and the
drawdown proportionally or more (CAGR 77 % / 125 % / 154 %, max drawdown -25 % / -50 % / -66 % at 1x / 2x / 3x,
2020-09-15 .. 2026-12-21, conservative costs); one liquidation at 3x (SOL, 2025-10-10), none at 2x. Nothing selected,
nothing implemented. Cumulative N unchanged (403).

| File | Purpose |
|---|---|
| `r7_leverage.py` | `simulate_lev`: port of `engine.simulate` for one signal sleeve with isolated-margin perp longs / shorts at a leverage (funding paid by longs, mark-price liquidation, margin availability); variants BASE / P1 / L2 / L3 / L2B / L3B / L2BE / L3BE, cost scenarios, no-trim + 1h delay, staggered window, bootstrap of drawdown and terminal wealth; writes `results/r7/` |
| `tests/test_r7.py` | liquidation arithmetic on synthetic paths, funding sign and margin effect for longs, costs and margin availability, 1x perp = spot when prices agree, BASE reproduces the engine on tier D, no look-ahead / nothing after the anchor, budgets untouched |

Registry: `LEV-R7-V12`, kind `engine_check` with `round=7` (opens D+V+H, counts against no budget).

## Round 8 (2026-12-30): "a trade every day and a profit every day?"

Report: `docs/research/round8/DAILY_PROFIT_REPORT.md`. Result: no configuration is profitable on every day and none
passes the frozen rules. Funding carry (long spot + short perp) is positive on about two thirds to three quarters of
the days with a small yield (INCONCLUSIVE); daily intraday shorts and small-target / wide-stop shorts lose money after
costs (FAIL). Nothing implemented. Cumulative N = 443.

| File | Purpose |
|---|---|
| `r8_core.py` | `carry_sim` (cash-and-carry account: both legs' costs, funding, spot-perp basis, resize band, mark-price margin monitor), carry signal from trailing funding, intraday short builders on hourly decision rows (`engine.simulate`), the 28 registered configurations and 12 perturbations, frozen day-level measurement and rule evaluation |
| `r8_freeze.py` | measurement and acceptance rules (registry entry `FREEZE-R8`), pre-registration, full-history look `VL-R8-FULL` |
| `r8_run.py` | the single full-history run: benchmarks (v12, RS-1), all configurations at conservative / normal / stress costs and +1 h delay, perturbations, funding statistics, multiple-testing statistics, verdicts; writes `results/r8/` (`summary.json`, `daily_returns.csv`, `config_table.csv`, `funding_stats.csv`) |
| `r8_tables.py` | renders `results/r8/tables.md` for the report |
| `tests/test_r8.py` | carry cost arithmetic, funding sign (negative funding = the carry pays), basis divergence, resize band, trailing funding strictly before the decision, truncation invariance of the carry account and of every intraday builder, one-entry-per-day semantics, measurement helpers, round-8 budget |

`registry.py` keeps a separate round-8 budget (entries with `round=8`: 28 configurations in 3 families, 12
perturbations, 1 full-history look); the counters of rounds 3-5 are unchanged. A grid / range family was not
registered: resting limit-order ladders cannot be modelled honestly with next-open market fills.

```
python research/r8_freeze.py
python research/tests/test_r8.py
nice -n 19 python research/r8_run.py && python research/r8_tables.py
python research/make_registry_md.py
```
