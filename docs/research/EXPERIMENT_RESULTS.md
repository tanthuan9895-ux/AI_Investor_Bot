# Experiment Results (Phases 6 and 8)

Date 2026-12-22. Code: `research/run_dev.py` (development), `research/robust.py` (robustness),
`research/validate.py` (the single validation look), `research/bench_v12.py` (benchmark diagnostic).
Machine-readable results: `research/results/*.json`; trade lists `research/results/trades/`; registry
`research/registry/trials.jsonl` (view: `REGISTRY.md`). Snapshot manifest `82729b3d…65cd`.

All figures are net of CONSERVATIVE costs (20.5 bps per side spot, 15.5 bps perp, plus impact) unless stated.
Equity is one account of 1.0 (10,000 USDT paper), daily returns, Sharpe annualised with sqrt(365).
"Expectancy" is the mean trade PnL in percent of account equity at entry.

Tiers: **D** = development, in-sample, heavily mined. **V** = 2023-01-01..2026-06-30, contaminated validation.
**H** = 2026-07-01..2026-12-21, spent holdout, shown on its own line. Neither V nor H is clean out-of-sample data.

Budget used: 40 / 40 feature tests, 34 / 60 configurations, 4 / 6 families, 3 / 3 validation looks. N = 308.

## A. Benchmarks

| Benchmark | Tier | Net % | CAGR % | Sharpe | Max DD % | Trades | PF | Long book (% eq) | Short book (% eq) |
|---|---|---|---|---|---|---|---|---|---|
| Cash | all | 0 | 0 | 0 | 0 | - | - | - | - |
| Equal-weight buy and hold (no costs) | D | 2,969.7 | - | 1.17 | -84.7 | - | - | - | - |
| | V | 256.4 | - | 0.94 | -61.6 | - | - | - | - |
| | H | -16.8 | - | -0.49 | -50.3 | - | - | - | - |
| **v12** (F1b-01 + RS-1, frozen) | D | 1,832.4 | 73.4 | 1.90 | -29.2 | 209 | 6.25 | +303.1 | +19.8 |
| | V | 293.9 | 48.0 | 1.50 | -17.9 | 181 | - | +134.2 | +17.5 |
| | H | 18.9 | 43.7 (annualised) | 1.39 | -11.0 | 16 | - | +22.2 | -2.9 |
| F1b-01 alone (long book) | D / V / H | 1,502.3 / 225.8 / 22.9 | 67.5 / 40.2 / 54.0 | 1.78 / 1.33 / 1.64 | -34.2 / -23.1 / -11.0 | 179 / 154 / 13 | | | |

v12 on D: t = 4.40, expectancy 2.47 % of equity per trade, positive in 4 of 6 years (2018 -6.3 %, 2022 -11.0 %).
RS-1 short book: D 36 trades, PF 2.44, trade t 1.75; V 34 trades, PF 2.27, trade t 1.83; **H 3 trades, all stopped,
-2.9 % of equity**. These are v12's own known numbers recomputed in the new engine (shorts on 1h perp klines,
impact costs included); they agree with the round-2 registry.

### v12 execution sensitivity (diagnostic, registry entry BENCH-V12-EXEC; not a candidate trial)

| Variant | D Sharpe / CAGR % / Max DD % | V | H |
|---|---|---|---|
| Research spec (fill at the daily open, daily trim to 25 %) | 1.90 / 73.4 / -29.2 | 1.50 / 48.0 / -17.9 | 1.39 / 43.7 / -11.0 |
| Fill 1 hour later | 1.89 / 73.4 / -29.5 | 1.47 / 47.0 / -18.7 | 1.30 / 39.9 / -11.7 |
| Fill 24 hours later | 1.90 / 73.1 / -32.1 | 1.40 / 44.3 / -27.6 | 1.61 / 49.2 / -8.8 |
| No trim (as the live bot is implemented) | 1.76 / 79.8 / -31.4 | 1.43 / 49.0 / -18.3 | 1.36 / 43.6 / -11.6 |
| No trim and fill 1 hour later (closest to the live bot) | 1.77 / 80.3 / -31.8 | 1.40 / 48.2 / -19.1 | 1.26 / 39.6 / -12.4 |
| Stress costs | 1.87 / 71.7 / -29.8 | 1.43 / 45.1 / -18.4 | 1.34 / 41.4 / -11.2 |
| Normal costs | 1.92 / 74.6 / -28.8 | 1.54 / 49.6 / -17.7 | 1.42 / 44.7 / -11.0 |

