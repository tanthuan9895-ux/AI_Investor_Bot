# Experiment registry (generated from trials.jsonl; do not edit)

Hash chain verified: 160 entries. Last hash `8931ca6604dafe9e7528cb7fe8db62812af4a988f37f32c33fb9d528ca476dac`.

Counters: N0 = 274; feature tests 40 / 40; configurations 34 / 60 in 4 / 6 families (BRD, CSMN, SHK, TOM); validation looks 3 / 3; cumulative N = 308.

Prior trials (N0): `docs/research/prior_research/round1/registry.md` (151), `round2/registry.md` (113), in-app PULLBACK v1-v10 (10).

## Freeze and notes

- seq 1 2026-12-22T10:07:55+00:00 **ENGINE-CHECK-1**: Engine check (not a trial): frozen F1b-01 and RS-1 reproduced on tier D at CONSERVATIVE costs without impact: F1b-01 CAGR 67.53 %, Sharpe 1.778, maxDD -34.20 % (round-2 registry 67.5 / 1.78 / -34.2); F1b-01+RS-1 CAGR 73.47 %, Sharpe 1.900, maxDD -29.17 % (registry 73.5 / 1.9 / -29.2). tests/test_engine.py: all pass (cost, funding, stops, liquidation, shared cash, truncation invariance, reconciliation).
- seq 2 2026-12-22T10:07:55+00:00 **FREEZE-1** rules frozen, spec hash `5a0ee88b9c2f4fdc`, data manifest `82729b3d507fe0ad…` (text: `research/freeze.py`, `VALIDATION_METHODOLOGY.md`)
- seq 151 2026-12-22T10:30:23+00:00 **ROBUST-1**: Phase 7 robustness run on tier D complete (results/robust_results.json). {"TOM": {"config": "TOM-10", "rules": {"1a_standalone_t_ge_3": true, "1b_addon_paired_holm_p_lt_0.05": false, "2_sample": true, "3_random_p95": true, "4_plateau_and_pbo": false, "5_years_and_coins": true, "6_stress_and_delay": true, "7_concentration": true}, "eligible": true}, "CSMN": {"config": "CSMN-02", "rules": {"1a_standalone_t_ge_3": false, "1b_addon_paired_holm_p_lt_0.05": false, "2_sample": true, "3_random_p95": true, "4_plateau_and_pbo": false, "5_years_and_coins": true, "6_stress_and_delay": true, "7_concentration": false}, "eligible": true}, "SHK": {"config": "SHK-04", "rules": {"1a_standalone_t_ge_3": true, 
- seq 160 2026-12-22T10:37:03+00:00 **FINAL-1**: Final statuses (Phase 9): TOM-10 FAIL (V net -18.5 %); CSMN-02 FAIL (V +3.1 %, H -0.1 %, short leg negative, stress negative on V); SHK-04 INCONCLUSIVE (stand-alone V +39.1 % Sharpe 0.84, H +7.4 % Sharpe 1.17; add-on Sharpe difference vs v12: D +0.112 Holm p 0.47, V -0.043, H -0.447; PBO 0.65); BRD-01 INCONCLUSIVE, redundant with v12, not validated. No candidate recommended alongside v12; no implementation proposal. Validation budget (3 looks) spent. Post-look diagnostic on the frozen SHK-04 run: cash crowding of v12 in the joint account (126 orders reduced or skipped). No configuration was added or changed after the look.

## Feature tests (tier D)

| seq | id | registered | hypothesis | t | p | BH p | survives |
|---|---|---|---|---|---|---|---|
| 3 | T01 | 2026-12-22T10:09:31+00:00 | momentum: 30-day log return | 2.125 | 0.0336 | 0.0896 | True |
| 4 | T02 | 2026-12-22T10:09:31+00:00 | momentum: 90-day log return | 1.519 | 0.1289 | 0.2137 | False |
| 5 | T03 | 2026-12-22T10:09:31+00:00 | trend: close / SMA50 - 1 | 1.917 | 0.0552 | 0.1298 | False |
| 6 | T04 | 2026-12-22T10:09:31+00:00 | momentum 4h: 42-bar (7 d) log return | 0.618 | 0.5365 | 0.6421 | False |
| 7 | T05 | 2026-12-22T10:09:31+00:00 | momentum 4h: 6-bar (1 d) log return | -2.558 | 0.0105 | 0.0527 | True |
| 8 | T06 | 2026-12-22T10:09:31+00:00 | reversal: 1-day log return | -2.146 | 0.0319 | 0.0896 | True |
| 9 | T07 | 2026-12-22T10:09:31+00:00 | reversal 4h: 1-bar log return | -3.979 | 0.0001 | 0.0028 | True |
| 10 | T08 | 2026-12-22T10:09:31+00:00 | reversal: 3-day log return | 0.561 | 0.5748 | 0.657 | False |
| 11 | T09 | 2026-12-22T10:09:31+00:00 | down-shock: 1-day return < -2 sigma30 (event), bounce | -0.192 | 0.8477 | 0.8924 | False |
| 12 | T10 | 2026-12-22T10:09:31+00:00 | up-shock: 1-day return > +2 sigma30 (event), continuation | 2.263 | 0.0236 | 0.0739 | True |
| 13 | T11 | 2026-12-22T10:09:31+00:00 | down-shock 4h: bar return < -2.5 sigma(180 bars) (event), bounce | 1.735 | 0.0827 | 0.1741 | False |
| 14 | T12 | 2026-12-22T10:09:31+00:00 | volatility ratio sigma7 / sigma90 | 1.05 | 0.2937 | 0.379 | False |
| 15 | T13 | 2026-12-22T10:09:31+00:00 | range compression (7-d range < 0.6 x its 180-d median) x sign(close - SMA50) | 1.502 | 0.1331 | 0.2137 | False |
| 16 | T14 | 2026-12-22T10:09:31+00:00 | breakout: close > highest high of prior 20 days (event) | 2.929 | 0.0034 | 0.0227 | True |
| 17 | T15 | 2026-12-22T10:09:31+00:00 | breakdown: close < lowest low of prior 20 days (event) | -1.187 | 0.2352 | 0.3244 | False |
| 18 | T16 | 2026-12-22T10:09:31+00:00 | breakout 4h: close > highest high of prior 30 bars (event) | 2.342 | 0.0192 | 0.0697 | True |
| 19 | T17 | 2026-12-22T10:09:31+00:00 | failed breakout: 20-d breakout in the last 3 days and close back below the pre-breakout high (event) | 0.136 | 0.892 | 0.9149 | False |
| 20 | T18 | 2026-12-22T10:09:31+00:00 | pullback in uptrend: close > SMA100 and 3-d return < -1 sigma (event) | 1.41 | 0.1586 | 0.244 | False |
| 21 | T19 | 2026-12-22T10:09:31+00:00 | cross-timeframe pullback: last daily close > SMA50(1d) and RSI14(4h) < 30 (event) | 1.831 | 0.0671 | 0.1491 | False |
| 22 | T20 | 2026-12-22T10:09:31+00:00 | bear rally: close < SMA100 and 3-d return > +1 sigma (event) | 0.015 | 0.9879 | 0.9879 | False |
| 23 | T21 | 2026-12-22T10:09:31+00:00 | lead-lag 4h: BTC 1-bar return minus own 1-bar return (alts catch up) | 2.36 | 0.0183 | 0.0697 | True |
| 24 | T22 | 2026-12-22T10:09:31+00:00 | cross-sectional momentum: 30-d return minus cross-coin mean -> relative return | 1.686 | 0.0919 | 0.1837 | False |
| 25 | T23 | 2026-12-22T10:09:31+00:00 | cross-sectional reversal: 7-d return minus cross-coin mean -> relative return | 2.43 | 0.0151 | 0.0671 | True |
| 26 | T24 | 2026-12-22T10:09:31+00:00 | ETH/BTC ratio vs its SMA50 -> ETH minus BTC forward return | 1.292 | 0.1964 | 0.2909 | False |
| 27 | T25 | 2026-12-22T10:09:31+00:00 | residual reversal: alt 5-d return minus beta90 x BTC 5-d return -> alt minus BTC forward return | 2.257 | 0.024 | 0.0739 | True |
| 28 | T26 | 2026-12-22T10:09:31+00:00 | breadth: fraction of listed coins above SMA50 (market level) | 3.458 | 0.0005 | 0.0072 | True |
| 29 | T27 | 2026-12-22T10:09:31+00:00 | cross-timeframe agreement: sign(6-bar return) where it agrees with the daily SMA50 trend, else 0 | 1.92 | 0.0549 | 0.1298 | False |
| 30 | T28 | 2026-12-22T10:09:31+00:00 | volume-confirmed move: sign(1-d return) x clip(volume / 20-d mean - 1, -1, 3) | -1.5 | 0.1335 | 0.2137 | False |
| 31 | T29 | 2026-12-22T10:09:31+00:00 | capitulation volume: down day with volume > 2 x 20-d mean (event) | 1.578 | 0.1147 | 0.2137 | False |
| 32 | T30 | 2026-12-22T10:09:31+00:00 | perp taker-buy imbalance: 6-bar mean of taker-buy share - 0.5 (perp era) | 1.232 | 0.2181 | 0.3116 | False |
| 33 | T31 | 2026-12-22T10:09:31+00:00 | funding level: mean of the last 9 published funding rates | 0.604 | 0.5458 | 0.6421 | False |
| 34 | T32 | 2026-12-22T10:09:31+00:00 | funding z-score: 9-event mean vs its own trailing 90-day mean and std | 0.934 | 0.3501 | 0.4377 | False |
| 35 | T33 | 2026-12-22T10:09:31+00:00 | basis: 3-day mean of perp close / spot close - 1 | 1.063 | 0.2878 | 0.379 | False |
| 36 | T34 | 2026-12-22T10:09:31+00:00 | cross-sectional funding: 9-event mean minus cross-coin mean -> relative return | -0.412 | 0.6806 | 0.7358 | False |
| 37 | T35 | 2026-12-22T10:09:31+00:00 | calendar: next day is Saturday or Sunday (event) | 0.48 | 0.6313 | 0.7014 | False |
| 38 | T36 | 2026-12-22T10:09:31+00:00 | calendar 4h: next bar is the 20:00-24:00 UTC bar (event) | 3.144 | 0.0017 | 0.0133 | True |
| 39 | T37 | 2026-12-22T10:09:31+00:00 | calendar: next day is one of the last 2 or first 3 days of a month (event) | 2.874 | 0.004 | 0.0231 | True |
| 40 | T38 | 2026-12-22T10:09:31+00:00 | regime: BTC close <= SMA100 (market level, event) | -3.622 | 0.0003 | 0.0058 | True |
| 41 | T39 | 2026-12-22T10:09:31+00:00 | drawdown depth: close / 365-d high - 1 (deeper = lower forward return) | 1.524 | 0.1275 | 0.2137 | False |
| 42 | T40 | 2026-12-22T10:09:31+00:00 | trend quality: 30-d efficiency ratio x sign(30-d return) | 3.186 | 0.0014 | 0.0133 | True |

## Configurations (tier D, CONSERVATIVE)

| seq | id | family | registered | params | net % | Sharpe | t | maxDD % | trades | PF | stress net % | add-on dSharpe | add-on P(no gain) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 83 | TOM-01 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 2, "b": 3, "bull_only": false}` | 115.18 | 1.292 | 3.0 | -12.83 | 213 | 2.655 | 103.6 | 0.021 | 0.445 |
| 84 | TOM-02 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 1, "b": 3, "bull_only": false}` | 86.66 | 1.138 | 2.64 | -11.6 | 213 | 2.341 | 76.57 | 0.039 | 0.3912 |
| 85 | TOM-03 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 2, "b": 2, "bull_only": false}` | 94.28 | 1.285 | 2.98 | -12.62 | 213 | 2.652 | 83.82 | 0.087 | 0.2036 |
| 86 | TOM-04 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 3, "b": 3, "bull_only": false}` | 154.3 | 1.461 | 3.39 | -11.57 | 213 | 3.025 | 140.67 | 0.068 | 0.3168 |
| 87 | TOM-05 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 2, "b": 5, "bull_only": false}` | 194.48 | 1.474 | 3.42 | -12.59 | 213 | 2.939 | 178.62 | 0.046 | 0.3822 |
| 88 | TOM-06 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 2, "b": 3, "bull_only": true}` | 88.36 | 1.307 | 3.03 | -11.1 | 112 | 3.992 | 82.98 | 0.047 | 0.3394 |
| 89 | TOM-07 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 1, "b": 3, "bull_only": true}` | 77.77 | 1.236 | 2.87 | -10.84 | 112 | 3.562 | 72.62 | 0.028 | 0.4024 |
| 90 | TOM-08 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 2, "b": 2, "bull_only": true}` | 68.65 | 1.284 | 2.98 | -4.54 | 109 | 4.98 | 63.97 | 0.101 | 0.0576 |
| 91 | TOM-09 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 3, "b": 3, "bull_only": true}` | 107.04 | 1.454 | 3.37 | -11.57 | 119 | 4.194 | 100.93 | 0.076 | 0.253 |
| 92 | TOM-10 | TOM | 2026-12-22T10:16:19+00:00 | `{"a": 2, "b": 5, "bull_only": true}` | 131.64 | 1.478 | 3.43 | -13.44 | 127 | 3.763 | 123.98 | 0.056 | 0.3268 |
| 93 | CSMN-01 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 1, "reb": 7, "signal": "rel7"}` | 77.68 | 0.928 | 1.58 | -31.29 | 205 | 1.286 | 64.6 | -0.109 | 0.72 |
| 94 | CSMN-02 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 2, "reb": 7, "signal": "rel7"}` | 114.5 | 1.676 | 2.85 | -19.92 | 252 | 1.499 | 103.0 | 0.113 | 0.1626 |
| 95 | CSMN-03 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 1, "reb": 7, "signal": "rel14"}` | 50.98 | 0.737 | 1.25 | -27.23 | 150 | 1.244 | 42.47 | -0.366 | 0.9776 |
| 96 | CSMN-04 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 2, "reb": 7, "signal": "rel14"}` | 100.41 | 1.556 | 2.65 | -15.2 | 164 | 1.507 | 93.11 | 0.007 | 0.4584 |
| 97 | CSMN-05 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 1, "reb": 3, "signal": "rel7"}` | 45.17 | 0.707 | 1.2 | -23.43 | 319 | 1.141 | 28.59 | -0.154 | 0.8066 |
| 98 | CSMN-06 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 2, "reb": 3, "signal": "rel7"}` | 10.05 | 0.291 | 0.5 | -15.07 | 413 | 1.052 | 0.7 | -0.188 | 0.9152 |
| 99 | CSMN-07 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 1, "reb": 5, "signal": "resid5"}` | 88.51 | 1.206 | 2.05 | -25.09 | 143 | 1.451 | 78.11 | 0.084 | 0.2724 |
| 100 | CSMN-08 | CSMN | 2026-12-22T10:16:19+00:00 | `{"k": 1, "reb": 7, "signal": "resid5"}` | 157.63 | 1.653 | 2.81 | -13.99 | 100 | 1.936 | 147.39 | 0.108 | 0.181 |
| 101 | SHK-01 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 3, "stop": false, "z": 2.0}` | 64.11 | 1.273 | 2.95 | -8.68 | 169 | 2.13 | 56.91 | 0.073 | 0.1952 |
| 102 | SHK-02 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 3, "stop": true, "z": 2.0}` | 58.69 | 1.236 | 2.87 | -7.27 | 171 | 1.97 | 51.69 | 0.071 | 0.1862 |
| 103 | SHK-03 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 5, "stop": false, "z": 2.0}` | 58.98 | 0.775 | 1.8 | -27.24 | 159 | 1.679 | 52.31 | 0.103 | 0.1592 |
| 104 | SHK-04 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 5, "stop": true, "z": 2.0}` | 86.39 | 1.336 | 3.1 | -11.62 | 165 | 2.006 | 78.4 | 0.112 | 0.118 |
| 105 | SHK-05 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 3, "stop": false, "z": 2.5}` | 27.82 | 0.813 | 1.89 | -7.96 | 95 | 1.944 | 24.49 | 0.016 | 0.3848 |
| 106 | SHK-06 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 3, "stop": true, "z": 2.5}` | 25.07 | 0.754 | 1.75 | -8.06 | 95 | 1.813 | 21.81 | 0.013 | 0.4008 |
| 107 | SHK-07 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 5, "stop": false, "z": 2.5}` | 20.19 | 0.384 | 0.89 | -27.09 | 91 | 1.482 | 17.16 | 0.036 | 0.3156 |
| 108 | SHK-08 | SHK | 2026-12-22T10:16:19+00:00 | `{"hold": 5, "stop": true, "z": 2.5}` | 43.56 | 1.013 | 2.35 | -8.87 | 94 | 2.139 | 39.88 | 0.04 | 0.28 |
| 109 | BRD-01 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "sma", "thr": 0.75}` | 1849.81 | 1.833 | 4.25 | -28.74 | 184 | 8.495 | 1752.74 | -0.032 | 0.6542 |
| 110 | BRD-02 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "er0.2", "thr": 0.75}` | 1237.23 | 1.715 | 3.98 | -24.84 | 98 | 11.074 | 1200.45 | -0.089 | 0.8012 |
| 111 | BRD-03 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "er0.3", "thr": 0.75}` | 806.15 | 1.551 | 3.6 | -23.24 | 71 | 10.657 | 787.61 | -0.079 | 0.8094 |
| 112 | BRD-04 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "brk20", "thr": 0.75}` | 1324.61 | 1.787 | 4.14 | -23.37 | 83 | 12.976 | 1290.27 | -0.004 | 0.5318 |
| 113 | BRD-05 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "sma", "thr": 1.0}` | 809.06 | 1.64 | 3.8 | -22.91 | 184 | 5.63 | 767.05 | 0.071 | 0.2466 |
| 114 | BRD-06 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "er0.2", "thr": 1.0}` | 575.57 | 1.534 | 3.56 | -17.94 | 111 | 7.47 | 557.42 | -0.026 | 0.6154 |
| 115 | BRD-07 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "er0.3", "thr": 1.0}` | 423.07 | 1.379 | 3.2 | -19.64 | 82 | 7.162 | 412.14 | -0.08 | 0.7826 |
| 116 | BRD-08 | BRD | 2026-12-22T10:16:19+00:00 | `{"entry": "brk20", "thr": 1.0}` | 539.38 | 1.485 | 3.44 | -18.59 | 85 | 7.142 | 524.4 | 0.002 | 0.4862 |

