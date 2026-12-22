# Feature Discovery Report (Phase 3)

Date 2026-12-22. Tier **D only**. Code `research/features.py`; results `research/results/feature_tests.json`;
registry entries T01-T40 (pre-registered before the run, results appended after it).

## 1. Method (frozen in registry entry FREEZE-1 before the run)

- 40 tests, the whole feature budget, registered in one batch with feature, timeframe, horizon and hypothesised sign.
- Features use closed bars only. Forward return = log return from the **next bar's open** to the open `h` bars
  later (what a rule deciding at the close could actually capture before costs).
- Statistic: per coin, the feature is standardised and the forward return is winsorised at 1 %/99 % and demeaned;
  the product is averaged across coins per bar; the mean of that series is tested with a Newey-West t-statistic
  (lag = 1.5 h). Cross-sectional tests use returns relative to the cross-coin mean. Two-sided p-values.
- The first 7 days of each coin are dropped (listing-week bars). Funding, basis and taker-flow features exist from
  2019-09 at the earliest.
- Multiple testing: Benjamini-Hochberg at 10 % over all 40. "Stable" = same sign as the pooled estimate in a majority
  of calendar years and of coins. A feature **survives** only if it is rejected by BH and stable.
- The standardisation uses full-D means, which is fine for a significance test and is not a tradable rule.

## 2. Results

