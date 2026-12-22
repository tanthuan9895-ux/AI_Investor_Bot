# Overfitting and Robustness Report (Phase 7)

Date 2026-12-22. Tier **D only** (the validation look is in `EXPERIMENT_RESULTS.md`). Code `research/robust.py`,
output `research/results/robust_results.json`; inputs from `research/run_dev.py`
(`dev_results.json`, `dev_returns.csv`). CONSERVATIVE costs unless stated. Seeds: bootstrap 7, random baselines
1000 + i.

## 1. Multiple-testing position

- Cumulative trials N = 308 (274 prior + 34 in this program). Expected best z-score of 308 pure-noise trials: 2.9.
- Feature level: 40 tests, 15 rejected at a 10 % false-discovery rate (1-2 expected false).
- Strategy level, stand-alone: 15 of 34 configurations have t >= 3 on D. Eight of them are the BRD family, which is
  v12's own trend bet (correlation 0.78-0.90 with v12).
- Strategy level, **as add-on to v12** (the owner's question): 24 of 34 have a positive Sharpe difference; **none**
  has P(no gain) < 0.05. The smallest raw p-value among all 34 is 0.058 (TOM-08). After Holm adjustment over the four
  family-best configurations the p-values are 0.47 to 0.65.

| Family-best | Add-on dSharpe on D | 95 % interval | Raw P(no gain) | Holm |
|---|---|---|---|---|
| TOM-10 | +0.056 | [-0.177, +0.281] | 0.327 | 0.654 |
| CSMN-02 | +0.113 | [-0.125, +0.374] | 0.163 | 0.488 |
| SHK-04 | +0.112 | [-0.075, +0.300] | 0.118 | 0.472 |
| BRD-01 | -0.032 | [-0.216, +0.168] | 0.654 | 0.654 |

v12 alone has a Sharpe of 1.90 on D. A sleeve with a Sharpe of 1.3-1.7 and a correlation of 0.3-0.45 can raise it by
about 0.1 at most; 5.4 years cannot resolve a difference of that size.

## 2. White's Reality Check (all 34 configurations)

| Test | Best configuration | p |
|---|---|---|
| Stand-alone mean daily return against cash | BRD-01 | 0.0016 |
| Add-on: mean daily return of (v12 + candidate) against v12 | BRD-01 | 0.0016 |

Both reject, and both are driven by BRD-01, the configuration that simply holds more of the same trend exposure
(combined CAGR 121.5 % against 73.4 %, with a max drawdown of -46.0 % against -29.2 %). The Reality Check compares
**mean returns**, so in a development period that rose it rewards any extra long exposure. It shows that being
longer in D made more money; it does not show a risk-adjusted improvement. On the Sharpe scale (section 1) BRD-01
is the only family-best that makes v12 *worse*. The same holds for the paired test on mean log returns: P(no gain)
0.002 (BRD-01), 0.004 (SHK-04), 0.031 (CSMN-02), 0.071 (TOM-10) - more exposure, more return, more drawdown.

## 3. Deflated Sharpe ratio (stand-alone, daily returns, N = 308)

| Family-best | Sharpe | 95 % bootstrap interval | DSR, variance of this program's trials (SR0 = 1.17) | DSR, round-2 threshold (SR0 = 2.03) |
|---|---|---|---|---|
| TOM-10 | 1.48 | [0.63, 2.29] | 0.77 | 0.09 |
| CSMN-02 | 1.68 | [0.51, 2.76] | 0.83 | 0.25 |
| SHK-04 | 1.34 | [0.41, 2.21] | 0.66 | 0.05 |
| BRD-01 | 1.83 | [0.96, 2.70] | 0.95 | 0.31 |

The first DSR column uses only the 34 trials of this program to estimate the spread of Sharpe ratios; the second
uses the threshold computed in round 2 from the earlier 264 trials. Under either, no new (non-trend) candidate
reaches 0.95. By the deflated Sharpe ratio nothing here is established.

## 4. Probability of backtest overfitting (CSCV, 6 blocks, 20 splits, 30-day purge and embargo)

| Grid | Configurations | PBO | Median out-of-sample Sharpe of the in-sample best |
|---|---|---|---|
| TOM | 10 | 0.85 | 1.37 |
| CSMN | 8 | 0.85 | 0.66 |
| SHK | 8 | 0.65 | 0.92 |
| BRD | 8 | 0.90 | 1.60 |
| all 34 | 34 | 0.80 | 1.11 |

Rule 4 requires PBO < 0.2. **Every family fails it.** Reading: inside each grid the configuration that looks best
on half of the blocks is usually below the grid median on the other half. For TOM and BRD the grid members are close
substitutes (out-of-sample Sharpe of the pick is still high), so the high PBO says "the choice of parameters is
noise", not "the family loses money". For CSMN and SHK it also means a real loss of performance (1.68 -> 0.66,
1.34 -> 0.92). Either way, the *selected* parameter set carries no information beyond its family.