## Validation looks (tiers V and H, one run)

- seq 152 2026-12-22T10:31:58+00:00 **VL-TOM-10** registered. Result: `{"H": {"maxdd_pct": -6.17, "net_pct": 0.74, "pf": 1.234, "sharpe": 0.183, "trades": 12}, "V": {"maxdd_pct": -35.15, "net_pct": -18.52, "pf": 0.753, "sharpe": -0.417, "trades": 124}, "addon_d_sharpe_H": -0.282, "addon_d_sharpe_V": -0.226, "pass": false, "rules": {"net_pos_H": true, "net_pos_V": false, "sharpe_VH_ge_half_D": false, "short_book_pos_VH": null}}`
- seq 153 2026-12-22T10:31:58+00:00 **VL-CSMN-02** registered. Result: `{"H": {"maxdd_pct": -2.89, "net_pct": -0.06, "pf": 1.01, "sharpe": -0.008, "trades": 40}, "V": {"maxdd_pct": -10.77, "net_pct": 3.1, "pf": 1.05, "sharpe": 0.151, "trades": 362}, "addon_d_sharpe_H": -0.435, "addon_d_sharpe_V": -0.346, "pass": false, "rules": {"net_pos_H": false, "net_pos_V": true, "sharpe_VH_ge_half_D": false, "short_book_pos_VH": false}}`
- seq 154 2026-12-22T10:31:58+00:00 **VL-SHK-04** registered. Result: `{"H": {"maxdd_pct": -5.69, "net_pct": 7.35, "pf": 2.154, "sharpe": 1.172, "trades": 18}, "V": {"maxdd_pct": -19.04, "net_pct": 39.11, "pf": 1.545, "sharpe": 0.844, "trades": 157}, "addon_d_sharpe_H": -0.447, "addon_d_sharpe_V": -0.043, "pass": true, "rules": {"net_pos_H": true, "net_pos_V": true, "sharpe_VH_ge_half_D": true, "short_book_pos_VH": null}}`