The live implementation's two known deviations (no trim, about one hour of latency) cost roughly 0.1 Sharpe in
every tier. They do not change the picture, and they are not a look-ahead issue.

## B. Development results, all 34 configurations (tier D)

Family-best configurations in bold. CSMN is evaluated from 2020-02-10; the others from 2017-08-17.
Add-on columns: (v12 + candidate in one account) minus (v12 alone); P(no gain) from the paired stationary bootstrap
of the Sharpe difference.

| ID | Parameters | Net % | CAGR % | Sharpe | t | Max DD % | Trades | PF | Expectancy (% eq / trade) | Years + | Stress net % | +1 h net % | +24 h net % | Add-on dSharpe | P(no gain) | Add-on dCAGR (pts) | Add-on dMaxDD (pts) | Corr with v12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TOM-01 | a=2, b=3, bull_only=False | 115.2 | 15.3 | 1.29 | 3.00 | -12.8 | 213 | 2.65 | 0.375 | 5/6 | 103.6 | 103.2 | 103.4 | +0.021 | 0.445 | +6.5 | -0.3 | 0.30 |
| TOM-02 | a=1, b=3, bull_only=False | 86.7 | 12.3 | 1.14 | 2.64 | -11.6 | 213 | 2.34 | 0.308 | 4/6 | 76.6 | 69.0 | 77.0 | +0.039 | 0.391 | +7.1 | +0.4 | 0.29 |
| TOM-03 | a=2, b=2, bull_only=False | 94.3 | 13.1 | 1.28 | 2.98 | -12.6 | 213 | 2.65 | 0.323 | 5/6 | 83.8 | 97.0 | 85.7 | +0.087 | 0.204 | +11.9 | +1.7 | 0.24 |
| TOM-04 | a=3, b=3, bull_only=False | 154.3 | 18.9 | 1.46 | 3.39 | -11.6 | 213 | 3.02 | 0.456 | 6/6 | 140.7 | 132.4 | 135.6 | +0.068 | 0.317 | +10.2 | +0.5 | 0.30 |
| TOM-05 | a=2, b=5, bull_only=False | 194.5 | 22.2 | 1.47 | 3.42 | -12.6 | 213 | 2.94 | 0.536 | 6/6 | 178.6 | 191.6 | 207.2 | +0.046 | 0.382 | +12.4 | -3.5 | 0.34 |
| TOM-06 | a=2, b=3, bull_only=True | 88.4 | 12.5 | 1.31 | 3.03 | -11.1 | 112 | 3.99 | 0.587 | 6/6 | 83.0 | 76.6 | 57.6 | +0.047 | 0.339 | +7.4 | -0.9 | 0.37 |
| TOM-07 | a=1, b=3, bull_only=True | 77.8 | 11.3 | 1.24 | 2.87 | -10.8 | 112 | 3.56 | 0.535 | 5/6 | 72.6 | 64.4 | 53.6 | +0.028 | 0.402 | +5.2 | +0.4 | 0.35 |
| TOM-08 | a=2, b=2, bull_only=True | 68.7 | 10.2 | 1.28 | 2.98 | -4.5 | 109 | 4.98 | 0.492 | 5/6 | 64.0 | 67.8 | 71.4 | +0.101 | 0.058 | +12.4 | -2.1 | 0.29 |
| TOM-09 | a=3, b=3, bull_only=True | 107.0 | 14.5 | 1.45 | 3.37 | -11.6 | 119 | 4.19 | 0.638 | 5/6 | 100.9 | 98.1 | 66.8 | +0.076 | 0.253 | +9.3 | -2.6 | 0.37 |
| **TOM-10** | a=2, b=5, bull_only=True | 131.6 | 16.9 | 1.48 | 3.43 | -13.4 | 127 | 3.76 | 0.696 | 6/6 | 124.0 | 111.6 | 148.7 | +0.056 | 0.327 | +11.3 | -3.8 | 0.42 |
| CSMN-01 | signal=rel7, k=1, reb=7 | 77.7 | 22.0 | 0.93 | 1.58 | -31.3 | 205 | 1.29 | 0.313 | 3/3 | 64.6 | 74.7 | 75.7 | -0.109 | 0.720 | +8.3 | -1.9 | 0.28 |
| **CSMN-02** | signal=rel7, k=2, reb=7 | 114.5 | 30.2 | 1.68 | 2.85 | -19.9 | 252 | 1.50 | 0.339 | 3/3 | 103.0 | 119.6 | 121.5 | +0.113 | 0.163 | +16.3 | +0.0 | 0.34 |
| CSMN-03 | signal=rel14, k=1, reb=7 | 51.0 | 15.3 | 0.74 | 1.25 | -27.2 | 150 | 1.24 | 0.308 | 3/3 | 42.5 | 43.7 | 32.1 | -0.366 | 0.978 | -8.1 | -8.2 | 0.33 |
| CSMN-04 | signal=rel14, k=2, reb=7 | 100.4 | 27.2 | 1.56 | 2.65 | -15.2 | 164 | 1.51 | 0.457 | 3/3 | 93.1 | 86.6 | 79.8 | +0.007 | 0.458 | +10.3 | +0.0 | 0.39 |
| CSMN-05 | signal=rel7, k=1, reb=3 | 45.2 | 13.8 | 0.71 | 1.20 | -23.4 | 319 | 1.14 | 0.127 | 3/3 | 28.6 | 45.5 | 59.2 | -0.154 | 0.807 | +1.2 | -0.4 | 0.21 |
| CSMN-06 | signal=rel7, k=2, reb=3 | 10.1 | 3.4 | 0.29 | 0.50 | -15.1 | 413 | 1.05 | 0.032 | 3/3 | 0.7 | 14.7 | 15.0 | -0.188 | 0.915 | -6.1 | +0.0 | 0.25 |
| CSMN-07 | signal=resid5, k=1, reb=5 | 88.5 | 24.5 | 1.21 | 2.05 | -25.1 | 143 | 1.45 | 0.500 | 1/3 | 78.1 | 89.4 | 93.9 | +0.084 | 0.272 | +21.4 | +0.0 | 0.37 |
| CSMN-08 | signal=resid5, k=1, reb=7 | 157.6 | 38.7 | 1.65 | 2.81 | -14.0 | 100 | 1.94 | 1.117 | 2/3 | 147.4 | 148.0 | 88.7 | +0.108 | 0.181 | +23.9 | +0.0 | 0.39 |
| SHK-01 | z=2.0, hold=3, stop=False | 64.1 | 9.7 | 1.27 | 2.95 | -8.7 | 169 | 2.13 | 0.303 | 5/6 | 56.9 | 59.7 | 39.9 | +0.073 | 0.195 | +12.8 | -4.3 | 0.42 |
| SHK-02 | z=2.0, hold=3, stop=True | 58.7 | 9.0 | 1.24 | 2.87 | -7.3 | 171 | 1.97 | 0.279 | 5/6 | 51.7 | 53.2 | 48.6 | +0.071 | 0.186 | +11.9 | -3.3 | 0.40 |
| SHK-03 | z=2.0, hold=5, stop=False | 59.0 | 9.0 | 0.78 | 1.80 | -27.2 | 159 | 1.68 | 0.336 | 4/6 | 52.3 | 57.9 | 51.3 | +0.103 | 0.159 | +17.9 | -6.5 | 0.37 |
| **SHK-04** | z=2.0, hold=5, stop=True | 86.4 | 12.3 | 1.34 | 3.10 | -11.6 | 165 | 2.01 | 0.394 | 4/6 | 78.4 | 76.8 | 56.8 | +0.112 | 0.118 | +17.9 | -6.2 | 0.44 |
| SHK-05 | z=2.5, hold=3, stop=False | 27.8 | 4.7 | 0.81 | 1.89 | -8.0 | 95 | 1.94 | 0.267 | 4/6 | 24.5 | 21.7 | 20.0 | +0.016 | 0.385 | +6.1 | -3.5 | 0.35 |
| SHK-06 | z=2.5, hold=3, stop=True | 25.1 | 4.2 | 0.75 | 1.75 | -8.1 | 95 | 1.81 | 0.243 | 4/6 | 21.8 | 18.4 | 26.6 | +0.013 | 0.401 | +5.8 | -2.5 | 0.34 |
| SHK-07 | z=2.5, hold=5, stop=False | 20.2 | 3.5 | 0.38 | 0.89 | -27.1 | 91 | 1.48 | 0.264 | 4/6 | 17.2 | 20.0 | 15.7 | +0.036 | 0.316 | +9.0 | -4.2 | 0.29 |
| SHK-08 | z=2.5, hold=5, stop=True | 43.6 | 7.0 | 1.01 | 2.35 | -8.9 | 94 | 2.14 | 0.400 | 4/6 | 39.9 | 39.3 | 23.4 | +0.040 | 0.280 | +8.9 | -4.0 | 0.38 |
| **BRD-01** | thr=0.75, entry=sma | 1849.8 | 73.7 | 1.83 | 4.25 | -28.7 | 184 | 8.49 | 2.964 | 5/6 | 1752.7 | 2006.0 | 1736.3 | -0.032 | 0.654 | +48.1 | -16.8 | 0.90 |
| BRD-02 | thr=0.75, entry=er0.2 | 1237.2 | 62.0 | 1.72 | 3.98 | -24.8 | 98 | 11.07 | 4.311 | 5/6 | 1200.5 | 1283.9 | 1116.1 | -0.089 | 0.801 | +39.7 | -12.7 | 0.86 |
| BRD-03 | thr=0.75, entry=er0.3 | 806.1 | 50.6 | 1.55 | 3.60 | -23.2 | 71 | 10.66 | 4.849 | 5/6 | 787.6 | 839.2 | 814.6 | -0.079 | 0.809 | +34.5 | -12.5 | 0.83 |
| BRD-04 | thr=0.75, entry=brk20 | 1324.6 | 63.9 | 1.79 | 4.14 | -23.4 | 83 | 12.98 | 5.593 | 5/6 | 1290.3 | 1404.0 | 1423.0 | -0.004 | 0.532 | +45.2 | -11.5 | 0.87 |
| BRD-05 | thr=1.0, entry=sma | 809.1 | 50.7 | 1.64 | 3.80 | -22.9 | 184 | 5.63 | 1.542 | 5/6 | 767.0 | 910.0 | 909.3 | +0.071 | 0.247 | +45.2 | -8.9 | 0.83 |
| BRD-06 | thr=1.0, entry=er0.2 | 575.6 | 42.6 | 1.53 | 3.56 | -17.9 | 111 | 7.47 | 2.098 | 5/6 | 557.4 | 605.5 | 608.2 | -0.026 | 0.615 | +35.6 | -6.7 | 0.80 |
| BRD-07 | thr=1.0, entry=er0.3 | 423.1 | 36.0 | 1.38 | 3.20 | -19.6 | 82 | 7.16 | 2.488 | 5/6 | 412.1 | 441.5 | 436.4 | -0.080 | 0.783 | +28.7 | -8.5 | 0.78 |
| BRD-08 | thr=1.0, entry=brk20 | 539.4 | 41.2 | 1.49 | 3.44 | -18.6 | 85 | 7.14 | 2.774 | 5/6 | 524.4 | 564.2 | 626.3 | +0.002 | 0.486 | +40.3 | -6.5 | 0.80 |

