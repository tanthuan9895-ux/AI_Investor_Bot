# Market Behaviour Analysis (Phase 1)

Date 2026-12-22. Tier **D only** (first bar .. 2022-12-31), snapshot manifest `82729b3d…65cd`.
Code: `research/descriptive.py` (descriptive statistics) and `research/features.py` (the registered conditional-return
tests T01-T40; full table in `FEATURE_DISCOVERY_REPORT.md`). Every number below was produced by those scripts
(`research/results/descriptive.json`, `research/results/feature_tests.json`).

Reading rule: statements about *what predicts returns* come only from the 40 pre-registered tests and carry their
t-statistic. Everything else here is description, not evidence of an edge. All results are in-sample on a period
that earlier research rounds had already mined.

## 1. Return distributions

| Coin | Daily bars | Ann. vol (1d) | Skew | Excess kurtosis | Median abs daily move | Worst / best day | Max drawdown in D |
|---|---|---|---|---|---|---|---|
| BTC | 1,962 | 79 % | -1.03 | 13.6 | 176 bps | -39.5 % / +22.5 % | -83.2 % |
| ETH | 1,962 | 101 % | -1.01 | 10.6 | 249 bps | -44.6 % / +26.3 % | -94.0 % |
| SOL | 872 | 149 % | -0.36 | 6.0 | 378 bps | -42.2 % / +45.9 % | -96.3 % |
| BNB | 1,881 | 115 % | +0.27 | 15.4 | 253 bps | -44.1 % / +70.3 % | -80.0 % |

Median absolute 4h move: BTC 60 bps, ETH 84, BNB 92, SOL 154. A spot round trip at CONSERVATIVE costs is 41 bps.

Returns are fat-tailed and concentrated. The ten best days account for 114 % (BTC), 138 % (ETH), 242 % (SOL) and 67 %
(BNB) of the whole period's log return: without them the buy-and-hold return of BTC, ETH and SOL in D is negative.
Any long rule that is out of the market on a few such days loses most of the return; any rule that looks good may
owe it to a few days.

Calendar-year returns (close to close): BTC +220 / -73 / +94 / +302 / +60 / -64 % (2017-2022); ETH +143 / -82 / -2 /
+470 / +399 / -67; BNB +443 / -28 / +124 / +172 / +1,269 / -52; SOL -54 (2020 part) / +11,178 / -94. D contains two
bull phases (2017, 2020-21) and two bear phases (2018, 2022). That is the whole sample of "cycles".

## 2. Volatility clustering

Autocorrelation of absolute returns: daily lag 1 = 0.13-0.29, lag 5 = 0.08-0.19, lag 20 = 0.01-0.11; 4h lag 1 =
0.24-0.33, lag 20 = 0.14-0.23. The correlation between the realised 7-day sigma and the next 7 days' sigma is
0.29-0.46. Volatility is predictable; that supports volatility-scaled sizing (already used by v12) but says nothing
about direction: the registered test of the volatility ratio against forward returns (T12) is not significant
(t = 1.05).

## 3. Trend and momentum

- 30-day momentum predicts the next 7 days (T01, t = 2.12), 90-day momentum does not reach significance (T02, 1.52),
  distance from SMA50 is borderline (T03, 1.92, not rejected after FDR).
- Trend *quality* is stronger than trend length: the signed 30-day efficiency ratio (T40) has t = 3.19, the same
  sign in 6/6 years and 4/4 coins.
- Market-wide breadth (share of coins above their SMA50, T26) is the strongest positive feature: t = 3.46, 6/6
  years. Top quintile +455 bps over the next 7 days against -78 bps in the bottom quintile.
- The mirror image, BTC below its SMA100 (T38), has t = -3.62: -149 bps per 7 days in that state against +347 bps
  outside it. This is the regime variable the RS-1 short book already uses.
- At 4h, 7-day momentum does not predict the next day (T04, t = 0.62).

All of this is the same phenomenon v12 already trades (daily trend, long side). It is real in D, it is known, and it
is not new information.

## 4. Mean reversion and reversal

- Short-horizon reversal exists and is statistically the cleanest effect in the data: 4h bar return against the next
  4h bar (T07) t = -3.98, 6/6 years, 4/4 coins; 1-day return measured on 4h bars against the next day (T05)
  t = -2.56; daily return against the next day (T06) t = -2.15.
- It is far too small to trade: after a bottom-quintile 4h bar the next bar averages +13.8 bps, after a top-quintile
  bar -0.8 bps; at 1d the spread is 55 bps against 9 bps. The round-trip cost is 41 bps. This agrees with the
  earlier negative mean-reversion results (round 1 family F4, the in-app PULLBACK engine).
