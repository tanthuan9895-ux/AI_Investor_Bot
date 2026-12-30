# Experiment registry (generated from trials.jsonl; do not edit)

Hash chain verified: 492 entries. Last hash `443b8a550d9674f18c22f44150d4d81e6de5b36c80ceb909f285f80cdb77f4c8`.

Counters: N0 = 274; feature tests 40 / 40; configurations 34 / 60 in 4 / 6 families (BRD, CSMN, SHK, TOM); validation looks 3 / 3; cumulative N = 443.

Prior trials (N0): `docs/research/prior_research/round1/registry.md` (151), `round2/registry.md` (113), in-app PULLBACK v1-v10 (10).

## Freeze and notes

- seq 1 2026-12-22T10:07:55+00:00 **ENGINE-CHECK-1**: Engine check (not a trial): frozen F1b-01 and RS-1 reproduced on tier D at CONSERVATIVE costs without impact: F1b-01 CAGR 67.53 %, Sharpe 1.778, maxDD -34.20 % (round-2 registry 67.5 / 1.78 / -34.2); F1b-01+RS-1 CAGR 73.47 %, Sharpe 1.900, maxDD -29.17 % (registry 73.5 / 1.9 / -29.2). tests/test_engine.py: all pass (cost, funding, stops, liquidation, shared cash, truncation invariance, reconciliation).
- seq 2 2026-12-22T10:07:55+00:00 **FREEZE-1** rules frozen, spec hash `5a0ee88b9c2f4fdc`, data manifest `82729b3d507fe0ad…` (text: `research/freeze.py`, `VALIDATION_METHODOLOGY.md`)
- seq 151 2026-12-22T10:30:23+00:00 **ROBUST-1**: Phase 7 robustness run on tier D complete (results/robust_results.json). {"TOM": {"config": "TOM-10", "rules": {"1a_standalone_t_ge_3": true, "1b_addon_paired_holm_p_lt_0.05": false, "2_sample": true, "3_random_p95": true, "4_plateau_and_pbo": false, "5_years_and_coins": true, "6_stress_and_delay": true, "7_concentration": true}, "eligible": true}, "CSMN": {"config": "CSMN-02", "rules": {"1a_standalone_t_ge_3": false, "1b_addon_paired_holm_p_lt_0.05": false, "2_sample": true, "3_random_p95": true, "4_plateau_and_pbo": false, "5_years_and_coins": true, "6_stress_and_delay": true, "7_concentration": false}, "eligible": true}, "SHK": {"config": "SHK-04", "rules": {"1a_standalone_t_ge_3": true, 
- seq 160 2026-12-22T10:37:03+00:00 **FINAL-1**: Final statuses (Phase 9): TOM-10 FAIL (V net -18.5 %); CSMN-02 FAIL (V +3.1 %, H -0.1 %, short leg negative, stress negative on V); SHK-04 INCONCLUSIVE (stand-alone V +39.1 % Sharpe 0.84, H +7.4 % Sharpe 1.17; add-on Sharpe difference vs v12: D +0.112 Holm p 0.47, V -0.043, H -0.447; PBO 0.65); BRD-01 INCONCLUSIVE, redundant with v12, not validated. No candidate recommended alongside v12; no implementation proposal. Validation budget (3 looks) spent. Post-look diagnostic on the frozen SHK-04 run: cash crowding of v12 in the joint account (126 orders reduced or skipped). No configuration was added or changed after the look.
- seq 161 2026-12-28T02:42:51+00:00 **FREEZE-R4** rules frozen, spec hash `34a32f0a0efcccd3`, data manifest `82729b3d507fe0ad…` (text: `research/r4_freeze.py`, `VALIDATION_METHODOLOGY.md`)
- seq 260 2026-12-28T03:28:21+00:00 **R4-SHORTLIST**: Round 4 Phase C complete (results/r4/robust_results.json). Frozen shortlist for the single validation run: ["M4H-01", "RSF-12"]; eligible by rule: []. Family-best: {"RSF": {"config": "RSF-12", "R1": false, "R2": true, "eligible": false}, "EXH": {"config": "EXH-03", "R1": false, "R2": false, "eligible": false}, "TRL": {"config": "TRL-04", "R1": false, "R2": false, "eligible": false}, "M4H": {"config": "M4H-01", "R1": false, "R2": false, "eligible": false}}
- seq 265 2026-12-28T03:30:26+00:00 **R4-FINAL**: Round 4 final statuses (frozen rules of FREEZE-R4). D statuses of the 37 configurations: {"INCONCLUSIVE": 13, "FAIL": 24}. No configuration meets P2 (win rate >= 60 % with Wilson lower bound >= 50 %) together with the other profile rules; none was eligible for validation by rule. Validation run (shortlist filled by the fallback rule): M4H-01 FAIL (D PF 1.19 < 1.2; V net pnl -5.73 % of equity, PF 0.91, win 50.0 %, streak 11); RSF-12 INCONCLUSIVE (D 29 trades, win 65.5 % CI [47.3, 80.1], PF 2.01, random-entry percentile 91.7; V 24 trades, win 50.0 %, PF 1.48, +4.37 %; H 2 trades, both lost). Neither is better than RS-1 by the frozen comparison. Recommendation: add nothing; keep RS-1. Cumulativ
- seq 266 2026-12-28T04:39:16+00:00 **FREEZE-R5** rules frozen, spec hash `e14cf358462bd861`, data manifest `82729b3d507fe0ad…` (text: `research/r5_freeze.py`, `VALIDATION_METHODOLOGY.md`)
- seq 361 2026-12-28T05:23:40+00:00 **R5-FINAL**: Round 5 final (frozen rules of FREEZE-R5, single full-history run, no out-of-sample data). Families: MM FAIL (0 pass / 3 inconclusive / 6 fail), DD INCONCLUSIVE (0/6/1), HAL PASS (2/5/0: HAL-05 and HAL-06, calendar with profit-taking), CMB FAIL (0/0/7; the Mayer > 2.4 sell rule never triggered on a pay day). HAL-05: IRR 30.28 % vs plain DCA 21.94 %, final value 1.465 x plain, max DD -67.0 % vs -76.6 %; rests on two tops (2021-11, 2025-10) 17.9 and 17.5 months after the halving; 60 % of circular shifts of its schedule end below plain DCA (shift -12 months: 0.73); deflated Sharpe 0.03, paired bootstrap P(no gain) 0.22. Post-hoc listing of the registered circular shifts in results/r5/shift.json
- seq 368 2026-12-30T09:19:21+00:00 **FREEZE-R8** rules frozen, spec hash `a152ecbe816997f6`, data manifest `82729b3d507fe0ad…` (text: `research/r8_freeze.py`, `VALIDATION_METHODOLOGY.md`)
- seq 492 2026-12-30T09:38:25+00:00 **R8-RUN-NOTE**: Round 8: r8_run.py was executed twice on 2026-12-30. The second execution only replaced last-price highs by mark-price highs in the carry margin monitor (diagnostic, no effect on P&L) and added descriptive columns (by-year results, Bonferroni p with N, PSR versus Sharpe 2.03). All day-level profiles, rule outcomes and statuses of the 28 configurations are identical in both executions (checked field by field). Verdicts: CAR INCONCLUSIVE, IDS FAIL, SCP FAIL; no configuration has every active day positive; no PASS. A grid family was not registered. Nothing implemented.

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

# Round 4: selective short research (2026-12-28)

Budget: configurations 37 / 40 in 4 / 4 families (EXH, M4H, RSF, TRL); sensitivity perturbations 12 / 12; validation looks 2 / 2. Rules: entry **FREEZE-R4** (text: `research/r4_freeze.py`).

## Round 4 configurations (tier D from 2019-09-10, CONSERVATIVE, stand-alone short book)

| seq | id | family | registered | params | trades | win % | win 95 % CI | PF | sum pnl % eq | max DD % | streak | worst % | trades / bear month | profile rules P1..P8 | add-on dSharpe | P(no gain) | repl. dSharpe |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 162 | RSF-01 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "btc200", "tgt": 2.0}` | 35 | 51.4 | [35.6, 67.0] | 2.104 | 14.941 | -6.0 | 4 | -2.203 | 1.69 | 1-34-6-8 | 0.063 | 0.2224 | -0.044 |
| 163 | RSF-02 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "reject", "tgt": 2.0}` | 34 | 52.9 | [36.7, 68.5] | 2.698 | 20.08 | -4.35 | 4 | -2.034 | 1.64 | 1-34-6-8 | 0.122 | 0.091 | 0.018 |
| 164 | RSF-03 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "volume", "tgt": 2.0}` | 17 | 41.2 | [21.6, 64.0] | 1.714 | 7.432 | -6.75 | 3 | -2.203 | 0.82 | --345--8 | 0.047 | 0.303 | -0.086 |
| 165 | RSF-04 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "mtf4h", "tgt": 2.0}` | 20 | 55.0 | [34.2, 74.2] | 2.237 | 13.728 | -6.62 | 2 | -2.203 | 0.96 | --345-78 | 0.08 | 0.2088 | -0.046 |
| 166 | RSF-05 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "slope", "tgt": 2.0}` | 16 | 50.0 | [28.0, 72.0] | 1.103 | 0.607 | -4.57 | 5 | -1.541 | 0.77 | ---4-6-8 | -0.015 | 0.643 | -0.169 |
| 167 | RSF-06 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "lowvol", "tgt": 2.0}` | 25 | 52.0 | [33.5, 70.0] | 1.662 | 6.183 | -4.97 | 3 | -2.203 | 1.21 | --3456-8 | 0.016 | 0.3732 | -0.126 |
| 168 | RSF-07 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "btc200", "tgt": 1.0}` | 41 | 58.5 | [43.4, 72.2] | 1.57 | 9.271 | -6.46 | 4 | -2.203 | 1.98 | 1-34---8 | 0.043 | 0.2584 | -0.09 |
| 169 | RSF-08 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "reject", "tgt": 1.0}` | 41 | 58.5 | [43.4, 72.2] | 1.551 | 9.687 | -6.5 | 4 | -3.284 | 1.98 | 1-3----8 | 0.043 | 0.2696 | -0.088 |
| 170 | RSF-09 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "volume", "tgt": 1.0}` | 20 | 45.0 | [25.8, 65.8] | 1.123 | 1.559 | -8.88 | 3 | -2.203 | 0.96 | ---45--8 | -0.0 | 0.489 | -0.151 |
| 171 | RSF-10 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "mtf4h", "tgt": 1.0}` | 22 | 54.5 | [34.7, 73.1] | 1.627 | 7.533 | -5.81 | 4 | -2.203 | 1.06 | --34-678 | 0.035 | 0.306 | -0.11 |
| 172 | RSF-11 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "slope", "tgt": 1.0}` | 19 | 63.2 | [41.0, 80.9] | 1.694 | 4.361 | -3.59 | 4 | -1.541 | 0.92 | --34-6-8 | 0.021 | 0.2894 | -0.139 |
| 173 | RSF-12 | RSF | 2026-12-28T02:42:51+00:00 | `{"filt": "lowvol", "tgt": 1.0}` | 29 | 65.5 | [47.3, 80.1] | 2.007 | 9.067 | -4.57 | 4 | -2.203 | 1.4 | --34-6-8 | 0.056 | 0.139 | -0.097 |
| 174 | RSF-13 | RSF | 2026-12-28T02:42:51+00:00 | `{"tgt": 1.0}` | 42 | 59.5 | [44.5, 73.0] | 1.711 | 11.569 | -6.46 | 4 | -2.203 | 2.03 | 1-34---8 | 0.067 | 0.181 | -0.064 |
| 175 | RSF-14 | RSF | 2026-12-28T02:42:51+00:00 | `{"score": 2, "tgt": 2.0}` | 36 | 52.8 | [37.0, 68.0] | 2.443 | 19.524 | -6.0 | 4 | -2.203 | 1.74 | 1-34-6-8 | 0.114 | 0.1216 | 0.014 |
| 176 | RSF-15 | RSF | 2026-12-28T02:42:51+00:00 | `{"score": 2, "tgt": 1.0}` | 42 | 59.5 | [44.5, 73.0] | 1.711 | 11.569 | -6.46 | 4 | -2.203 | 2.03 | 1-34---8 | 0.067 | 0.181 | -0.064 |
| 177 | RSF-16 | RSF | 2026-12-28T02:42:51+00:00 | `{"score": 3, "tgt": 1.0}` | 40 | 57.5 | [42.2, 71.5] | 1.599 | 9.912 | -6.45 | 4 | -2.203 | 1.93 | 1-34---8 | 0.053 | 0.2348 | -0.079 |
| 178 | EXH-01 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 1.5, "tgt": 1.0, "trig": "rsi"}` | 42 | 45.2 | [31.2, 60.1] | 0.983 | -0.277 | -7.76 | 5 | -1.66 | 2.03 | 1--4---8 | 0.018 | 0.3644 | -0.173 |
| 179 | EXH-02 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 2.5, "tgt": 1.0, "trig": "rsi"}` | 41 | 46.3 | [32.1, 61.3] | 0.928 | -1.278 | -9.98 | 5 | -2.341 | 1.98 | 1--4---8 | 0.006 | 0.453 | -0.181 |
| 180 | EXH-03 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 1.5, "tgt": 1.5, "trig": "rsi"}` | 42 | 45.2 | [31.2, 60.1] | 1.096 | 1.577 | -8.34 | 5 | -1.66 | 2.03 | 1--4---8 | 0.031 | 0.3022 | -0.156 |
| 181 | EXH-04 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 1.5, "tgt": 1.0, "trig": "bb"}` | 19 | 52.6 | [31.7, 72.7] | 0.703 | -2.707 | -4.65 | 4 | -1.443 | 0.92 | -----6-8 | 0.001 | 0.4668 | -0.169 |
| 182 | EXH-05 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 2.5, "tgt": 1.0, "trig": "bb"}` | 17 | 64.7 | [41.3, 82.7] | 0.916 | -0.643 | -4.79 | 2 | -2.344 | 0.82 | ----56-8 | 0.03 | 0.1902 | -0.154 |
| 183 | EXH-06 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 1.5, "tgt": 1.5, "trig": "bb"}` | 19 | 52.6 | [31.7, 72.7] | 0.67 | -3.005 | -4.67 | 4 | -1.443 | 0.92 | -----6-8 | -0.002 | 0.5132 | -0.17 |
| 184 | EXH-07 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 1.5, "tgt": 1.0, "trig": "streak"}` | 10 | 30.0 | [10.8, 60.3] | 0.34 | -4.324 | -4.82 | 4 | -1.327 | 0.48 | ---4-6-8 | -0.038 | 0.8872 | -0.215 |
| 185 | EXH-08 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 2.5, "tgt": 1.0, "trig": "streak"}` | 10 | 30.0 | [10.8, 60.3] | 0.139 | -7.904 | -8.22 | 4 | -1.985 | 0.48 | -------8 | -0.069 | 0.9734 | -0.245 |
| 186 | EXH-09 | EXH | 2026-12-28T02:42:51+00:00 | `{"k": 1.5, "tgt": 1.5, "trig": "streak"}` | 10 | 30.0 | [10.8, 60.3] | 0.194 | -5.277 | -5.71 | 4 | -1.327 | 0.48 | -----6-8 | -0.046 | 0.946 | -0.223 |
| 187 | TRL-01 | TRL | 2026-12-28T02:42:51+00:00 | `{"btc200": false, "entry": "rs1", "mult": 3.0}` | 27 | 37.0 | [21.5, 55.8] | 1.667 | 9.067 | -9.98 | 4 | -2.203 | 1.3 | --34---8 | 0.01 | 0.4538 | -0.088 |
| 188 | TRL-02 | TRL | 2026-12-28T02:42:51+00:00 | `{"btc200": false, "entry": "rs1", "mult": 4.5}` | 24 | 41.7 | [24.5, 61.2] | 1.917 | 13.224 | -9.44 | 5 | -2.203 | 1.16 | --34---8 | 0.031 | 0.3858 | -0.056 |
| 189 | TRL-03 | TRL | 2026-12-28T02:42:51+00:00 | `{"btc200": true, "entry": "rs1", "mult": 3.0}` | 26 | 34.6 | [19.4, 53.8] | 1.369 | 5.014 | -9.98 | 7 | -2.203 | 1.25 | ---4---8 | -0.028 | 0.5986 | -0.131 |
| 190 | TRL-04 | TRL | 2026-12-28T02:42:51+00:00 | `{"btc200": false, "entry": "brk", "mult": 3.0}` | 49 | 40.8 | [28.2, 54.8] | 1.422 | 16.558 | -21.06 | 10 | -2.804 | 2.36 | 1------8 | -0.119 | 0.7186 | -0.21 |
| 191 | TRL-05 | TRL | 2026-12-28T02:42:51+00:00 | `{"btc200": false, "entry": "brk", "mult": 4.5}` | 46 | 39.1 | [26.4, 53.5] | 1.279 | 12.211 | -21.98 | 8 | -4.01 | 2.22 | 1------8 | -0.17 | 0.7788 | -0.255 |
| 192 | TRL-06 | TRL | 2026-12-28T02:42:51+00:00 | `{"btc200": true, "entry": "brk", "mult": 3.0}` | 47 | 34.0 | [22.2, 48.3] | 1.051 | 2.317 | -29.99 | 16 | -3.017 | 2.27 | 1------8 | -0.228 | 0.8746 | -0.327 |
| 193 | M4H-01 | M4H | 2026-12-28T02:42:51+00:00 | `{"tgt": 1.0, "trig": "sma"}` | 191 | 54.5 | [47.4, 61.4] | 1.194 | 11.385 | -10.99 | 7 | -1.483 | 9.21 | 1--4---- | 0.014 | 0.4494 | -0.113 |
| 194 | M4H-02 | M4H | 2026-12-28T02:42:51+00:00 | `{"tgt": 1.5, "trig": "sma"}` | 174 | 48.9 | [41.5, 56.2] | 1.268 | 16.547 | -13.32 | 9 | -3.545 | 8.39 | 1------- | 0.037 | 0.3988 | -0.079 |
| 195 | M4H-03 | M4H | 2026-12-28T02:42:51+00:00 | `{"tgt": 2.0, "trig": "sma"}` | 166 | 44.6 | [37.2, 52.2] | 1.228 | 14.047 | -15.13 | 9 | -3.545 | 8.01 | 1-----7- | 0.017 | 0.4476 | -0.097 |
| 196 | M4H-04 | M4H | 2026-12-28T02:42:51+00:00 | `{"tgt": 1.0, "trig": "rsi"}` | 38 | 55.3 | [39.7, 69.9] | 1.191 | 2.134 | -4.34 | 4 | -1.274 | 1.83 | 1--4-6-8 | 0.008 | 0.4056 | -0.163 |
| 197 | M4H-05 | M4H | 2026-12-28T02:42:52+00:00 | `{"tgt": 1.5, "trig": "rsi"}` | 38 | 44.7 | [30.1, 60.3] | 0.973 | -0.352 | -5.3 | 4 | -1.274 | 1.83 | 1--4-6-8 | -0.02 | 0.6488 | -0.185 |
| 198 | M4H-06 | M4H | 2026-12-28T02:42:52+00:00 | `{"tgt": 2.0, "trig": "rsi"}` | 38 | 44.7 | [30.1, 60.3] | 1.133 | 1.74 | -5.2 | 4 | -1.274 | 1.83 | 1--4-6-8 | -0.005 | 0.523 | -0.168 |

## Round 4 sensitivity perturbations (never selectable, counted in N)

| seq | id | trades | win % | PF | sum pnl % eq | max DD % |
|---|---|---|---|---|---|---|
| 236 | M4H-01~sma4=40 | 208 | 52.4 | 1.116 | 7.763 | -10.45 |
| 238 | M4H-01~sma4=60 | 184 | 51.6 | 1.09 | 5.59 | -17.55 |
| 240 | M4H-01~stop_win=8 | 205 | 55.1 | 1.177 | 10.679 | -10.92 |
| 242 | M4H-01~stop_win=18 | 182 | 53.3 | 1.191 | 11.48 | -12.08 |
| 244 | M4H-01~regime=80 | 196 | 52.6 | 1.118 | 7.096 | -10.93 |
| 246 | M4H-01~regime=120 | 190 | 54.2 | 1.175 | 10.266 | -10.99 |
| 248 | RSF-12~sma=40 | 26 | 61.5 | 2.052 | 9.086 | -5.99 |
| 250 | RSF-12~sma=60 | 14 | 57.1 | 1.135 | 1.044 | -5.46 |
| 252 | RSF-12~regime=80 | 28 | 67.9 | 2.251 | 10.044 | -2.95 |
| 254 | RSF-12~regime=120 | 29 | 65.5 | 1.907 | 8.594 | -4.57 |
| 256 | RSF-12~stop_win=3 | 29 | 65.5 | 2.112 | 9.281 | -4.57 |
| 258 | RSF-12~stop_win=7 | 29 | 65.5 | 1.891 | 8.598 | -4.57 |

## Round 4 validation looks (tiers V and H, one run)

- seq 261 2026-12-28T03:28:31+00:00 **VL-R4-M4H-01** registered. Result: `{"H": {"expectancy_pct_eq": 0.1079, "max_consec_losses": 4, "maxdd_pct": -4.15, "net_pct": 2.41, "pf": 1.349, "pnl_sum_pct": 3.345, "sharpe": 0.585, "trades": 31, "win_ci95": [37.8, 70.8], "win_pct": 54.8, "worst_trade_pct_eq": -1.324}, "V": {"expectancy_pct_eq": -0.0318, "max_consec_losses": 11, "maxdd_pct": -16.5, "net_pct": -7.52, "pf": 0.913, "pnl_sum_pct": -5.733, "sharpe": -0.223, "trades": 180, "win_ci95": [42.8, 57.2], "win_pct": 50.0, "worst_trade_pct_eq": -1.819}, "better_than_RS1": {"D": false, "V": false}, "pass": false, "rules": {"H_net_ge_0_if_3_trades": true, "V_net_pos": false, "V_pf_ge_1.3": false, "V_streak_le_4": false, "V_trades_ge_10": true, "V_win_ge_55": false, "V_worst_ge_-2.5": true}}`
- seq 262 2026-12-28T03:28:31+00:00 **VL-R4-RSF-12** registered. Result: `{"H": {"expectancy_pct_eq": -0.8634, "max_consec_losses": 2, "maxdd_pct": -1.72, "net_pct": -1.72, "pf": 0.0, "pnl_sum_pct": -1.727, "sharpe": -2.994, "trades": 2, "win_ci95": [0.0, 65.8], "win_pct": 0.0, "worst_trade_pct_eq": -0.954}, "V": {"expectancy_pct_eq": 0.182, "max_consec_losses": 3, "maxdd_pct": -3.82, "net_pct": 4.29, "pf": 1.478, "pnl_sum_pct": 4.367, "sharpe": 0.324, "trades": 24, "win_ci95": [31.4, 68.6], "win_pct": 50.0, "worst_trade_pct_eq": -1.179}, "better_than_RS1": {"D": false, "V": false}, "pass": false, "rules": {"H_net_ge_0_if_3_trades": null, "V_net_pos": true, "V_pf_ge_1.3": true, "V_streak_le_4": true, "V_trades_ge_10": true, "V_win_ge_55": false, "V_worst_ge_-2.5": true}}`

# Round 5: cycle-aware DCA research (2026-12-28)

Budget: configurations 30 / 30 in 4 / 4 families (CMB, DD, HAL, MM); sensitivity perturbations 16 / 16; full-history looks 1 / 1. Rules: entry **FREEZE-R5** (text: `research/r5_freeze.py`). Cumulative N = 443.

## Round 5 configurations (full history 2018-04-01 .. 2026-12-21, CONSERVATIVE, versus plain DCA of the same mix)

| seq | id | family | registered | mix | freq | rule | IRR % | plain IRR % | excess pts | final / plain | max DD % | plain max DD % | final / plain per epoch | start months won % | 48m windows won % | permutation pctile | rules A1..R5 | status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 267 | MM-01 | MM | 2026-12-28T04:39:16+00:00 | BTC | M | Mayer multiple (BTC close / SMA200): <0.8 buy 3x, 0.8-1.0 2x, 1.0-1.6 1x, 1.6-2.4 0.5x, >2.4 nothing | 21.983 | 21.944 | 0.039 | 1.0018 | -76.633 | -76.633 | [1.0041, 0.9974, 1.0] | 60.215 | 70.175 | 71.8 | -----Y-- | INCONCLUSIVE |
| 268 | MM-02 | MM | 2026-12-28T04:39:16+00:00 | BE | M | Mayer multiple (BTC close / SMA200): <0.8 buy 3x, 0.8-1.0 2x, 1.0-1.6 1x, 1.6-2.4 0.5x, >2.4 nothing | 21.911 | 21.856 | 0.054 | 1.0025 | -80.419 | -80.419 | [1.0089, 0.9825, 1.0] | 58.065 | 66.667 | 68.4 | -----Y-- | INCONCLUSIVE |
| 269 | MM-03 | MM | 2026-12-28T04:39:16+00:00 | BTC | M | BTC below SMA200 buy 2x, above 0.5x | 21.118 | 21.944 | -0.826 | 0.9628 | -76.473 | -76.633 | [1.0108, 0.8485, 1.0644] | 35.484 | 0.0 | 19.4 | -------- | FAIL |
| 270 | MM-04 | MM | 2026-12-28T04:39:16+00:00 | BE | M | BTC below SMA200 buy 2x, above 0.5x | 21.094 | 21.856 | -0.762 | 0.9656 | -80.419 | -80.419 | [1.0223, 0.7825, 1.0754] | 64.516 | 3.509 | 22.2 | -------- | FAIL |
| 271 | MM-05 | MM | 2026-12-28T04:39:16+00:00 | BTC | M | buy 3x only while BTC is below SMA200, otherwise save | 20.258 | 21.944 | -1.686 | 0.9255 | -76.295 | -76.633 | [1.0217, 0.697, 1.1287] | 35.484 | 0.0 | 19.4 | -------- | FAIL |
| 272 | MM-06 | MM | 2026-12-28T04:39:16+00:00 | BE | M | buy 3x only while BTC is below SMA200, otherwise save | 20.305 | 21.856 | -1.551 | 0.9313 | -80.419 | -80.419 | [1.0446, 0.5651, 1.1508] | 64.516 | 3.509 | 22.2 | -------- | FAIL |
| 273 | MM-07 | MM | 2026-12-28T04:39:16+00:00 | BTC | W | Mayer multiple (BTC close / SMA200): <0.8 buy 3x, 0.8-1.0 2x, 1.0-1.6 1x, 1.6-2.4 0.5x, >2.4 nothing (weekly) | 22.029 | 21.919 | 0.11 | 1.005 | -76.633 | -76.633 | [1.0061, 1.0038, 1.0] | 78.495 | 100.0 | 99.2 | --YY-Y-Y | INCONCLUSIVE |
| 274 | MM-08 | MM | 2026-12-28T04:39:16+00:00 | BE | M | Mayer multiple (BTC close / SMA200): <0.8 buy 3x, 0.8-1.0 2x, 1.0-1.6 1x, 1.6-2.4 0.5x, >2.4 nothing (each coin on its own Mayer multiple) | 21.789 | 21.856 | -0.067 | 0.9969 | -80.419 | -80.419 | [1.01, 0.9543, 1.0021] | 60.215 | 40.351 | 40.4 | -------- | FAIL |
| 275 | MM-09 | MM | 2026-12-28T04:39:16+00:00 | EW4 | M | Mayer multiple (BTC close / SMA200): <0.8 buy 3x, 0.8-1.0 2x, 1.0-1.6 1x, 1.6-2.4 0.5x, >2.4 nothing | 37.93 | 38.254 | -0.324 | 0.9855 | -77.066 | -77.066 | [1.0116, 0.8989, 1.0] | 39.785 | 36.842 | 10.0 | -------- | FAIL |
| 276 | DD-01 | DD | 2026-12-28T04:39:16+00:00 | BTC | M | BTC drawdown from ATH: <20 % buy 0.5x, 20-40 % 1x, 40-60 % 2x, >=60 % 3x | 22.135 | 21.944 | 0.191 | 1.0088 | -76.559 | -76.633 | [1.0, 1.0021, 1.1117] | 98.925 | 77.193 | 89.2 | --YYYY-Y | INCONCLUSIVE |
| 277 | DD-02 | DD | 2026-12-28T04:39:16+00:00 | BE | M | BTC drawdown from ATH: <20 % buy 0.5x, 20-40 % 1x, 40-60 % 2x, >=60 % 3x | 22.029 | 21.856 | 0.173 | 1.008 | -80.419 | -80.419 | [1.0, 0.9879, 1.1409] | 98.925 | 24.561 | 80.6 | ----YY-Y | INCONCLUSIVE |
| 278 | DD-03 | DD | 2026-12-28T04:39:16+00:00 | BTC | M | BTC drawdown >=50 % buy 3x, otherwise 0.5x | 22.84 | 21.944 | 0.896 | 1.042 | -75.123 | -76.633 | [1.0085, 1.0452, 1.3061] | 100.0 | 80.702 | 98.4 | --YYYY-Y | INCONCLUSIVE |
| 279 | DD-04 | DD | 2026-12-28T04:39:16+00:00 | BE | M | BTC drawdown >=50 % buy 3x, otherwise 0.5x | 22.532 | 21.856 | 0.676 | 1.0315 | -80.419 | -80.419 | [1.0094, 0.9903, 1.32] | 100.0 | 66.667 | 93.8 | --YYYY-Y | INCONCLUSIVE |
| 280 | DD-05 | DD | 2026-12-28T04:39:16+00:00 | BTC | M | BTC within 10 % of ATH buy nothing, 10-40 % 1x, >=40 % 2x | 22.182 | 21.944 | 0.238 | 1.011 | -76.445 | -76.633 | [1.0, 1.003, 1.1271] | 97.849 | 80.702 | 85.0 | --YYYY-Y | INCONCLUSIVE |
| 281 | DD-06 | DD | 2026-12-28T04:39:16+00:00 | BE | M | BTC within 10 % of ATH buy nothing, 10-40 % 1x, >=40 % 2x | 22.022 | 21.856 | 0.165 | 1.0076 | -80.419 | -80.419 | [1.0, 0.979, 1.1454] | 97.849 | 33.333 | 75.8 | ----YY-Y | INCONCLUSIVE |
| 282 | DD-07 | DD | 2026-12-28T04:39:16+00:00 | EW4 | M | BTC drawdown from ATH: <20 % buy 0.5x, 20-40 % 1x, 40-60 % 2x, >=60 % 3x | 37.844 | 38.254 | -0.41 | 0.9817 | -77.066 | -77.066 | [1.0, 0.9035, 1.1431] | 62.366 | 28.07 | 21.8 | ----Y--- | FAIL |
| 283 | HAL-01 | HAL | 2026-12-28T04:39:16+00:00 | BTC | M | months after halving: 0-12 buy 1x, 12-24 nothing, 24-36 3x, 36-48 2x | 22.997 | 21.944 | 1.053 | 1.0495 | -75.116 | -76.633 | [1.0003, 1.1376, 1.0945] | 100.0 | 98.246 | 99.2 | Y-YYYY-Y | INCONCLUSIVE |
| 284 | HAL-02 | HAL | 2026-12-28T04:39:17+00:00 | BE | M | months after halving: 0-12 buy 1x, 12-24 nothing, 24-36 3x, 36-48 2x | 22.907 | 21.856 | 1.051 | 1.0494 | -75.933 | -80.419 | [1.013, 1.112, 1.1015] | 100.0 | 100.0 | 96.6 | YYYYYY-Y | INCONCLUSIVE |
| 285 | HAL-03 | HAL | 2026-12-28T04:39:17+00:00 | BTC | M | months after halving: 0-12 buy 1x, 12-24 0.5x, 24-48 1.5x | 22.595 | 21.944 | 0.651 | 1.0303 | -75.644 | -76.633 | [1.0047, 1.0688, 1.0893] | 100.0 | 100.0 | 100.0 | --YYYYYY | INCONCLUSIVE |
| 286 | HAL-04 | HAL | 2026-12-28T04:39:17+00:00 | BE | M | months after halving: 0-12 buy 1x, 12-24 0.5x, 24-48 1.5x | 22.563 | 21.856 | 0.707 | 1.033 | -76.408 | -80.419 | [1.0149, 1.0552, 1.0885] | 100.0 | 100.0 | 99.4 | -YYYYY-Y | INCONCLUSIVE |
| 287 | HAL-05 | HAL | 2026-12-28T04:39:17+00:00 | BTC | M | months after halving: 0-12 buy 1x, 12-24 nothing, 24-36 3x, 36-48 2x; sell 5 % of holdings per month in months 12-18, redeploy 1/6 of reserve per month in months 24-36 | 30.277 | 21.944 | 8.333 | 1.4647 | -66.975 | -76.633 | [0.9974, 1.2288, 1.1649] | 100.0 | 98.246 | 100.0 | YYYYYYYY | PASS |
| 288 | HAL-06 | HAL | 2026-12-28T04:39:17+00:00 | BE | M | months after halving: 0-12 buy 1x, 12-24 nothing, 24-36 3x, 36-48 2x; sell 5 % of holdings per month in months 12-18, redeploy 1/6 of reserve per month in months 24-36 | 30.285 | 21.856 | 8.429 | 1.4712 | -68.373 | -80.419 | [1.0079, 1.2489, 1.1776] | 100.0 | 98.246 | 100.0 | YYYYYYYY | PASS |
| 289 | HAL-07 | HAL | 2026-12-28T04:39:17+00:00 | EW4 | M | months after halving: 0-12 buy 1x, 12-24 nothing, 24-36 3x, 36-48 2x | 38.864 | 38.254 | 0.61 | 1.0278 | -74.483 | -77.066 | [1.0134, 1.0529, 1.1071] | 100.0 | 100.0 | 91.6 | --YYYY-Y | INCONCLUSIVE |
| 290 | CMB-01 | CMB | 2026-12-28T04:39:17+00:00 | BTC | M | deep (Mayer<0.8 or DD>=60 %) 3x + 1/6 of reserve; cheap (Mayer<1 or DD>=40 %) 2x + 1/12 of reserve; hot (Mayer>2.4) buy nothing and sell 10 % of holdings per month; warm (Mayer>1.6 and DD<20 %) 0.5x; else 1x | 21.93 | 21.944 | -0.014 | 0.9993 | -76.633 | -76.633 | [1.0, 0.9977, 1.0] | 43.011 | 42.105 | 50.2 | -------- | FAIL |
| 291 | CMB-02 | CMB | 2026-12-28T04:39:17+00:00 | BE | M | deep (Mayer<0.8 or DD>=60 %) 3x + 1/6 of reserve; cheap (Mayer<1 or DD>=40 %) 2x + 1/12 of reserve; hot (Mayer>2.4) buy nothing and sell 10 % of holdings per month; warm (Mayer>1.6 and DD<20 %) 0.5x; else 1x | 21.781 | 21.856 | -0.076 | 0.9965 | -80.419 | -80.419 | [1.0, 0.9844, 1.0] | 41.935 | 40.351 | 26.2 | -------- | FAIL |
| 292 | CMB-03 | CMB | 2026-12-28T04:39:17+00:00 | BTC | M | same zones as CMB-01 but multipliers only (no selling, no reserve sweep) | 21.924 | 21.944 | -0.02 | 0.9991 | -76.633 | -76.633 | [1.0, 0.9969, 1.0] | 43.011 | 42.105 | 48.0 | -------- | FAIL |
| 293 | CMB-04 | CMB | 2026-12-28T04:39:17+00:00 | BE | M | same zones as CMB-01 but multipliers only (no selling, no reserve sweep) | 21.778 | 21.856 | -0.078 | 0.9964 | -80.419 | -80.419 | [1.0, 0.984, 1.0] | 41.935 | 40.351 | 25.0 | -------- | FAIL |
| 294 | CMB-05 | CMB | 2026-12-28T04:39:17+00:00 | BTC | M | plain 1x DCA; Mayer>2.4: stop buying and sell 10 % of holdings per month; Mayer<1: also redeploy 1/6 of reserve per month | 21.944 | 21.944 | 0.0 | 1.0 | -76.633 | -76.633 | [1.0, 1.0, 1.0] | 0.0 | 0.0 | 0.0 | -------- | FAIL |
| 295 | CMB-06 | CMB | 2026-12-28T04:39:17+00:00 | BE | M | plain 1x DCA; Mayer>2.4: stop buying and sell 10 % of holdings per month; Mayer<1: also redeploy 1/6 of reserve per month | 21.856 | 21.856 | 0.0 | 1.0 | -80.419 | -80.419 | [1.0, 1.0, 1.0] | 0.0 | 0.0 | 0.0 | -------- | FAIL |
| 296 | CMB-07 | CMB | 2026-12-28T04:39:17+00:00 | EW4 | M | deep (Mayer<0.8 or DD>=60 %) 3x + 1/6 of reserve; cheap (Mayer<1 or DD>=40 %) 2x + 1/12 of reserve; hot (Mayer>2.4) buy nothing and sell 10 % of holdings per month; warm (Mayer>1.6 and DD<20 %) 0.5x; else 1x | 37.725 | 38.254 | -0.529 | 0.9764 | -77.066 | -77.066 | [1.0, 0.9027, 1.0] | 40.86 | 38.596 | 0.4 | -------- | FAIL |

## Round 5 sensitivity perturbations (never selectable, counted in N)

| seq | id | params | excess IRR pts | final / plain | max DD difference pts |
|---|---|---|---|---|---|
| 297 | MM-01~thr-10% | `{"bounds": [0.72, 0.9, 1.44, 2.16], "m": [3, 2, 1, 0.5, 0]}` | 0.11 | 1.0051 | 0.12 |
| 298 | MM-01~thr+10% | `{"bounds": [0.88, 1.1, 1.76, 2.64], "m": [3, 2, 1, 0.5, 0]}` | 0.067 | 1.0031 | 0.0 |
| 299 | MM-01~mild | `{"bounds": [0.8, 1.0, 1.6, 2.4], "m": [2, 1.5, 1, 0.75, 0.5]}` | 0.02 | 1.0009 | 0.0 |
| 300 | MM-01~extreme | `{"bounds": [0.8, 1.0, 1.6, 2.4], "m": [4, 2.5, 1, 0.25, 0]}` | 0.059 | 1.0027 | 0.0 |
| 301 | DD-01~thr-5pt | `{"bounds": [0.15, 0.35, 0.55], "m": [0.5, 1, 2, 3]}` | 0.069 | 1.0032 | 0.03 |
| 302 | DD-01~thr+5pt | `{"bounds": [0.25, 0.45, 0.65], "m": [0.5, 1, 2, 3]}` | 0.489 | 1.0227 | 0.54 |
| 303 | DD-01~mild | `{"bounds": [0.2, 0.4, 0.6], "m": [0.75, 1, 1.5, 2]}` | 0.095 | 1.0044 | 0.04 |
| 304 | DD-01~extreme | `{"bounds": [0.2, 0.4, 0.6], "m": [0.25, 1, 2.5, 4]}` | 0.285 | 1.0132 | 0.11 |
| 305 | HAL-01~-3m | `{"bounds": [9, 21, 33], "m": [1, 0, 3, 2]}` | 0.495 | 1.023 | 0.93 |
| 306 | HAL-01~+3m | `{"bounds": [15, 27, 39], "m": [1, 0, 3, 2]}` | 3.261 | 1.1614 | 1.52 |
| 307 | HAL-01~mild | `{"bounds": [12, 24, 36], "m": [1, 0.5, 2, 1.5]}` | 0.533 | 1.0248 | 0.75 |
| 308 | HAL-01~extreme | `{"bounds": [12, 24, 36], "m": [1, 0, 4, 2.5]}` | 0.956 | 1.0449 | 1.4 |
| 309 | CMB-01~thr- | `{"dd_cheap": 0.35, "dd_deep": 0.55, "dd_warm": 0.15, "m": [3, 2, 0, 0.5], "mm_cheap": 0.9, "mm_deep": 0.72, "mm_hot": 2.16, "mm_warm": 1.44, "q": 0.16666666666666666, "sell": 0.1}` | -0.105 | 0.9952 | 1.08 |
| 310 | CMB-01~thr+ | `{"dd_cheap": 0.45, "dd_deep": 0.65, "dd_warm": 0.25, "m": [3, 2, 0, 0.5], "mm_cheap": 1.1, "mm_deep": 0.88, "mm_hot": 2.64, "mm_warm": 1.76, "q": 0.16666666666666666, "sell": 0.1}` | 0.01 | 1.0005 | 0.0 |
| 311 | CMB-01~sell5% | `{"dd_cheap": 0.4, "dd_deep": 0.6, "dd_warm": 0.2, "m": [3, 2, 0, 0.5], "mm_cheap": 1.0, "mm_deep": 0.8, "mm_hot": 2.4, "mm_warm": 1.6, "q": 0.16666666666666666, "sell": 0.05}` | -0.014 | 0.9993 | -0.0 |
| 312 | CMB-01~sell20% | `{"dd_cheap": 0.4, "dd_deep": 0.6, "dd_warm": 0.2, "m": [3, 2, 0, 0.5], "mm_cheap": 1.0, "mm_deep": 0.8, "mm_hot": 2.4, "mm_warm": 1.6, "q": 0.16666666666666666, "sell": 0.2}` | -0.014 | 0.9993 | -0.0 |

## Round 5 full-history look

- seq 313 2026-12-28T04:39:18+00:00 **VL-R5-FULL** registered. Result: `{"families": {"CMB": "FAIL", "DD": "INCONCLUSIVE", "HAL": "PASS", "MM": "FAIL"}, "status_counts": {"FAIL": 14, "INCONCLUSIVE": 14, "PASS": 2}}`

# Round 8: daily-profit research (2026-12-30)

Budget: configurations 28 / 30 in 3 / 4 families (CAR, IDS, SCP); sensitivity perturbations 12 / 12; full-history looks 1 / 1. Rules: entry **FREEZE-R8** (text: `research/r8_freeze.py`). Cumulative N = 443.

## Round 8 configurations (tier D from 2019-09-11, CONSERVATIVE; V and H from the same single run)

| seq | id | family | registered | params | active % of scope days | positive days % | 95 % CI | net % | per year % | day PF | worst day % | worst month % | max DD % | losing streak | V positive days % | V net % | H positive days % | H net % | rules E0 D1..D7 V1 | status | DSR | Holm p |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 369 | CAR-01 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": null, "coins": ["BTCUSDT"], "thr": 0.0}` | 100.0 | 74.1 | [71.5, 76.5] | 29.548 | 8.136 | 5.352 | -0.563 | -0.555 | -1.271 | 6 | 78.5 | 13.228 | 85.6 | 1.174 | YYY-YYY-Y | INCONCLUSIVE | 0.015 | 0.0 |
| 370 | CAR-02 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": null, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 100.0 | 61.5 | [58.7, 64.2] | 13.865 | 4.001 | 1.87 | -4.17 | -5.201 | -6.369 | 25 | 64.6 | 5.821 | 81.0 | 0.896 | YYY--Y--Y | INCONCLUSIVE | 0.0 | 0.3332 |
| 371 | CAR-03 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 7, "coins": ["BTCUSDT"], "thr": 0.0}` | 89.3 | 75.1 | [72.4, 77.6] | 21.267 | 5.999 | 2.76 | -0.572 | -0.698 | -1.735 | 8 | 80.2 | 8.542 | 85.6 | 1.199 | YYY--Y--Y | INCONCLUSIVE | 0.0 | 0.0001 |
| 372 | CAR-04 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 7, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 96.1 | 68.4 | [65.7, 71.0] | 19.749 | 5.597 | 3.124 | -0.481 | -0.599 | -1.479 | 9 | 69.1 | 2.869 | 74.1 | 0.356 | YYYY-Y--Y | INCONCLUSIVE | 0.0 | 0.0001 |
| 373 | CAR-05 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 3, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 96.9 | 64.8 | [62.0, 67.5] | 14.97 | 4.305 | 2.161 | -0.307 | -0.783 | -4.385 | 11 | 62.6 | -3.589 | 66.1 | -1.27 | YYYY-Y--- | FAIL | 0.0 | 0.0099 |
| 374 | CAR-06 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 30, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 95.6 | 72.7 | [70.1, 75.2] | 23.789 | 6.661 | 4.987 | -0.477 | -0.321 | -0.578 | 9 | 75.5 | 7.56 | 79.9 | 0.835 | YYYY-YY-Y | INCONCLUSIVE | 0.0 | 0.0 |
| 375 | CAR-07 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 7, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.05}` | 85.5 | 68.5 | [65.6, 71.3] | 18.03 | 5.136 | 3.028 | -0.494 | -0.459 | -2.331 | 8 | 66.8 | -1.723 | 52.5 | -2.562 | YYYY-Y--- | FAIL | 0.0 | 0.0004 |
| 376 | CAR-08 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 7, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.1}` | 65.4 | 72.4 | [69.2, 75.4] | 18.805 | 5.344 | 3.684 | -0.487 | -0.519 | -0.87 | 8 | 73.4 | 2.137 | 0.0 | -0.335 | YYYY-Y--Y | INCONCLUSIVE | 0.0 | 0.0002 |
| 377 | CAR-09 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 7, "coins": ["BTCUSDT"], "thr": 0.05}` | 71.4 | 76.9 | [74.0, 79.6] | 16.737 | 4.787 | 2.269 | -0.575 | -0.958 | -3.673 | 6 | 81.4 | -0.942 | 77.2 | -1.617 | YYYYYY--- | FAIL | 0.0 | 0.0063 |
| 378 | CAR-10 | CAR | 2026-12-30T09:19:21+00:00 | `{"L": 7, "coins": ["BTCUSDT", "ETHUSDT"], "thr": 0.0}` | 95.5 | 76.1 | [73.5, 78.5] | 27.192 | 7.538 | 3.691 | -0.633 | -0.631 | -1.896 | 11 | 81.4 | 8.839 | 83.9 | 0.789 | YYY--Y--Y | INCONCLUSIVE | 0.0 | 0.0 |
| 379 | IDS-01 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear", "entry_hour": 0, "stop_atr": 1.0}` | 100.0 | 44.8 | [41.0, 48.7] | -50.066 | -18.928 | 0.852 | -7.327 | -17.138 | -58.563 | 11 | 41.6 | -67.871 | 37.5 | -5.293 | Y-------- | FAIL | 0.0 | 1.0 |
| 380 | IDS-02 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "entry_hour": 0, "stop_atr": 1.0}` | 82.9 | 45.9 | [41.7, 50.2] | -32.611 | -11.242 | 0.875 | -4.839 | -12.663 | -38.286 | 8 | 41.2 | -57.824 | 39.0 | 9.602 | Y-------- | FAIL | 0.0 | 1.0 |
| 381 | IDS-03 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "entry_hour": 0, "stop_atr": 0.5, "tgt_R": 2.0}` | 82.9 | 43.6 | [39.4, 47.9] | -37.641 | -13.298 | 0.824 | -3.312 | -12.871 | -40.467 | 8 | 38.9 | -51.642 | 39.0 | 5.737 | Y-------- | FAIL | 0.0 | 1.0 |
| 382 | IDS-04 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "entry_hour": 0, "stop_atr": 1.0, "tgt_R": 1.0}` | 82.9 | 47.6 | [43.4, 51.9] | -29.566 | -10.049 | 0.882 | -4.839 | -12.185 | -35.728 | 6 | 41.6 | -58.365 | 40.3 | 3.605 | Y---Y---- | FAIL | 0.0 | 1.0 |
| 383 | IDS-05 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down_red", "entry_hour": 0, "stop_atr": 1.0}` | 53.1 | 41.5 | [36.3, 46.8] | -32.911 | -11.361 | 0.783 | -4.839 | -8.842 | -37.412 | 11 | 42.7 | -23.089 | 47.9 | 15.866 | Y-------- | FAIL | 0.0 | 1.0 |
| 384 | IDS-06 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down_green", "entry_hour": 0, "stop_atr": 1.0}` | 44.1 | 51.1 | [45.2, 56.9] | 0.922 | 0.278 | 1.026 | -3.108 | -8.099 | -15.021 | 5 | 39.2 | -44.727 | 35.7 | -5.352 | ----Y---- | FAIL | 0.0 | 1.0 |
| 385 | IDS-07 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down_dayneg", "entry_hour": 8, "stop_atr": 1.0}` | 51.7 | 41.4 | [36.2, 46.8] | -36.531 | -12.835 | 0.698 | -5.727 | -8.95 | -36.531 | 7 | 41.4 | -28.179 | 43.1 | 7.766 | Y---Y---- | FAIL | 0.0 | 1.0 |
| 386 | IDS-08 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down_daypos", "entry_hour": 8, "stop_atr": 1.0}` | 48.8 | 47.4 | [41.9, 53.0] | -11.813 | -3.727 | 0.884 | -4.027 | -3.577 | -17.773 | 5 | 39.7 | -46.077 | 35.7 | -6.749 | ----Y---- | FAIL | 0.0 | 1.0 |
| 387 | IDS-09 | IDS | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down_dayneg", "entry_hour": 13, "stop_atr": 1.0}` | 50.4 | 38.1 | [32.9, 43.5] | -42.409 | -15.357 | 0.583 | -5.422 | -10.412 | -45.629 | 12 | 38.4 | -31.95 | 36.0 | 3.115 | Y-------- | FAIL | 0.0 | 1.0 |
| 388 | IDS-10 | IDS | 2026-12-30T09:19:21+00:00 | `{"coins": ["BTCUSDT"], "cond": "bear_down", "entry_hour": 0, "stop_atr": 1.0}` | 76.7 | 44.6 | [40.3, 49.1] | -12.032 | -3.799 | 0.867 | -1.427 | -4.422 | -16.024 | 8 | 37.1 | -24.113 | 42.4 | 2.717 | Y-------- | FAIL | 0.0 | 1.0 |
| 389 | SCP-01 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "hold_days": 1, "stop_frac": 0.03, "tgt_frac": 0.005}` | 82.9 | 79.3 | [75.7, 82.6] | -32.165 | -11.065 | 0.407 | -2.042 | -6.411 | -32.93 | 3 | 67.0 | -54.684 | 71.4 | -9.68 | YY--Y---- | FAIL | 0.0 | 1.0 |
| 390 | SCP-02 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "hold_days": 1, "stop_frac": 0.05, "tgt_frac": 0.005}` | 82.9 | 83.6 | [80.1, 86.5] | -26.003 | -8.697 | 0.483 | -2.487 | -4.474 | -26.766 | 2 | 69.8 | -56.205 | 74.0 | -10.154 | YY--Y---- | FAIL | 0.0 | 1.0 |
| 391 | SCP-03 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "hold_days": 1, "stop_frac": 0.05, "tgt_frac": 0.01}` | 82.9 | 69.8 | [65.7, 73.6] | -24.427 | -8.114 | 0.746 | -5.039 | -4.978 | -27.049 | 3 | 57.9 | -57.073 | 64.9 | -0.858 | YY--Y---- | FAIL | 0.0 | 1.0 |
| 392 | SCP-04 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "hold_days": 5, "stop_frac": 0.05, "tgt_frac": 0.005}` | 83.0 | 80.9 | [77.3, 84.0] | -22.177 | -7.296 | 0.595 | -2.134 | -5.336 | -23.458 | 3 | 63.6 | -55.399 | 68.8 | -5.48 | YY--Y---- | FAIL | 0.0 | 1.0 |
| 393 | SCP-05 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "hold_days": 10, "stop_frac": 0.1, "tgt_frac": 0.005}` | 83.8 | 81.9 | [78.4, 84.9] | -10.171 | -3.189 | 0.851 | -3.207 | -3.894 | -13.527 | 6 | 59.4 | -57.591 | 70.0 | -6.764 | YY--Y---- | FAIL | 0.0 | 1.0 |
| 394 | SCP-06 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "hold_days": 10, "stop_frac": 0.1, "tgt_frac": 0.01}` | 84.3 | 67.3 | [63.3, 71.0] | -11.936 | -3.768 | 0.915 | -5.697 | -5.609 | -19.122 | 6 | 56.7 | -47.98 | 58.8 | -0.611 | YY--Y---- | FAIL | 0.0 | 1.0 |
| 395 | SCP-07 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "bear_down", "hold_days": 30, "stop_frac": 0.25, "tgt_frac": 0.005}` | 87.6 | 76.0 | [72.4, 79.2] | 0.541 | 0.163 | 1.018 | -3.966 | -3.744 | -11.189 | 6 | 54.3 | -47.178 | 60.6 | -6.366 | YY--Y-Y-- | FAIL | 0.0 | 1.0 |
| 396 | SCP-08 | SCP | 2026-12-30T09:19:21+00:00 | `{"cond": "none", "hold_days": 10, "stop_frac": 0.1, "tgt_frac": 0.005}` | 100.0 | 75.7 | [73.2, 78.1] | -64.149 | -26.652 | 0.629 | -4.816 | -13.672 | -66.384 | 9 | 59.0 | -89.622 | 59.2 | -24.685 | YY------- | FAIL | 0.0 | 1.0 |

## Round 8 sensitivity perturbations (never selectable, counted in N)

| seq | id | params | active days | positive days % | net % | day PF | worst day % | max DD % |
|---|---|---|---|---|---|---|---|---|
| 397 | CAR-04~L5 | `{"L": 5, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 1166 | 66.4 | 17.232 | 2.534 | -0.481 | -2.873 |
| 398 | CAR-04~L10 | `{"L": 10, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 1164 | 69.7 | 20.663 | 3.551 | -0.481 | -0.916 |
| 399 | CAR-04~band15 | `{"L": 7, "band": 0.15, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 1161 | 68.0 | 18.107 | 2.901 | -0.482 | -1.649 |
| 400 | CAR-04~band35 | `{"L": 7, "band": 0.35, "coins": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"], "thr": 0.0}` | 1161 | 69.3 | 20.74 | 3.25 | -0.492 | -1.424 |
| 401 | IDS-02~atr075 | `{"cond": "bear_down", "entry_hour": 0, "stop_atr": 0.75}` | 523 | 44.7 | -33.103 | 0.869 | -4.295 | -40.639 |
| 402 | IDS-02~atr150 | `{"cond": "bear_down", "entry_hour": 0, "stop_atr": 1.5}` | 523 | 47.0 | -29.048 | 0.895 | -6.051 | -37.093 |
| 403 | IDS-02~reg80 | `{"cond": "bear_down", "entry_hour": 0, "regime": 80, "stop_atr": 1.0}` | 526 | 45.4 | -34.44 | 0.866 | -4.839 | -39.961 |
| 404 | IDS-02~reg120 | `{"cond": "bear_down", "entry_hour": 0, "regime": 120, "stop_atr": 1.0}` | 519 | 46.1 | -32.27 | 0.876 | -4.839 | -38.327 |
| 405 | SCP-04~tgt04 | `{"cond": "bear_down", "hold_days": 5, "stop_frac": 0.05, "tgt_frac": 0.004}` | 527 | 82.7 | -25.838 | 0.419 | -2.105 | -26.344 |
| 406 | SCP-04~tgt06 | `{"cond": "bear_down", "hold_days": 5, "stop_frac": 0.05, "tgt_frac": 0.006}` | 528 | 79.2 | -19.204 | 0.708 | -2.29 | -22.017 |
| 407 | SCP-04~stop4 | `{"cond": "bear_down", "hold_days": 5, "stop_frac": 0.04, "tgt_frac": 0.005}` | 528 | 79.5 | -27.633 | 0.509 | -1.911 | -28.916 |
| 408 | SCP-04~stop6 | `{"cond": "bear_down", "hold_days": 5, "stop_frac": 0.06, "tgt_frac": 0.005}` | 532 | 81.4 | -19.541 | 0.659 | -2.501 | -21.253 |

## Round 8 full-history look

- seq 409 2026-12-30T09:19:21+00:00 **VL-R8-FULL** registered. Result: `{"N_cumulative": 443, "every_day_positive": [], "families": {"CAR": "INCONCLUSIVE", "IDS": "FAIL", "SCP": "FAIL"}, "pass": []}`
