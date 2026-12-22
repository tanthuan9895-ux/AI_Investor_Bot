# Market Regime Analysis (Phase 2)

Date 2026-12-22. Tier **D only**. Code `research/descriptive.py`, output `research/results/descriptive.json`; the
regime tests are T38 and T26 in `research/features.py`. Regime labels used in any rule are causal: they use closed
daily bars up to the decision time. Hindsight turning points appear in section 3 only, to measure detection lag.

## 1. Definitions examined

| Regime | Definition at daily close d | Status |
|---|---|---|
| R-trend | BULL if BTC close > SMA100(BTC), else BEAR | the detector already used by v12's short book (round-2 "R02") |
| R-vol | HIGH if BTC 30-day sigma > its trailing 365-day median (min 180 days), else LOW | descriptive |
| R4 | R-trend x R-vol, four states | descriptive |
| Breadth | share of listed coins above their own SMA50 | feature T26 |

No new detector was fitted. Round 2 already spent 13 detectors and 113 configurations on this question; fitting more
on the same two cycles would add trials, not knowledge.

## 2. Persistence

R-trend in D: 31 bull and 31 bear episodes; 46.7 % of days bull, 53.3 % bear. Mean episode 28 days (bull) and 32 days
(bear), but the **median is 6 and 2 days**: 14 of 31 bull episodes and 18 of 31 bear episodes last five days or
less. The regime is a few long runs (longest 203 and 150 days) plus many whipsaws around the average.

R4 occupancy: bear/low-vol 33.4 %, bear/high-vol 20.5 %, bull/low-vol 24.6 %, bull/high-vol 21.4 % of days.
Daily probability of staying in the same state: 0.92-0.95 (mean run 13-21 days). Transitions go almost always
through a neighbouring state; a direct jump bull/high-vol -> bear/low-vol was never observed.

Mean daily log return of the *next* day by state (descriptive, not a test; bps):

| Coin | bear / low vol | bear / high vol | bull / low vol | bull / high vol |
|---|---|---|---|---|
| BTC | -6.3 | -23.2 | -2.2 | +53.3 |
| ETH | -15.9 | -27.8 | +10.2 | +57.6 |
| SOL | -95.7 | -4.1 | +47.9 | +124.8 |
| BNB | -2.3 | -12.7 | +17.1 | +84.4 |

The whole positive drift of D sits in the bull/high-volatility state (one fifth of the days). This is one way of
restating section 1 of the behaviour report: returns came from a few explosive stretches. It rests on two bull
markets; it was not tested and is not used as a rule.

## 3. Detection lag

Hindsight turning points: BTC daily closes, zigzag with a 40 % reversal. Lag = days from the turning point to the
first day the causal R-trend label agrees.

| Turn | Date | Regime flips | Lag (days) | Move already gone |
|---|---|---|---|---|
| trough | 2017-09-14 | 2017-11-24 | 71 | +155 % |
| peak | 2017-12-16 | 2018-01-22 | 37 | -44 % |
| trough | 2018-12-15 | 2019-02-19 | 66 | +22 % |
| peak | 2019-06-26 | 2019-08-28 | 63 | -26 % |
| trough | 2019-12-17 | 2020-01-07 | 21 | +23 % |
| peak | 2020-02-14 | 2020-03-08 | 23 | -22 % |
| trough | 2020-03-12 | 2020-04-29 | 48 | +83 % |
| peak | 2021-04-13 | 2021-04-25 | 12 | -23 % |
| trough | 2021-07-20 | 2021-07-30 | 10 | +42 % |
| peak | 2021-11-08 | 2021-11-26 | 18 | -20 % |

(The 2018 counter-trend swings are in `descriptive.json`; lags 1-78 days.) At major tops the detector gave up
20-44 % before turning bearish, and at major bottoms 22-155 % before turning bullish. A slow average cannot do
better. That lag is the price of the low whipsaw cost and it bounds what any regime-gated rule can earn.
The first entry (2017) is an artefact of the 100-day warm-up.

## 4. What is statistically supported

- T38 (BTC <= SMA100 -> lower 7-day returns for all coins): t = -3.62, adjusted p = 0.006, 6/6 years, 4/4 coins.
- T26 (breadth -> higher 7-day returns): t = +3.46, adjusted p = 0.007, 6/6 years, 4/4 coins.
- T12 (volatility ratio -> returns): not significant.

So the trend/breadth regime is the best-supported conditioning variable in D, and it is exactly what round 2
found and what v12 uses. The volatility dimension predicts volatility, not direction.

## 5. Limits

- Two to three cycles. A t-statistic of 3.6 on overlapping 7-day returns from 1,960 days is still two bear markets.
- Correlation between coins rises to 0.83 in the bear year 2022: regime effects are market-wide, so "four coins"
  do not multiply the evidence.
- The transition matrix and the per-state means were looked at once, descriptively. No rule in this program
  conditions on R-vol or R4.
- Hysteresis, confirmation delays and multi-state detectors were examined in round 2 (R06-R13) and did not help;
  they were not re-run.

## 6. Use in this program

Regime enters the hypotheses only through variables that passed the registered tests: the BTC SMA100 state (as an
optional gate in the turn-of-month family) and breadth (the overlay family). No hindsight label is used anywhere.
