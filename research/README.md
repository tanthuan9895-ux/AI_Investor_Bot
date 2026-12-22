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