- Three-day returns do not revert (T08, t = +0.56). Large one-day drops do not bounce (T09, t = -0.19, 217 events,
  -15 bps against +41 bps). Large one-day rises continue (T10, t = 2.26: +230 bps over three days against +33 bps).

## 5. Breakouts, failed breakouts, pullbacks

- A close above the prior 20-day high is followed by +468 bps over 7 days against +63 bps otherwise (T14, t = 2.93,
  6/6 years). The 4h version (30-bar high, T16) has t = 2.34 but only +70 bps per day against +11 bps.
- Breakdowns below the 20-day low lean negative but are not significant (T15, t = -1.19).
- Failed breakouts carry no information (T17, t = 0.14). Bear-market rallies carry none either (T20, t = 0.01).
- Pullbacks inside an uptrend lean positive without significance: daily (T18) t = 1.41; 4h RSI < 30 while the daily
  close is above SMA50 (T19) t = 1.83, 6/6 years, +110 bps per day against +10 bps, 350 events. T19 did not
  survive the false-discovery control (adjusted p = 0.149) and is not carried forward.

## 6. Cross-asset relations

Daily return correlations on the common sample (2020-08 onward within D): BTC-ETH 0.81, BTC-BNB 0.66, BTC-SOL 0.51,
ETH-SOL 0.62, ETH-BNB 0.69, SOL-BNB 0.57. Average pairwise correlation by year: 0.64 (2020), 0.59 (2021), 0.83 (2022):
correlation rises in the bear market, when diversification is needed most.

- Lead-lag at 4h (T21): alts catch up with BTC's last bar, t = 2.36, but the difference is 9 bps against 4 bps.
  Not tradable.
- Cross-sectional strength over 7 days *persists* (T23, t = +2.43; the registered hypothesis was reversal and it was
  wrong): the strongest coin beats the cross-section by 125 bps over the next week, the weakest lags by 141 bps,
  same sign in 6/6 years and 4/4 coins. The 30-day version is weaker (T22, t = 1.69).
- Alt returns that are not explained by BTC over 5 days also persist (T25, t = +2.26, again opposite to the
  hypothesised reversal).
- ETH/BTC ratio trend (T24): t = 1.29, unstable across years.

## 7. Cross-timeframe relations

A 4h move that agrees with the daily trend continues slightly (T27, t = 1.92, not rejected). The daily trend
conditions the 4h pullback (T19, above). Neither is strong enough alone.

## 8. Volume, funding, basis, taker flow

None is significant: volume-confirmed moves (T28, t = -1.50), capitulation volume (T29, 1.58), perp taker-buy
imbalance (T30, 1.23, unstable), funding level (T31, 0.60), funding z-score (T32, 0.93), basis (T33, 1.06),
cross-sectional funding (T34, -0.41). Funding and basis have only 3.3 years of history in D. The hypothesised
"crowded longs fade" sign was wrong in all three funding/basis tests (high funding went with *higher* returns in
2020-21), which matches the weak funding results of research round 1.

## 9. Calendar

- Weekend days are not different (T35, t = 0.48).
- The 20:00-24:00 UTC bar earns +12.3 bps against +0.1 bps for the other five bars (T36, t = 3.14, 6/6 years). It is
  real in D and smaller than one side of costs. It could matter for *execution timing*, not as a strategy.
- Turn of month (T37): the last two and first three days of a month earn +75.7 bps per day against +0.9 bps for
  all other days, t = 2.87, 5/6 years, 4/4 coins. 1,089 coin-days. This is new to the project and large relative to
  costs. It is also the kind of calendar pattern that data mining produces easily; see the experiments.

## 10. Per-coin differences

All four coins share the sign of almost every surviving feature (see "coins same sign" in the feature table). The
differences are in scale: SOL has twice BTC's volatility and only 2.4 years of history in D, none of it from the
2018 bear market; BNB's 2017-18 history is illiquid (`DATA_QUALITY_REPORT.md` section 8). Days above the own SMA50:
BTC 48.5 %, ETH 50.1 %, SOL 43.7 %, BNB 52.7 %. Nothing found justifies coin-specific rules, and with an effective
1.4 independent assets there is no power to estimate them.

## 11. What this means for the search

1. The strong effects are trend, breadth and regime. v12 already holds them.
2. The clean new effects (4h reversal, the 20:00 UTC bar, lead-lag) are below costs.
3. The candidates that are both new and larger than costs are: turn of month, cross-sectional persistence
   (market-neutral), up-shock continuation, and a breadth/trend-quality overlay. These four became the families in
   `STRATEGY_HYPOTHESES.md`.