## 5. Parameter surfaces (plateau check)

All 34 configurations are net positive at CONSERVATIVE and at stress costs.

| Family | Sharpe min / median / max | Add-on dSharpe > 0 | Comment |
|---|---|---|---|
| TOM | 1.14 / 1.30 / 1.48 | 10 of 10 | flat surface; widening the window to 5 days into the month does not hurt |
| CSMN | 0.29 / 1.07 / 1.68 | 4 of 8 | k = 2 good, k = 1 poor; 3-day rebalancing poor: a ridge, not a plateau |
| SHK | 0.38 / 0.91 / 1.34 | 8 of 8 | z = 2.0 clearly better than 2.5; the 5-day hold needs the stop (0.78 without, 1.34 with) |
| BRD | 1.38 / 1.60 / 1.83 | 2 of 8 | all profitable, none improves v12 |

## 6. Random-entry baseline (rule 3)

300 random twins per family-best: same number of entries per coin, same holding times, same sizing, stops and
costs, random timing (CSMN: random coins in the long and short slots, same persistence).

| Family-best | Candidate Sharpe | Random mean | Random 95th pct | Candidate percentile | As add-on: candidate dSharpe / random mean / random 95th pct / percentile |
|---|---|---|---|---|---|
| TOM-10 | 1.48 | 0.26 | 0.92 | 100.0 | +0.056 / -0.118 / -0.003 / 99.3 |
| CSMN-02 | 1.68 | -0.07 | 1.04 | 100.0 | +0.113 / -0.093 / +0.067 / 98.0 |
| SHK-04 | 1.34 | 0.27 | 0.80 | 99.7 | +0.112 / -0.054 / +0.030 / 100.0 |
| BRD-01 | 1.83 | 0.78 | 1.30 | 99.7 | -0.032 / -0.227 / -0.043 / 95.3 |

All four beat the registered baseline. Two qualifications:

1. **TOM-10's gate does part of the work.** TOM-10 trades only while BTC is above its SMA100. Against random
   windows placed *inside the same regime* (extra diagnostic, seeds 5000 + i) the candidate is at the 89.7th
   percentile (random mean Sharpe 1.04, 95th percentile 1.59). The calendar adds little to "be long in a bull
   regime for a week". The ungated TOM-05 has almost the same Sharpe (1.47), so the calendar effect itself exists
   in D; the gate just hides how ordinary it is in a bull market.
2. Random long sleeves added to v12 *lower* its Sharpe on average (-0.05 to -0.23): extra unconditional long
   exposure is harmful, which is why a small positive add-on difference still ranks high. Ranking high against
   random sleeves is weaker evidence than a significant paired test.

## 7. Costs and execution delay (rule 6 and the shift test)

| Family-best | Net % zero / normal / cons / stress | Sharpe at stress | +1 h delay net % (Sharpe) | +24 h delay net % (Sharpe) |
|---|---|---|---|---|
| TOM-10 | 147.8 / 137.2 / 131.6 / 124.0 | 1.42 | 111.6 (1.31) | 148.7 (1.52) |
| CSMN-02 | 139.5 / 124.3 / 114.5 / 103.0 | 1.56 | 119.6 (1.75) | 121.5 (1.77) |
| SHK-04 | 103.4 / 92.0 / 86.4 / 78.4 | 1.24 | 76.9 (1.24) | 56.8 (0.98) |
| BRD-01 | 2,059 / 1,910 / 1,850 / 1,753 | 1.80 | 2,006 (1.88) | 1,736 (1.80) |

All pass rule 6. Costs are not what decides these low-turnover daily rules (cost drag 1.3-3.8 % of equity a year).