Reading:
- Every configuration is net positive, also at stress costs. D rose strongly; long rules are expected to be
  positive there (equal-weight buy and hold: Sharpe 1.17).
- No configuration improves v12's Sharpe at the 5 % level. The smallest P(no gain) is 0.058 (TOM-08), before any
  adjustment for 34 comparisons.
- The BRD family has the highest stand-alone numbers and adds nothing to v12 (correlation 0.78-0.90).

## C. Candidate sheets

### C1. TOM-10: turn-of-month long, bull regime only. **Status: FAIL**

| Item | Value |
|---|---|
| Hypothesis | month-turn flows lift prices in the last 2 / first days of a month (feature T37, t = 2.87) |
| Rule | long spot all four coins while the coming day is one of the last 2 or first 5 days of a month **and** BTC close > SMA100; flat otherwise; size min(25 %, 10 % / sigma30) |
| Family / grid | TOM, 10 configurations; family-best by D Sharpe |
| D (in-sample) | net +131.6 %, CAGR 16.9 %, Sharpe 1.48 [0.63, 2.29], t 3.43, max DD -13.4 %, 127 trades, PF 3.76, win rate 64.6 %, expectancy +0.696 % of equity per trade, in the market 11 % of days, 6/6 years positive (73.4 % of it in 2021) |
| Costs on D | net: zero 147.8 %, normal 137.2 %, cons 131.6 %, stress 124.0 %; cost drag 1.3 % of equity a year |
| Delay on D | +1 h: 111.6 %; +24 h: 148.7 % |
| Random-entry baseline | 100th percentile of unconditional random windows; **89.7th** percentile of random windows inside the bull regime |
| Overfitting | PBO 0.85 (rule 4 failed); DSR 0.77 (program variance) / 0.09 (round-2 threshold) |
| Add-on to v12 on D | Sharpe 1.96 against 1.90: +0.056 [-0.18, +0.28], P(no gain) 0.33 (Holm 0.65); CAGR +11.3 points; max DD -33.0 % against -29.2 % |
| **V (contaminated)** | net **-18.5 %**, CAGR -5.7 %, Sharpe -0.42 [-1.55, +0.71], max DD -35.2 %, 124 trades, PF 0.75, expectancy -0.140 %, all four coins negative; stress -22.4 % |
| **H (spent)** | net +0.7 %, Sharpe 0.18, max DD -6.2 %, 12 trades, PF 1.23, expectancy +0.069 % |
| Add-on on V / H | Sharpe difference -0.23 (P(no gain) 0.93) / -0.28 (0.74); the sleeve cost the combined account 13.9 % of equity on V |
| Development rules | 1a pass, **1b fail**, 2 pass, 3 pass, **4 fail**, 5 pass, 6 pass, 7 pass |
| Validation rules | net > 0 on V: **fail**; on H: pass; Sharpe V+H (-0.34) >= half of D: **fail** |