| ID | TF | h (bars) | Feature | t (NW) | p | BH p | FDR 10 % | Sign as hypothesised | Years same sign | Coins same sign | Forward return, bps (h bars) | Survives |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| T01 | 1d | 7 | momentum: 30-day log return | 2.12 | 0.0336 | 0.090 | reject | yes | 4/6 | 4/4 | top 20 % 466.5 vs bottom 20 % -52.8 | **yes** |
| T02 | 1d | 7 | momentum: 90-day log return | 1.52 | 0.1289 | 0.214 | - | yes | 4/6 | 4/4 | top 20 % 371.2 vs bottom 20 % 91.9 | no |
| T03 | 1d | 7 | trend: close / SMA50 - 1 | 1.92 | 0.0552 | 0.130 | - | yes | 4/6 | 4/4 | top 20 % 450.4 vs bottom 20 % -2.5 | no |
| T04 | 4h | 6 | momentum 4h: 42-bar (7 d) log return | 0.62 | 0.5365 | 0.642 | - | yes | 4/6 | 3/4 | top 20 % 63.8 vs bottom 20 % -5.9 | no |
| T05 | 4h | 6 | momentum 4h: 6-bar (1 d) log return | -2.56 | 0.0105 | 0.053 | reject | **no** | 6/6 | 4/4 | top 20 % 22.4 vs bottom 20 % 47.4 | **yes** |
| T06 | 1d | 1 | reversal: 1-day log return | -2.15 | 0.0319 | 0.090 | reject | yes | 5/6 | 4/4 | top 20 % 9.2 vs bottom 20 % 55.0 | **yes** |
| T07 | 4h | 1 | reversal 4h: 1-bar log return | -3.98 | 0.0001 | 0.003 | reject | yes | 6/6 | 4/4 | top 20 % -0.8 vs bottom 20 % 13.8 | **yes** |
| T08 | 1d | 3 | reversal: 3-day log return | 0.56 | 0.5748 | 0.657 | - | **no** | 4/6 | 3/4 | top 20 % 149.3 vs bottom 20 % 7.1 | no |
| T09 | 1d | 3 | down-shock: 1-day return < -2 sigma30 (event), bounce | -0.19 | 0.8477 | 0.892 | - | **no** | 2/6 | 3/4 | event -14.6 vs other 40.8 (n=217) | no |
| T10 | 1d | 3 | up-shock: 1-day return > +2 sigma30 (event), continuation | 2.26 | 0.0236 | 0.074 | reject | yes | 4/6 | 4/4 | event 229.5 vs other 32.7 (n=209) | **yes** |
| T11 | 4h | 6 | down-shock 4h: bar return < -2.5 sigma(180 bars) (event), bounce | 1.74 | 0.0827 | 0.174 | - | yes | 5/6 | 4/4 | event 106.6 vs other 18.1 (n=574) | no |
| T12 | 1d | 7 | volatility ratio sigma7 / sigma90 | 1.05 | 0.2937 | 0.379 | - | **no** | 5/6 | 3/4 | top 20 % 151.4 vs bottom 20 % 58.9 | no |
| T13 | 1d | 7 | range compression (7-d range < 0.6 x its 180-d median) x sign(close - SMA50) | 1.50 | 0.1331 | 0.214 | - | yes | 3/5 | 3/4 | top 20 % -19.4 vs bottom 20 % -228.3 | no |
| T14 | 1d | 7 | breakout: close > highest high of prior 20 days (event) | 2.93 | 0.0034 | 0.023 | reject | yes | 6/6 | 4/4 | event 468.4 vs other 63.2 (n=467) | **yes** |
| T15 | 1d | 7 | breakdown: close < lowest low of prior 20 days (event) | -1.19 | 0.2352 | 0.324 | - | yes | 4/6 | 4/4 | event -112.1 vs other 99.9 (n=244) | no |
| T16 | 4h | 6 | breakout 4h: close > highest high of prior 30 bars (event) | 2.34 | 0.0192 | 0.070 | reject | yes | 5/6 | 3/4 | event 70.5 vs other 10.8 (n=1835) | **yes** |
| T17 | 1d | 5 | failed breakout: 20-d breakout in the last 3 days and close back below the pre-breakout high (event) | 0.14 | 0.8920 | 0.915 | - | **no** | 3/6 | 2/4 | event 62.7 vs other 67.3 (n=252) | no |
| T18 | 1d | 5 | pullback in uptrend: close > SMA100 and 3-d return < -1 sigma (event) | 1.41 | 0.1586 | 0.244 | - | yes | 4/6 | 4/4 | event 119.8 vs other 47.2 (n=247) | no |
| T19 | 4h | 6 | cross-timeframe pullback: last daily close > SMA50(1d) and RSI14(4h) < 30 (event) | 1.83 | 0.0671 | 0.149 | - | yes | 6/6 | 3/4 | event 109.8 vs other 10.2 (n=350) | no |
| T20 | 1d | 5 | bear rally: close < SMA100 and 3-d return > +1 sigma (event) | 0.01 | 0.9879 | 0.988 | - | **no** | 3/6 | 2/4 | event 65.7 vs other 49.3 (n=260) | no |
| T21 | 4h | 1 | lead-lag 4h: BTC 1-bar return minus own 1-bar return (alts catch up) | 2.36 | 0.0183 | 0.070 | reject | yes | 5/6 | 3/3 | top 20 % 8.9 vs bottom 20 % 4.1 | **yes** |
| T22 | 1d | 7 | cross-sectional momentum: 30-d return minus cross-coin mean -> relative return | 1.69 | 0.0919 | 0.184 | - | yes | 6/6 | 4/4 | top 20 % 107.0 vs bottom 20 % -127.6 | no |
| T23 | 1d | 7 | cross-sectional reversal: 7-d return minus cross-coin mean -> relative return | 2.43 | 0.0151 | 0.067 | reject | **no** | 6/6 | 4/4 | top 20 % 124.6 vs bottom 20 % -141.2 | **yes** |
| T24 | 1d | 7 | ETH/BTC ratio vs its SMA50 -> ETH minus BTC forward return | 1.29 | 0.1964 | 0.291 | - | yes | 3/6 | 1/1 | top 20 % 227.7 vs bottom 20 % -84.9 | no |
| T25 | 1d | 5 | residual reversal: alt 5-d return minus beta90 x BTC 5-d return -> alt minus BTC forward return | 2.26 | 0.0240 | 0.074 | reject | **no** | 6/6 | 3/3 | top 20 % 242.8 vs bottom 20 % -2.2 | **yes** |
| T26 | 1d | 7 | breadth: fraction of listed coins above SMA50 (market level) | 3.46 | 0.0005 | 0.007 | reject | yes | 6/6 | 4/4 | top 20 % 455.4 vs bottom 20 % -78.0 | **yes** |
| T27 | 4h | 6 | cross-timeframe agreement: sign(6-bar return) where it agrees with the daily SMA50 trend, else 0 | 1.92 | 0.0549 | 0.130 | - | yes | 6/6 | 4/4 | top 20 % 42.1 vs bottom 20 % -4.1 | no |
| T28 | 1d | 3 | volume-confirmed move: sign(1-d return) x clip(volume / 20-d mean - 1, -1, 3) | -1.50 | 0.1335 | 0.214 | - | **no** | 5/6 | 4/4 | top 20 % 24.0 vs bottom 20 % 60.0 | no |
| T29 | 1d | 3 | capitulation volume: down day with volume > 2 x 20-d mean (event) | 1.58 | 0.1147 | 0.214 | - | yes | 5/6 | 4/4 | event 167.1 vs other 34.2 (n=171) | no |
| T30 | 4h | 6 | perp taker-buy imbalance: 6-bar mean of taker-buy share - 0.5 (perp era) | 1.23 | 0.2181 | 0.312 | - | yes | 2/4 | 3/4 | top 20 % 38.5 vs bottom 20 % 21.8 | no |
| T31 | 1d | 7 | funding level: mean of the last 9 published funding rates | 0.60 | 0.5458 | 0.642 | - | **no** | 3/4 | 3/4 | top 20 % 357.1 vs bottom 20 % 148.5 | no |
| T32 | 1d | 7 | funding z-score: 9-event mean vs its own trailing 90-day mean and std | 0.93 | 0.3501 | 0.438 | - | **no** | 2/4 | 3/4 | top 20 % 346.3 vs bottom 20 % 205.5 | no |
| T33 | 1d | 7 | basis: 3-day mean of perp close / spot close - 1 | 1.06 | 0.2878 | 0.379 | - | **no** | 3/4 | 3/4 | top 20 % 255.5 vs bottom 20 % 96.6 | no |
| T34 | 1d | 7 | cross-sectional funding: 9-event mean minus cross-coin mean -> relative return | -0.41 | 0.6806 | 0.736 | - | yes | 1/3 | 2/4 | top 20 % -29.4 vs bottom 20 % 7.9 | no |
| T35 | 1d | 1 | calendar: next day is Saturday or Sunday (event) | 0.48 | 0.6313 | 0.701 | - | **no** | 4/6 | 2/4 | event 23.3 vs other 9.1 (n=1896) | no |
| T36 | 4h | 1 | calendar 4h: next bar is the 20:00-24:00 UTC bar (event) | 3.14 | 0.0017 | 0.013 | reject | yes | 6/6 | 3/4 | event 12.3 vs other 0.1 (n=6644) | **yes** |
| T37 | 1d | 1 | calendar: next day is one of the last 2 or first 3 days of a month (event) | 2.87 | 0.0040 | 0.023 | reject | yes | 5/6 | 4/4 | event 75.7 vs other 0.9 (n=1089) | **yes** |
| T38 | 1d | 7 | regime: BTC close <= SMA100 (market level, event) | -3.62 | 0.0003 | 0.006 | reject | yes | 6/6 | 4/4 | event -149.4 vs other 346.7 (n=3408) | **yes** |
| T39 | 1d | 30 | drawdown depth: close / 365-d high - 1 (deeper = lower forward return) | 1.52 | 0.1275 | 0.214 | - | yes | 4/5 | 4/4 | top 20 % 1516.1 vs bottom 20 % 128.1 | no |
| T40 | 1d | 7 | trend quality: 30-d efficiency ratio x sign(30-d return) | 3.19 | 0.0014 | 0.013 | reject | yes | 6/6 | 4/4 | top 20 % 473.2 vs bottom 20 % -110.6 | **yes** |

