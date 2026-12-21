# Learning review fixes, protocol v2 and first results (2026-12-21)

Trigger: an independent review of the learning loop found that it could not find an edge
and could not reliably tell "no edge" from luck. The owner asked for all fixes.

## What changed
1. **History.** Candles (1h/4h/1d) and USD-M funding backfilled from listing:
   BTC/ETH 2017-08, BNB 2017-11, SOL 2020-08; funding from each perp's launch (2019-09+).
   `python -m app.collector.history_backfill <start>`. Indicator updates are now incremental
   (last 3000 bars, identical values) and run off the event loop.
2. **Bugs.** Losing candidates with few trades are REJECTED (not INCONCLUSIVE); a spec is
   tested once whatever the baseline; the volume finding is no longer mapped to a mismatched
   spec; the baseline cache is keyed on a cost fingerprint.
3. **Protocol v2** (`app/learning/experiments.py`): fixed calendar holdout from 2026-07-01
   (learning insights never read it; each look is counted); development = the whole period
   before it; paired candidate-vs-baseline test on weekly R (moving-block bootstrap);
   alpha = 0.05 / experiments tried; quarters and symbols consistency.
4. **Pre-registered hypotheses H1-H6** and two new optional rules shared by backtest and live:
   `cooldown_hours`, `max_hold_hours` (migration 0011; off on every owner version).
5. **Edge study** (`app/learning/edge_study.py`): each stage of the strategy vs random
   same-direction entries, compared with round-trip costs; weekly job + API + UI.

## Results (development period, CONSERVATIVE costs)
Edge study (v4, ~10,400 signal episodes, 2021-07 -> 2026-06, cost ~18.5 bps round trip):
- 1D trend condition alone: worse than random entries (-3.6 / -21 / -56 bps at 4h/24h/72h,
  intervals entirely below zero).
- trend + 4H pullback: about zero.
- full signal: -0.4 / -3.9 / -8.7 bps, intervals include zero; verdict NO EDGE after costs.

Experiments (all REJECTED: candidate net R < 0):

| Hypothesis | Trades | Expectancy |
|---|---|---|
| v4 baseline | 6,558 | -0.26R |
| H1 cooldown 24h | 2,833 | -0.26R |
| H2 cooldown 72h | 1,444 | -0.28R |
| H3 max hold 48h | 7,251 | -0.27R |
| H4 long only | 3,299 | -0.31R |
| H5 stop 2.5x ATR(4h) | 757 | -0.06R |
| H6 H5 + cooldown 24h | 676 | -0.06R |

The paired test favours candidates that simply trade less (they lose less), which is why
"candidate net > 0" is a separate, required criterion.

## Conclusion
The current entry logic does not predict direction. Parameter tweaks do not create an edge.
A different entry idea is needed: research of new strategy families started on data up to
2026-06-30 only; the sealed holdout from 2026-07-01 is reserved for frozen final specs.