Verdict: the edge changed sign on V. The turn-of-month pattern in D was a product of the 2019-2021 bull market and
of testing 40 features. FAIL.

### C2. CSMN-02: cross-sectional market-neutral momentum. **Status: FAIL**

| Item | Value |
|---|---|
| Hypothesis | relative strength over a week persists (features T23, T25) |
| Rule | every Sunday close: rank coins with a listed perp by 7-day return; long spot the top 2 (10 % of equity each), short perp the bottom 2 (10 % each); re-size weekly |
| Family / grid | CSMN, 8 configurations; evaluated from 2020-02-10 |
| D (in-sample, 2.9 years) | net +114.5 %, CAGR 30.2 %, Sharpe 1.68 [0.51, 2.76], t 2.85, max DD -19.9 %, 252 position episodes, PF 1.50, win rate 44.8 %, expectancy +0.339 %, always in the market; 2020 +11.8 %, 2021 +81.2 %, 2022 +5.9 % |
| Long / short on D | long leg +98.5 % of equity, **short leg -18.2 %**, funding received +5.6 % |
| Costs on D | net: zero 139.5 %, normal 124.3 %, cons 114.5 %, stress 103.0 %; cost drag 3.8 % of equity a year |
| Delay on D | +1 h: 119.6 %; +24 h: 121.5 % |
| Random-entry baseline | 100th percentile (random coins in the slots: mean Sharpe -0.07, 95th percentile 1.04) |
| Overfitting | PBO 0.85 (out-of-sample Sharpe of the pick 0.66); DSR 0.83 / 0.25; one trade = 30 % of profit, one month = 43 % (rule 7 failed) |
| Add-on to v12 on D | Sharpe 2.01 against 1.90: +0.113 [-0.13, +0.37], P(no gain) 0.16 (Holm 0.49); CAGR +16.3 points; max DD unchanged |
| **V (contaminated)** | net +3.1 %, CAGR 0.9 %, Sharpe 0.15 [-1.00, +1.25], max DD -10.8 %, 362 episodes, PF 1.05, expectancy +0.022 %; long leg +37.7 %, **short leg -33.6 %**; normal costs +9.0 %, **stress -3.5 %** |
| **H (spent)** | net **-0.1 %**, Sharpe -0.01, max DD -2.9 %, 40 episodes, PF 1.01; long leg -2.2 %, short leg +2.2 % |
| Add-on on V / H | Sharpe difference -0.35 (P(no gain) 0.97) / -0.44 (0.86) |
| Development rules | **1a fail**, **1b fail**, 2 pass by trade count (three calendar years only), 3 pass, **4 fail**, 5 pass, 6 pass, **7 fail** |
| Validation rules | net > 0 on V: pass (barely); on H: **fail**; Sharpe V+H (0.14) >= half of D: **fail**; short book positive on V+H: **fail** (-31.4 %) |