Shift test over all 34 configurations: a 24-hour delay improved the net result in 14 of 34 (median change
-7.7 percentage points), a 1-hour delay in 13 of 34 (median -3.0). No systematic gain from lagging the signals,
so no sign of look-ahead. The individual patterns are informative:
- SHK-04 loses a third of its profit when entered a day late: its edge sits in the first day after the shock, as
  the hypothesis says.
- TOM-10 and CSMN-02 are *indifferent* to a one-day shift (TOM-10 even improves). For a calendar rule that is a
  warning: an effect tied to specific days should weaken when the days are shifted. It behaves like generic
  exposure, not like a dated flow.

## 8. Stability by year and coin (rule 5), concentration (rule 7)

| Family-best | Yearly net % (2017 .. 2022) | Positive years | Contribution by coin, % of equity (BTC / ETH / SOL / BNB) | Largest trade share | Largest month share |
|---|---|---|---|---|---|
| TOM-10 | 1.2 / 0.4 / 13.8 / 13.4 / 73.4 / 1.8 | 6/6 | 19.9 / 27.3 / 16.6 / 23.5 | 0.08 | 0.14 |
| CSMN-02 | - / - / - / 11.8 / 81.2 / 5.9 | 3/3 | -7.4 / 10.6 / 48.2 / 28.9 | **0.30** | **0.43** |
| SHK-04 | 16.1 / -9.1 / 32.6 / 5.5 / 29.4 / -2.4 | 4/6 | 6.6 / 21.2 / 8.2 / 28.5 | 0.10 | 0.24 |
| BRD-01 | 32.5 / 19.8 / 52.1 / 47.7 / 565.7 / -17.8 | 5/6 | 61.7 / 70.2 / 68.7 / 125.2 | **0.40** | 0.21 |

- TOM-10: 73 of its 132 % comes from 2021; the other five years together add about 33 %.
- CSMN-02 fails rule 7: one position is 30 % of all trade profit and one month 43 % of the log return. Its long leg
  made +98.5 % of equity and its **short leg lost 18.2 %** (funding received +5.6 %): in D it was a long-alt bet
  (SOL and BNB in 2021) with a costly hedge, not a neutral spread.
- BRD-01 fails rule 7 (one trade is 40 % of trade profit).
- SHK-04 passes both; the month share (0.24) is just inside the limit.

## 9. Rule table (development)

| Rule | TOM-10 | CSMN-02 | SHK-04 | BRD-01 |
|---|---|---|---|---|
| 1a stand-alone net > 0 and t >= 3 | pass (3.43) | fail (2.85) | pass (3.10) | pass (4.25) |
| 1b add-on paired test, Holm p < 0.05 | **fail** (0.65) | **fail** (0.49) | **fail** (0.47) | **fail** (0.65) |
| 2 sample (>= 100 trades) | pass (127) | pass (252; only 3 calendar years) | pass (165) | pass (184) |
| 3 above 95th pct of random entries | pass | pass | pass | pass |
| 4 neighbours profitable and PBO < 0.2 | **fail** (PBO 0.85) | **fail** (0.85) | **fail** (0.65) | **fail** (0.90) |
| 5 majority of years, >= 3 coins positive | pass | pass | pass | pass |
| 6 stress costs and delay | pass | pass | pass | pass |
| 7 concentration <= 25 % | pass | **fail** | pass | **fail** |
| Eligible for the validation look (net > 0, add-on dSharpe > 0, rules 2, 3, 6) | yes | yes | yes | no (dSharpe < 0) |

No configuration satisfies all development rules. By the frozen shortlist rule three family-bests were still
eligible for the single validation look, with the status capped at INCONCLUSIVE.

## 10. What the robustness work says

1. Nothing new improves v12 on a risk-adjusted basis in D at a level distinguishable from noise.
2. The stand-alone results are positive and survive costs, delays and random-entry baselines, but every selected
   parameter set is a noisy pick (PBO 0.65-0.90) and the deflated Sharpe ratios are below 0.95.
3. BRD is v12 with more exposure and a deeper drawdown; it is redundant.
4. CSMN is concentrated in one bull year and its short leg loses.
5. TOM looks like regime exposure with a calendar label.
6. SHK is the only family whose behaviour matches its hypothesis (edge decays with delay, needs the stop,
   spread over years and coins). It is also the weakest stand-alone performer.