15 of 40 tests are rejected at a 10 % false-discovery rate, and all 15 are stable. With a 10 % FDR about 1-2 of the
15 are expected to be false. Three of the 15 have the opposite sign to the registered hypothesis (T05, T23, T25): they are reported as found, and their two-sided p-values already pay for
not knowing the sign.

## 3. Economic size against costs

A spot round trip costs 41 bps at CONSERVATIVE (20.5 bps per side); a spot-long / perp-short pair costs 72 bps.

| Feature | Gross effect | Verdict |
|---|---|---|
| T07 4h reversal | 14.6 bps spread per 4h bar | below costs; not carried forward |
| T05 / T06 one-day reversal | 25 / 46 bps spread per day | at or below costs; not carried forward |
| T21 BTC lead-lag 4h | 5 bps | below costs |
| T36 20:00 UTC bar | 12 bps per bar | below costs as a strategy; noted as an execution-timing observation |
| T16 4h breakout | 60 bps per day | marginal after costs; 4h Donchian breakouts already failed in round 1; not carried forward |
| T01 / T14 / T26 / T38 / T40 trend, breakout, breadth, regime | 400-580 bps per 7 days (top against bottom group) | large, but this is the return source v12 already trades |
| T10 up-shock continuation | about 200 bps per 3 days (209 events) | carried forward (family SHK) |
| T23 / T25 cross-sectional persistence | about 265 bps per week between strongest and weakest | carried forward as a market-neutral family (CSMN) |
| T37 turn of month | about 75 bps per day on 5 days a month | carried forward (family TOM) |

## 4. Redundancy

The trend-type survivors are one factor. Correlation of the per-bar test series (coin-averaged feature x forward
return) was not needed to see it: T01, T03, T14, T26, T38 and T40 are all functions of price against its own
1-3 month history, and v12's long rule (close > SMA50) is another. They enter the program as **one** family (BRD),
whose only question is whether a breadth/quality condition adds anything on top of v12.

## 5. Features that did not survive

Funding, basis, taker flow, volume, volatility ratio, range compression, failed breakouts, bear rallies, down-shock
bounces, weekend, ETH/BTC trend, drawdown depth, 3-day reversal, 90-day momentum, 4h 7-day momentum, daily and 4h
pullbacks, breakdowns, cross-timeframe agreement, 30-day cross-sectional momentum: none passed the false-discovery
control. By the stopping rule they are not used in any hypothesis. T19 (4h pullback in a daily uptrend, p = 0.067,
6/6 years) and T03/T27 (p = 0.055) are the nearest misses; they were **not** promoted.

## 6. Caveats

- In-sample on a mined period; D has two bull and two bear phases.
- The two-sided t-statistics of the survivors are 2.1 to 4.0. Only T07, T26, T38, T40 and T36 exceed 3.
- Coins are 0.5-0.8 correlated; the cross-coin average is not four independent samples.
- Event features with a few hundred events (T10: 209; T14: 467) are sensitive to single episodes.
- A significant feature is not a profitable strategy: sizing, costs, overlap with v12 and capital limits come next.