Verdict: the development profit was a long-alt position in the 2021 bull market. After 2022 the spread earned
nothing after costs and the short leg lost in every long window. FAIL.

### C3. SHK-04: up-shock continuation. **Status: INCONCLUSIVE (not recommended as an add-on)**

| Item | Value |
|---|---|
| Hypothesis | a +2 sigma day is followed by above-average returns for a few days (feature T10, t = 2.26) |
| Rule | daily return > 2.0 x sigma30 (previous day): buy spot at the next open, size min(25 %, 10 % / sigma30); stop at the shock day's low (at least 0.5 % below entry, intrabar on 1h bars); sell at the open after 5 daily bars; one position per coin; a new shock is needed after an exit |
| Family / grid | SHK, 8 configurations; family-best by D Sharpe |
| D (in-sample) | net +86.4 %, CAGR 12.3 %, Sharpe 1.34 [0.41, 2.21], t 3.10, max DD -11.6 %, 165 trades (130 time exits, 35 stops), PF 2.01, win rate 54.5 %, expectancy +0.394 % of equity per trade (trade-level t 3.25), in the market 24 % of days; years +16.1 / -9.1 / +32.6 / +5.5 / +29.4 / -2.4 %; all four coins positive |
| Costs on D | net: zero 103.4 %, normal 92.0 %, cons 86.4 %, stress 78.4 %; cost drag 1.6 % of equity a year |
| Delay on D | +1 h: 76.9 % (Sharpe 1.24); +24 h: 56.8 % (Sharpe 0.98) |
| Random-entry baseline | 99.7th percentile (random mean Sharpe 0.27, 95th percentile 0.80); as add-on 100th percentile of 150 random twins |
| Overfitting | PBO 0.65 (out-of-sample Sharpe of the pick 0.92; rule 4 failed); DSR 0.66 / 0.05; largest trade 10 % of profit, largest month 24 % |
| Add-on to v12 on D | Sharpe 2.01 against 1.90: +0.112 [-0.08, +0.30], P(no gain) 0.12 (Holm 0.47); CAGR +17.9 points; **max DD -35.4 % against -29.2 %** |
| **V (contaminated)** | net **+39.1 %**, CAGR 9.9 %, Sharpe 0.84 [-0.27, +1.87], t 1.58, max DD -19.0 %, 157 trades, PF 1.55, win rate 48.4 %, expectancy +0.233 %; years +15.8 / +35.1 / +0.2 / -11.3 % (2026 H1); all four coins positive; normal +45.2 %, stress +31.2 % |
| **H (spent)** | net **+7.4 %** in 174 days, Sharpe 1.17 [-2.3, +3.7], max DD -5.7 %, 18 trades, PF 2.15, expectancy +0.432 %; stress +6.5 % |
| V+H combined | net +49.3 %, CAGR 10.6 %, Sharpe 0.89 [-0.21, +1.88], P(Sharpe <= 0) 0.057, 175 trades, PF 1.60 |
| Add-on on V | combined Sharpe 1.46 against 1.50: **-0.043** (P(no gain) 0.63); CAGR 52.0 % against 48.0 %; **max DD -27.0 % against -17.9 %** |
| Add-on on H | combined Sharpe 0.94 against 1.39: **-0.447** (P(no gain) 0.90); net +10.9 % against +18.9 % |
| Development rules | 1a pass (t 3.10), **1b fail**, 2 pass, 3 pass, **4 fail**, 5 pass, 6 pass, 7 pass |
| Validation rules | net > 0 on V: pass; on H: pass; Sharpe V+H (0.89) >= half of D (0.67): pass; no short book |

Why the add-on is worse than the parts suggest (diagnostic on the frozen run, `research/results` and the run
log): the sleeve and v12 want cash at the same time. In the joint account 126 v12 or sleeve orders over the whole
history were reduced or skipped for lack of cash (0 when v12 runs alone). On H the sleeve earned +0.9 % of equity
inside the joint account while v12's long book earned 14.0 % instead of 22.2 %: v12 positions that were opened small
because cash was tied up in the sleeve stay small for the whole trend. On V the sleeve added +15.5 % and v12 lost
2.4 % of its long contribution, with a higher volatility (32.4 % against 28.9 %) and a deeper drawdown.

Verdict: the only candidate whose stand-alone edge kept its sign on V and on H, with behaviour that matches its
hypothesis. It is still statistically weak (validation t 1.58 on V; deflated Sharpe 0.05-0.66; noisy parameter
choice), and **as an add-on to v12 under shared capital it did not improve the account in D at a significant level
and made it worse on V and H**. Status INCONCLUSIVE. It does not earn an implementation proposal.

### C4. BRD-01: breadth overlay. **Status: INCONCLUSIVE, redundant with v12 (not validated)**

| Item | Value |
|---|---|
| Rule | long spot when at least 75 % of listed coins are above their SMA50 and the coin's close > SMA50; exit otherwise |
| D (in-sample) | net +1,849.8 %, CAGR 73.7 %, Sharpe 1.83 [0.96, 2.70], t 4.25, max DD -28.7 %, 184 trades, PF 8.49, win rate 34.2 %, expectancy +2.96 %; correlation with v12 0.90 |
| Add-on to v12 on D | Sharpe 1.87 against 1.90: **-0.032**, P(no gain) 0.65; CAGR +48.1 points; **max DD -46.0 % against -29.2 %** |
| Overfitting | PBO 0.90; one trade = 40 % of trade profit (rule 7 failed); DSR 0.95 / 0.31 |
| Validation | not eligible (add-on Sharpe difference negative); no look was spent |

Verdict: it is v12's long book again. Adding it is a decision to run more exposure, which the owner can take
without a new strategy (v12's volatility target) and which costs drawdown one for one.

## D. Validation look, summary

One run (`research/validate.py TOM-10 CSMN-02 SHK-04`), three looks, the whole budget. No specification was changed
before or after it.

| Candidate | D Sharpe | V net % / Sharpe / Max DD % / trades / PF | H net % / Sharpe / Max DD % / trades / PF | Add-on dSharpe V / H | Validation |
|---|---|---|---|---|---|
| TOM-10 | 1.48 | -18.5 / -0.42 / -35.2 / 124 / 0.75 | +0.7 / 0.18 / -6.2 / 12 / 1.23 | -0.23 / -0.28 | **fail** |
| CSMN-02 | 1.68 | +3.1 / 0.15 / -10.8 / 362 / 1.05 | -0.1 / -0.01 / -2.9 / 40 / 1.01 | -0.35 / -0.44 | **fail** |
| SHK-04 | 1.34 | +39.1 / 0.84 / -19.0 / 157 / 1.55 | +7.4 / 1.17 / -5.7 / 18 / 2.15 | -0.04 / -0.45 | pass (stand-alone) |
| v12 (reference) | 1.90 | +293.9 / 1.50 / -17.9 / 181 | +18.9 / 1.39 / -11.0 / 16 | - | - |

## E. Failed and abandoned experiments (all kept in the registry)

- 25 feature tests that did not survive the false-discovery control (`FEATURE_DISCOVERY_REPORT.md`).
- 30 configurations that were not family-best (table B).
- TOM-10 and CSMN-02: failed validation.
- BRD family: redundant with v12.
- Not run by decision: 26 configurations and 2 families of the budget.
- Engine/test incidents: two bugs in the test file itself (attribute access, an empty-frame dtype) and one in the
  loader (empty perp panel before 2019-09) were fixed before any research run; no result was affected.
