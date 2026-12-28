# Round 4: a selective, high-win-rate SHORT strategy

Date 2026-12-28. Paper research only. Nothing in `src/`, the database, Docker or the active strategy was touched.
Every number below is produced by the code in `research/` (`r4_*.py`) and copied by `research/r4_tables.py`
from the JSON results; none is typed by hand except where a table row is quoted in the text.

## 1. Answer

**No short strategy with the requested profile was found. Recommendation: add nothing and keep RS-1 as it is.**

- 37 configurations in 4 families were registered before any result. **None** reaches a win rate of 60 % that is
  statistically distinguishable from a coin flip together with the other frozen rules. 24 of the 37 fail outright
  on development data (win rate below 50 %, profit factor below 1.2, or a loss).
- The one configuration that looked like "high win rate" in development (**RSF-12**: RS-1 entry only in calm
  volatility, target at 1R; 65.5 % wins on 29 trades) fell back to **50.0 % wins on 24 trades** in 2023-2026H1 and
  lost both of its trades in 2026H2. Its win rate was never above what random entries in the same market state
  achieve with the same 1R target (random mean 53.8 %, 95th percentile 67.9 %).
- A higher hit rate can be bought mechanically by moving the target closer, and it costs profit. The same RS-1
  entries with a 1R instead of a 2R target win 59.5 % instead of 52.8 % of the time, but earn 11.6 % instead of
  19.5 % of equity and the profit factor drops from 2.44 to 1.71.
- Nothing tested is better than RS-1 by the frozen comparison. RS-1 remains the best short rule in the registry,
  with the same "modest evidence" label as before.

Confidence in "do not add anything": **high** (the result is negative on development data already, before any
multiple-testing correction). Confidence that a hidden high-win-rate short rule does not exist on this data:
moderate; the samples are small (three bear episodes, 20-40 trades per daily rule).

## 2. What the owner asked and how it was made measurable (frozen before any run)

Request: few trades, entries that (almost) always win, 3-4 short trades a month is fine, market is bearish.
"Sure to win" does not exist. It was operationalised as a high hit rate **with bounded losses and a positive
expectancy after costs**; a high win rate bought with rare large losses was declared not acceptable.
The rules were written to the hash-chained registry as entry **FREEZE-R4** (text: `research/r4_freeze.py`)
before the first backtest.

Measurement: one trade = one closed 1x perp short; pnl includes fees, slippage, impact and funding, as a fraction
of account equity at entry; win = pnl > 0; trades belong to a tier by entry time; bear month = days with BTC
close <= SMA100 / 30.44. Decision cost scenario: CONSERVATIVE (perp 15.5 bps per side plus impact); stress = 1.5 x.

| Rule | Requirement on development data (D, 2019-09-10 .. 2022-12-31) |
|---|---|
| P1 sample | at least 30 trades |
| P2 win rate | at least 60 % **and** Wilson 95 % lower bound at least 50 % |
| P3 profit | profit factor at least 1.5, expectancy > 0 |
| P4 payoff | average loss at most 1.5 x average win; worst trade no worse than -2.5 % of equity; no liquidation |
| P5 streak | at most 3 consecutive losses |
| P6 drawdown | short-book max drawdown no worse than -6 % of equity |
| P7 episodes | profit in every bear episode with trades (Feb-Apr 2020, May-Jul 2021, Dec 2021-2022), at least 2 with trades |
| P8 frequency | at most 6 trades per bear month across the 4 coins (target 3-4, reported) |
| R1 random | total pnl above the 95th percentile of 300 random-entry twins inside the same regime / state |
| R2 cost, delay | at 1.5 x costs, +1 h and one extra decision bar of delay: net > 0, PF >= 1.2, win rate >= 55 % |
| R3 neighbours | at least 5 of 6 registered parameter perturbations stay profitable with PF >= 1.2 |
| R4 concentration | no trade above 25 %, no coin above 60 % of the pnl; at least 3 coins positive |
| R5 add-on | in one account with v12: Sharpe difference > 0 as add-on or as replacement of RS-1, drawdown not worse by more than 2 points |
| Validation (one run) | V: at least 10 trades, net > 0, win rate >= 55 %, PF >= 1.3, worst trade >= -2.5 %, streak <= 4. H: net >= 0 if at least 3 trades |

Status: PASS = all rules; FAIL = on D win rate < 50 % or PF < 1.2 or net <= 0, or net <= 0 on V;
NEEDS MORE DATA = P2-P5 met with fewer than 30 trades; INCONCLUSIVE = everything else.
Evidence grade (deflated Sharpe, PBO, add-on bootstrap) is reported separately.
"Better than RS-1" = win rate at least 10 points higher and PF not lower and replacement Sharpe difference >= 0,
on D and again on V.

Budget: 4 families, at most 40 configurations (37 used), 12 sensitivity perturbations (12 used, counted as
trials, never selectable), one validation run with at most 2 configurations (2 used).
**Cumulative trials: N = 357** (308 before this round + 37 + 12).

Data tiers: D = development; V (2023-01 .. 2026-06) is contaminated by earlier research; H (2026-07 .. 2026-12-21)
is spent. There is no clean holdout. Data after 2026-12-21, including the current decline, was not loaded.

## 3. Families (all shorts only while BTC daily close <= SMA100, sized min(25 %, 10 % / sigma30) like RS-1)

| Family | Idea | Configurations |
|---|---|---|
| RSF | RS-1 entry plus one confluence filter (BTC also below SMA200; rejection candle; above-average volume; 4h trend confirmation; steep SMA50 slope; calm volatility), or at least 2 / 3 of the six; target 2R or 1R | 16 |
| EXH | fade an overbought counter-trend rally of a coin below its SMA100 (RSI(3) >= 85, close above the upper Bollinger band, or three higher closes gaining 2 ATR); ATR stop, near target, 7 days | 9 |
| TRL | long-hold trend short (the owner's earlier question): RS-1 entry or 20-day breakdown, no target, chandelier trailing stop, up to 45 days | 6 |
| M4H | daily bear state plus a 4h failed-rally trigger with a tight 2-day structural stop; target 1R / 1.5R / 2R | 6 |

Funding filters were not repeated (round 2 tested them). Exact rules: docstrings in `research/r4_strategies.py`.

## 4. Development results (tier D, CONSERVATIVE, stand-alone short book)

631 bear days = 20.7 bear months in the window. Last column: which of P1..P8 are met (digit = met, dash = missed).

| id | params | trades | / bear month | win % | 95 % CI | PF | expectancy % eq | avg win / avg loss % eq | sum pnl % eq | max DD % | streak | worst % eq | P1..P8 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| RS1 | `RS-1 as live (reference)` | 36 | 1.74 | 52.8 | [37.0, 68.0] | 2.443 | 0.5423 | 1.74 / -0.796 | 19.524 | -6.0 | 4 | -2.203 | 1-34-6-8 |
| RSF-01 | `{filt: btc200, tgt: 2.0}` | 35 | 1.69 | 51.4 | [35.6, 67.0] | 2.104 | 0.4269 | 1.582 / -0.796 | 14.941 | -6.0 | 4 | -2.203 | 1-34-6-8 |
| RSF-02 | `{filt: reject, tgt: 2.0}` | 34 | 1.64 | 52.9 | [36.7, 68.5] | 2.698 | 0.5906 | 1.772 / -0.739 | 20.08 | -4.35 | 4 | -2.034 | 1-34-6-8 |
| RSF-03 | `{filt: volume, tgt: 2.0}` | 17 | 0.82 | 41.2 | [21.6, 64.0] | 1.714 | 0.4372 | 2.55 / -1.042 | 7.432 | -6.75 | 3 | -2.203 | --345--8 |
| RSF-04 | `{filt: mtf4h, tgt: 2.0}` | 20 | 0.96 | 55.0 | [34.2, 74.2] | 2.237 | 0.6864 | 2.257 / -1.233 | 13.728 | -6.62 | 2 | -2.203 | --345-78 |
| RSF-05 | `{filt: slope, tgt: 2.0}` | 16 | 0.77 | 50.0 | [28.0, 72.0] | 1.103 | 0.0379 | 0.814 / -0.738 | 0.607 | -4.57 | 5 | -1.541 | ---4-6-8 |
| RSF-06 | `{filt: lowvol, tgt: 2.0}` | 25 | 1.21 | 52.0 | [33.5, 70.0] | 1.662 | 0.2473 | 1.194 / -0.778 | 6.183 | -4.97 | 3 | -2.203 | --3456-8 |
| RSF-07 | `{filt: btc200, tgt: 1.0}` | 41 | 1.98 | 58.5 | [43.4, 72.2] | 1.57 | 0.2261 | 1.064 / -0.957 | 9.271 | -6.46 | 4 | -2.203 | 1-34---8 |
| RSF-08 | `{filt: reject, tgt: 1.0}` | 41 | 1.98 | 58.5 | [43.4, 72.2] | 1.551 | 0.2363 | 1.136 / -1.034 | 9.687 | -6.5 | 4 | -3.284 | 1-3----8 |
| RSF-09 | `{filt: volume, tgt: 1.0}` | 20 | 0.96 | 45.0 | [25.8, 65.8] | 1.123 | 0.078 | 1.577 / -1.149 | 1.559 | -8.88 | 3 | -2.203 | ---45--8 |
| RSF-10 | `{filt: mtf4h, tgt: 1.0}` | 22 | 1.06 | 54.5 | [34.7, 73.1] | 1.627 | 0.3424 | 1.628 / -1.201 | 7.533 | -5.81 | 4 | -2.203 | --34-678 |
| RSF-11 | `{filt: slope, tgt: 1.0}` | 19 | 0.92 | 63.2 | [41.0, 80.9] | 1.694 | 0.2295 | 0.887 / -0.897 | 4.361 | -3.59 | 4 | -1.541 | --34-6-8 |
| RSF-12 | `{filt: lowvol, tgt: 1.0}` | 29 | 1.4 | 65.5 | [47.3, 80.1] | 2.007 | 0.3127 | 0.951 / -0.9 | 9.067 | -4.57 | 4 | -2.203 | --34-6-8 |
| RSF-13 | `{tgt: 1.0}` | 42 | 2.03 | 59.5 | [44.5, 73.0] | 1.711 | 0.2755 | 1.113 / -0.957 | 11.569 | -6.46 | 4 | -2.203 | 1-34---8 |
| RSF-14 | `{score: 2, tgt: 2.0}` | 36 | 1.74 | 52.8 | [37.0, 68.0] | 2.443 | 0.5423 | 1.74 / -0.796 | 19.524 | -6.0 | 4 | -2.203 | 1-34-6-8 |
| RSF-15 | `{score: 2, tgt: 1.0}` | 42 | 2.03 | 59.5 | [44.5, 73.0] | 1.711 | 0.2755 | 1.113 / -0.957 | 11.569 | -6.46 | 4 | -2.203 | 1-34---8 |
| RSF-16 | `{score: 3, tgt: 1.0}` | 40 | 1.93 | 57.5 | [42.2, 71.5] | 1.599 | 0.2478 | 1.151 / -0.974 | 9.912 | -6.45 | 4 | -2.203 | 1-34---8 |
| EXH-01 | `{trig: rsi, k: 1.5, tgt: 1.0}` | 42 | 2.03 | 45.2 | [31.2, 60.1] | 0.983 | -0.0066 | 0.846 / -0.711 | -0.277 | -7.76 | 5 | -1.66 | 1--4---8 |
| EXH-02 | `{trig: rsi, k: 2.5, tgt: 1.0}` | 41 | 1.98 | 46.3 | [32.1, 61.3] | 0.928 | -0.0312 | 0.868 / -0.808 | -1.278 | -9.98 | 5 | -2.341 | 1--4---8 |
| EXH-03 | `{trig: rsi, k: 1.5, tgt: 1.5}` | 42 | 2.03 | 45.2 | [31.2, 60.1] | 1.096 | 0.0375 | 0.943 / -0.711 | 1.577 | -8.34 | 5 | -1.66 | 1--4---8 |
| EXH-04 | `{trig: bb, k: 1.5, tgt: 1.0}` | 19 | 0.92 | 52.6 | [31.7, 72.7] | 0.703 | -0.1424 | 0.64 / -1.012 | -2.707 | -4.65 | 4 | -1.443 | -----6-8 |
| EXH-05 | `{trig: bb, k: 2.5, tgt: 1.0}` | 17 | 0.82 | 64.7 | [41.3, 82.7] | 0.916 | -0.0378 | 0.637 / -1.276 | -0.643 | -4.79 | 2 | -2.344 | ----56-8 |
| EXH-06 | `{trig: bb, k: 1.5, tgt: 1.5}` | 19 | 0.92 | 52.6 | [31.7, 72.7] | 0.67 | -0.1582 | 0.611 / -1.012 | -3.005 | -4.67 | 4 | -1.443 | -----6-8 |
| EXH-07 | `{trig: streak, k: 1.5, tgt: 1.0}` | 10 | 0.48 | 30.0 | [10.8, 60.3] | 0.34 | -0.4324 | 0.742 / -0.936 | -4.324 | -4.82 | 4 | -1.327 | ---4-6-8 |
| EXH-08 | `{trig: streak, k: 2.5, tgt: 1.0}` | 10 | 0.48 | 30.0 | [10.8, 60.3] | 0.139 | -0.7904 | 0.425 / -1.311 | -7.904 | -8.22 | 4 | -1.985 | -------8 |
| EXH-09 | `{trig: streak, k: 1.5, tgt: 1.5}` | 10 | 0.48 | 30.0 | [10.8, 60.3] | 0.194 | -0.5277 | 0.425 / -0.936 | -5.277 | -5.71 | 4 | -1.327 | -----6-8 |
| TRL-01 | `{entry: rs1, mult: 3.0, btc200: false}` | 27 | 1.3 | 37.0 | [21.5, 55.8] | 1.667 | 0.3358 | 2.265 / -0.799 | 9.067 | -9.98 | 4 | -2.203 | --34---8 |
| TRL-02 | `{entry: rs1, mult: 4.5, btc200: false}` | 24 | 1.16 | 41.7 | [24.5, 61.2] | 1.917 | 0.551 | 2.764 / -1.03 | 13.224 | -9.44 | 5 | -2.203 | --34---8 |
| TRL-03 | `{entry: rs1, mult: 3.0, btc200: true}` | 26 | 1.25 | 34.6 | [19.4, 53.8] | 1.369 | 0.1929 | 2.067 / -0.799 | 5.014 | -9.98 | 7 | -2.203 | ---4---8 |
| TRL-04 | `{entry: brk, mult: 3.0, btc200: false}` | 49 | 2.36 | 40.8 | [28.2, 54.8] | 1.422 | 0.3379 | 2.791 / -1.354 | 16.558 | -21.06 | 10 | -2.804 | 1------8 |
| TRL-05 | `{entry: brk, mult: 4.5, btc200: false}` | 46 | 2.22 | 39.1 | [26.4, 53.5] | 1.279 | 0.2655 | 3.113 / -1.565 | 12.211 | -21.98 | 8 | -4.01 | 1------8 |
| TRL-06 | `{entry: brk, mult: 3.0, btc200: true}` | 47 | 2.27 | 34.0 | [22.2, 48.3] | 1.051 | 0.0493 | 2.967 / -1.457 | 2.317 | -29.99 | 16 | -3.017 | 1------8 |
| M4H-01 | `{trig: sma, tgt: 1.0}` | 191 | 9.21 | 54.5 | [47.4, 61.4] | 1.194 | 0.0596 | 0.675 / -0.676 | 11.385 | -10.99 | 7 | -1.483 | 1--4---- |
| M4H-02 | `{trig: sma, tgt: 1.5}` | 174 | 8.39 | 48.9 | [41.5, 56.2] | 1.268 | 0.0951 | 0.922 / -0.695 | 16.547 | -13.32 | 9 | -3.545 | 1------- |
| M4H-03 | `{trig: sma, tgt: 2.0}` | 166 | 8.01 | 44.6 | [37.2, 52.2] | 1.228 | 0.0846 | 1.021 / -0.669 | 14.047 | -15.13 | 9 | -3.545 | 1-----7- |
| M4H-04 | `{trig: rsi, tgt: 1.0}` | 38 | 1.83 | 55.3 | [39.7, 69.9] | 1.191 | 0.0561 | 0.635 / -0.659 | 2.134 | -4.34 | 4 | -1.274 | 1--4-6-8 |
| M4H-05 | `{trig: rsi, tgt: 1.5}` | 38 | 1.83 | 44.7 | [30.1, 60.3] | 0.973 | -0.0093 | 0.751 / -0.625 | -0.352 | -5.3 | 4 | -1.274 | 1--4-6-8 |
| M4H-06 | `{trig: rsi, tgt: 2.0}` | 38 | 1.83 | 44.7 | [30.1, 60.3] | 1.133 | 0.0458 | 0.874 / -0.625 | 1.74 | -5.2 | 4 | -1.274 | 1--4-6-8 |

Reading the table:

- **Win rate.** Only RSF-11, RSF-12 and EXH-05 reach 60 %, on 19, 29 and 17 trades. Their lower confidence bounds
  are 41.0 %, 47.3 % and 41.3 %. EXH-05 loses money (PF 0.92). No configuration meets P2.
- **Filters do not raise the hit rate.** With the 2R target the six filters give 41-55 % wins against 52.8 % for
  RS-1. The only filter that improves RS-1 at all is the rejection candle (RSF-02: PF 2.70 against 2.44, drawdown
  -4.35 % against -6.0 %), and it does so by removing 2 trades, which is noise.
- **Win rate against payoff.** RS-1 at 2R: 52.8 % wins, average win +1.74 %, average loss -0.80 % of equity,
  total +19.5 %. Same entries at 1R (RSF-13): 59.5 % wins, average win +1.11 %, average loss -0.96 %, total
  +11.6 %. The closer target adds 7 points of hit rate and removes 40 % of the profit.
- **Exhaustion shorts lose.** 8 of 9 EXH configurations are unprofitable; fading rallies in a bear regime is not
  an edge on this data.
- **Long-hold trend shorts** have the expected profile, the opposite of the request: 34-42 % wins, losing streaks
  of 4 to 16, drawdowns of -9 % to -30 % of equity, negative add-on effect for the breakdown variants.
- **4h timing** trades too often (8-9 trades per bear month for the SMA trigger, above the frequency cap) with a
  profit factor of about 1.2 before stress.
- **Duplicates.** RSF-14 equals RS-1 and RSF-15 equals RSF-13 trade for trade: "at least 2 of 6 filters" never
  binds. They are still counted as trials.
- **RS-1 against these rules.** RS-1 itself misses P2 (52.8 %), P5 (streak 4) and P7 (its 3 trades in Feb-Apr 2020
  all lost). It was never a high-win-rate strategy; it earns through a 2.2 : 1 payoff.
- **Frequency.** RS-1 makes 1.7 trades per bear month on D (2.2 on V). The daily rules that are stricter than RS-1
  make 0.8-1.7. The owner's "3-4 per month" is more than any selective daily rule here produces.

Episodes, coins and exit reasons:

| id | covid 2020: trades / wins / pnl % | mid 2021: trades / wins / pnl % | bear 2022: trades / wins / pnl % | by coin pnl % (trades) | exits |
|---|---|---|---|---|---|
| RS1 | 3 / 0 / -1.705 | 6 / 4 / 7.397 | 25 / 14 / 12.882 | BNB 3.541 (6), BTC 8.513 (12), ETH 0.497 (5), SOL 6.972 (13) | {'time': 16, 'stop': 10, 'tgt': 8, 'sig': 2} |
| RSF-01 | 3 / 0 / -1.705 | 5 / 3 / 2.814 | 25 / 14 / 12.882 | BNB 3.541 (6), BTC 3.931 (11), ETH 0.497 (5), SOL 6.972 (13) | {'time': 16, 'stop': 10, 'tgt': 7, 'sig': 2} |
| RSF-02 | 3 / 0 / -1.705 | 5 / 3 / 6.243 | 24 / 14 / 14.591 | BNB 3.541 (6), BTC 8.02 (12), ETH 0.497 (5), SOL 8.021 (11) | {'time': 16, 'stop': 9, 'tgt': 7, 'sig': 2} |
| RSF-03 | 2 / 0 / -1.052 | 2 / 1 / 4.532 | 13 / 6 / 3.952 | BTC 4.01 (8), ETH 0.386 (3), SOL 3.037 (6) | {'time': 7, 'stop': 6, 'tgt': 3, 'sig': 1} |
| RSF-04 | 0 / 0 / 0.0 | 3 / 3 / 6.543 | 15 / 7 / 6.385 | BNB 3.693 (4), BTC 4.189 (7), ETH -0.586 (2), SOL 6.432 (7) | {'time': 9, 'stop': 6, 'tgt': 5} |
| RSF-05 | 3 / 0 / -1.705 | 4 / 2 / 1.66 | 8 / 6 / 1.498 | BNB -0.973 (4), BTC -2.899 (3), ETH -0.028 (3), SOL 4.507 (6) | {'time': 8, 'stop': 7, 'tgt': 1} |
| RSF-06 | 1 / 0 / -0.653 | 4 / 2 / 1.66 | 18 / 10 / 4.225 | BNB -1.03 (5), BTC 7.81 (7), ETH 1.46 (3), SOL -2.057 (10) | {'time': 12, 'stop': 7, 'tgt': 4, 'sig': 2} |
| RSF-07 | 3 / 0 / -1.705 | 5 / 4 / 3.042 | 31 / 18 / 6.324 | BNB 2.917 (7), BTC 1.978 (13), ETH 1.54 (8), SOL 2.835 (13) | {'tgt': 22, 'stop': 11, 'time': 6, 'sig': 2} |
| RSF-08 | 3 / 0 / -1.705 | 5 / 4 / 4.77 | 31 / 18 / 5.013 | BNB 2.917 (7), BTC 4.047 (14), ETH 1.54 (8), SOL 1.183 (12) | {'tgt': 22, 'stop': 10, 'time': 7, 'sig': 2} |
| RSF-09 | 2 / 0 / -1.052 | 2 / 2 / 3.573 | 16 / 7 / -0.961 | BTC 2.505 (9), ETH -0.819 (5), SOL -0.127 (6) | {'tgt': 8, 'stop': 7, 'time': 4, 'sig': 1} |
| RSF-10 | 0 / 0 / 0.0 | 3 / 3 / 4.348 | 17 / 8 / 3.294 | BNB 2.29 (4), BTC 2.286 (8), ETH -1.755 (3), SOL 4.711 (7) | {'tgt': 12, 'stop': 7, 'time': 3} |
| RSF-11 | 3 / 0 / -1.705 | 4 / 3 / 2.471 | 11 / 8 / 2.873 | BNB 0.029 (4), BTC -0.984 (4), ETH 1.114 (5), SOL 4.201 (6) | {'tgt': 11, 'stop': 7, 'time': 1} |
| RSF-12 | 1 / 0 / -0.653 | 4 / 3 / 2.471 | 22 / 14 / 5.64 | BNB 0.644 (6), BTC 5.858 (9), ETH 4.127 (4), SOL -1.561 (10) | {'tgt': 18, 'stop': 6, 'time': 3, 'sig': 2} |
| RSF-13 | 3 / 0 / -1.705 | 6 / 5 / 5.341 | 31 / 18 / 6.324 | BNB 2.917 (7), BTC 4.277 (14), ETH 1.54 (8), SOL 2.835 (13) | {'tgt': 23, 'stop': 11, 'time': 6, 'sig': 2} |
| RSF-14 | 3 / 0 / -1.705 | 6 / 4 / 7.397 | 25 / 14 / 12.882 | BNB 3.541 (6), BTC 8.513 (12), ETH 0.497 (5), SOL 6.972 (13) | {'time': 16, 'stop': 10, 'tgt': 8, 'sig': 2} |
| RSF-15 | 3 / 0 / -1.705 | 6 / 5 / 5.341 | 31 / 18 / 6.324 | BNB 2.917 (7), BTC 4.277 (14), ETH 1.54 (8), SOL 2.835 (13) | {'tgt': 23, 'stop': 11, 'time': 6, 'sig': 2} |
| RSF-16 | 3 / 0 / -1.705 | 5 / 4 / 4.77 | 30 / 17 / 5.239 | BNB 2.917 (7), BTC 3.784 (14), ETH 0.947 (7), SOL 2.264 (12) | {'tgt': 21, 'stop': 11, 'time': 6, 'sig': 2} |
| EXH-01 | 4 / 1 / -1.529 | 6 / 1 / -2.246 | 28 / 17 / 4.7 | BNB -0.165 (8), BTC 3.386 (16), ETH -3.834 (12), SOL 0.337 (6) | {'tgt': 15, 'stop': 13, 'time': 8, 'sig': 6} |
| EXH-02 | 4 / 1 / -2.145 | 6 / 1 / -4.047 | 27 / 17 / 6.206 | BNB -0.23 (8), BTC 3.555 (16), ETH -5.659 (11), SOL 1.056 (6) | {'time': 22, 'sig': 9, 'stop': 6, 'tgt': 4} |
| EXH-03 | 4 / 1 / -1.668 | 6 / 1 / -2.714 | 28 / 17 / 7.16 | BNB -1.174 (8), BTC 4.082 (16), ETH -2.355 (12), SOL 1.023 (6) | {'time': 16, 'stop': 13, 'tgt': 7, 'sig': 6} |
| EXH-04 | 3 / 3 / 1.302 | 1 / 0 / -1.22 | 12 / 6 / -1.981 | BNB 1.391 (2), BTC -1.711 (11), ETH -3.335 (5), SOL 0.948 (1) | {'tgt': 8, 'stop': 7, 'time': 2, 'sig': 2} |
| EXH-05 | 3 / 3 / 0.765 | 1 / 0 / -1.985 | 10 / 7 / 1.477 | BNB 1.115 (2), BTC 0.475 (10), ETH -3.649 (4), SOL 1.416 (1) | {'time': 11, 'stop': 3, 'sig': 2, 'tgt': 1} |
| EXH-06 | 3 / 3 / 0.765 | 1 / 0 / -1.22 | 12 / 6 / -1.742 | BNB 1.115 (2), BTC -2.196 (11), ETH -3.356 (5), SOL 1.432 (1) | {'time': 8, 'stop': 7, 'sig': 2, 'tgt': 2} |
| EXH-07 | 0 / 0 / 0.0 | 3 / 0 / -3.323 | 6 / 2 / -1.49 | BNB -1.327 (1), BTC -1.744 (5), ETH -1.254 (4) | {'stop': 4, 'sig': 3, 'tgt': 2, 'time': 1} |
| EXH-08 | 0 / 0 / 0.0 | 3 / 0 / -4.668 | 6 / 2 / -3.725 | BNB -1.985 (1), BTC -3.142 (5), ETH -2.778 (4) | {'time': 4, 'stop': 3, 'sig': 3} |
| EXH-09 | 0 / 0 / 0.0 | 3 / 0 / -3.323 | 6 / 2 / -2.443 | BNB -1.327 (1), BTC -2.459 (5), ETH -1.492 (4) | {'stop': 4, 'time': 3, 'sig': 3} |
| TRL-01 | 3 / 0 / -1.705 | 5 / 2 / 3.578 | 17 / 7 / 6.524 | BNB -1.68 (6), BTC 7.058 (9), ETH -0.921 (3), SOL 4.609 (9) | {'stop': 22, 'time': 3, 'sig': 2} |
| TRL-02 | 3 / 0 / -1.705 | 4 / 2 / 2.829 | 16 / 7 / 10.241 | BNB 3.316 (5), BTC 7.61 (8), ETH -1.867 (3), SOL 4.165 (8) | {'stop': 11, 'sig': 7, 'time': 6} |
| TRL-03 | 3 / 0 / -1.705 | 4 / 1 / -0.474 | 17 / 7 / 6.524 | BNB -1.68 (6), BTC 3.005 (8), ETH -0.921 (3), SOL 4.609 (9) | {'stop': 22, 'time': 2, 'sig': 2} |
| TRL-04 | 3 / 3 / 5.685 | 9 / 3 / -3.278 | 27 / 12 / 18.479 | BNB -2.329 (12), BTC 10.422 (15), ETH 1.021 (13), SOL 7.445 (9) | {'stop': 31, 'sig': 10, 'time': 8} |
| TRL-05 | 3 / 2 / 3.199 | 8 / 4 / -2.726 | 25 / 11 / 16.811 | BNB 1.509 (11), BTC 5.001 (15), ETH -5.216 (13), SOL 10.918 (7) | {'sig': 18, 'stop': 16, 'time': 12} |
| TRL-06 | 3 / 3 / 5.685 | 12 / 0 / -19.646 | 26 / 12 / 21.032 | BNB -8.187 (12), BTC 6.555 (12), ETH -1.493 (13), SOL 5.442 (10) | {'stop': 32, 'sig': 11, 'time': 4} |
| M4H-01 | 10 / 2 / -1.054 | 25 / 14 / 2.162 | 142 / 78 / 7.534 | BNB -3.625 (35), BTC 7.616 (67), ETH 3.442 (44), SOL 3.952 (45) | {'tgt': 90, 'stop': 71, 'time': 30} |
| M4H-02 | 9 / 1 / -0.549 | 25 / 12 / 2.775 | 127 / 65 / 13.045 | BNB -4.776 (31), BTC 7.754 (61), ETH 8.397 (40), SOL 5.172 (42) | {'stop': 73, 'tgt': 58, 'time': 43} |
| M4H-03 | 9 / 1 / 0.611 | 24 / 10 / 2.631 | 120 / 56 / 8.725 | BNB -3.862 (30), BTC 9.847 (58), ETH 1.154 (38), SOL 6.908 (40) | {'stop': 75, 'time': 56, 'tgt': 35} |
| M4H-04 | 3 / 3 / 0.882 | 7 / 2 / -2.974 | 24 / 13 / 2.197 | BNB 0.181 (7), BTC 3.146 (14), ETH 0.711 (10), SOL -1.904 (7) | {'tgt': 15, 'time': 12, 'stop': 10, 'sig': 1} |
| M4H-05 | 3 / 1 / -0.474 | 7 / 2 / -2.974 | 24 / 12 / 2.145 | BNB -1.797 (7), BTC 3.203 (14), ETH -0.549 (10), SOL -1.209 (7) | {'time': 16, 'stop': 13, 'tgt': 8, 'sig': 1} |
| M4H-06 | 3 / 1 / -0.362 | 7 / 2 / -2.974 | 24 / 12 / 3.798 | BNB -1.797 (7), BTC 4.458 (14), ETH -0.057 (10), SOL -0.864 (7) | {'time': 18, 'stop': 13, 'tgt': 6, 'sig': 1} |

Costs, delay and the joint account with v12:

| id | stress: win % / PF / sum % | +1 h: win % / PF / sum % | +24 h (4h rules: +4 h): win % / PF / sum % | add-on dSharpe [95 % CI] P(no gain) | add-on dMaxDD | replacement dSharpe, P(no gain) | repl. dMaxDD | cash-limited / skipped (add-on) | overlap v12 long / RS-1 short |
|---|---|---|---|---|---|---|---|---|---|
| RSF-01 | 51.4 / 2.028 / 14.265 | 51.4 / 2.145 / 15.612 | 48.5 / 1.936 / 11.591 | 0.063 [-0.11, 0.243] 0.222 | 7.01 | -0.044, 0.736 | -0.9 | 3 / 0 | 0 / 35 |
| RSF-02 | 52.9 / 2.599 / 19.414 | 52.9 / 2.669 / 20.417 | 50.0 / 2.237 / 14.86 | 0.122 [-0.054, 0.327] 0.091 | 7.19 | 0.018, 0.287 | 0.46 | 3 / 0 | 0 / 34 |
| RSF-03 | 41.2 / 1.668 / 7.091 | 47.1 / 1.797 / 8.281 | 50.0 / 1.469 / 3.858 | 0.047 [-0.121, 0.217] 0.303 | 1.23 | -0.086, 0.877 | -6.59 | 2 / 0 | 2 / 17 |
| RSF-04 | 55.0 / 2.177 / 13.324 | 55.0 / 2.351 / 14.607 | 65.0 / 2.617 / 15.355 | 0.08 [-0.11, 0.285] 0.209 | 3.27 | -0.046, 0.753 | -5.01 | 1 / 0 | 4 / 20 |
| RSF-05 | 50.0 / 1.06 / 0.36 | 43.8 / 1.073 / 0.426 | 37.5 / 0.966 / -0.231 | -0.015 [-0.1, 0.069] 0.643 | 0.94 | -0.169, 0.966 | -7.95 | 0 / 0 | 0 / 16 |
| RSF-06 | 52.0 / 1.592 / 5.671 | 52.0 / 1.686 / 6.517 | 52.2 / 1.559 / 4.914 | 0.016 [-0.09, 0.128] 0.373 | 2.12 | -0.126, 0.923 | -7.17 | 3 / 0 | 1 / 25 |
| RSF-07 | 58.5 / 1.507 / 8.428 | 66.7 / 2.367 / 16.898 | 54.3 / 2.016 / 11.727 | 0.043 [-0.1, 0.19] 0.258 | 1.89 | -0.09, 0.877 | -6.6 | 3 / 0 | 1 / 40 |
| RSF-08 | 58.5 / 1.493 / 8.843 | 64.1 / 1.987 / 14.704 | 52.9 / 1.88 / 10.949 | 0.043 [-0.101, 0.189] 0.270 | 0.41 | -0.088, 0.851 | -7.77 | 3 / 0 | 1 / 39 |
| RSF-09 | 45.0 / 1.09 / 1.155 | 50.0 / 1.145 / 1.838 | 52.6 / 1.858 / 6.344 | -0.0 [-0.138, 0.116] 0.489 | -1.9 | -0.151, 0.972 | -10.15 | 2 / 0 | 1 / 19 |
| RSF-10 | 54.5 / 1.578 / 7.081 | 59.1 / 1.801 / 9.486 | 68.2 / 3.185 / 15.411 | 0.035 [-0.109, 0.174] 0.306 | 1.41 | -0.11, 0.933 | -7.33 | 0 / 0 | 2 / 21 |
| RSF-11 | 63.2 / 1.631 / 4.031 | 68.4 / 2.839 / 8.476 | 47.1 / 1.901 / 4.732 | 0.021 [-0.056, 0.103] 0.289 | 1.45 | -0.139, 0.916 | -7.46 | 0 / 0 | 0 / 18 |
| RSF-12 | 65.5 / 1.914 / 8.433 | 75.0 / 2.697 / 12.899 | 58.3 / 1.648 / 6.024 | 0.056 [-0.044, 0.174] 0.139 | 2.26 | -0.097, 0.823 | -7.05 | 3 / 0 | 0 / 29 |
| RSF-13 | 59.5 / 1.645 / 10.71 | 67.5 / 2.552 / 19.178 | 55.6 / 2.212 / 13.987 | 0.067 [-0.085, 0.222] 0.181 | 1.89 | -0.064, 0.834 | -6.6 | 3 / 0 | 1 / 41 |
| RSF-14 | 52.8 / 2.358 / 18.834 | 52.8 / 2.478 / 20.158 | 50.0 / 2.301 / 16.105 | 0.114 [-0.081, 0.326] 0.122 | 7.01 | 0.014, 0.293 | -0.9 | 3 / 0 | 0 / 36 |
| RSF-15 | 59.5 / 1.645 / 10.71 | 67.5 / 2.552 / 19.178 | 55.6 / 2.212 / 13.987 | 0.067 [-0.085, 0.222] 0.181 | 1.89 | -0.064, 0.834 | -6.6 | 3 / 0 | 1 / 41 |
| RSF-16 | 57.5 / 1.537 / 9.079 | 64.1 / 1.951 / 14.431 | 51.4 / 1.796 / 10.368 | 0.053 [-0.104, 0.208] 0.235 | 1.11 | -0.079, 0.885 | -7.27 | 3 / 0 | 1 / 39 |
| EXH-01 | 45.2 / 0.934 / -1.108 | 47.6 / 0.873 / -2.145 | 41.3 / 0.745 / -4.966 | 0.018 [-0.099, 0.14] 0.364 | 3.86 | -0.173, 0.922 | -7.0 | 3 / 0 | 17 / 10 |
| EXH-02 | 46.3 / 0.885 / -2.093 | 46.3 / 0.902 / -1.829 | 46.5 / 0.654 / -7.362 | 0.006 [-0.129, 0.144] 0.453 | 3.98 | -0.181, 0.925 | -6.89 | 3 / 0 | 17 / 12 |
| EXH-03 | 45.2 / 1.044 / 0.747 | 47.6 / 0.944 / -0.944 | 39.1 / 0.673 / -6.421 | 0.031 [-0.093, 0.167] 0.302 | 5.0 | -0.156, 0.895 | -6.01 | 3 / 0 | 17 / 11 |
| EXH-04 | 52.6 / 0.664 / -3.149 | 47.4 / 0.625 / -3.422 | 63.2 / 1.697 / 2.384 | 0.001 [-0.056, 0.06] 0.467 | -0.31 | -0.169, 0.924 | -8.96 | 4 / 1 | 14 / 4 |
| EXH-05 | 64.7 / 0.87 / -1.015 | 58.8 / 0.957 / -0.332 | 63.2 / 1.429 / 2.622 | 0.03 [-0.038, 0.114] 0.190 | 2.81 | -0.154, 0.891 | -7.21 | 2 / 2 | 12 / 7 |
| EXH-06 | 52.6 / 0.632 / -3.448 | 47.4 / 0.674 / -2.97 | 52.6 / 1.227 / 1.023 | -0.002 [-0.06, 0.061] 0.513 | -0.45 | -0.17, 0.926 | -9.08 | 4 / 1 | 14 / 6 |
| EXH-07 | 30.0 / 0.324 / -4.527 | 30.0 / 0.33 / -4.577 | 20.0 / 0.33 / -2.911 | -0.038 [-0.114, 0.021] 0.887 | -1.16 | -0.215, 0.971 | -9.96 | 0 / 0 | 5 / 0 |
| EXH-08 | 30.0 / 0.131 / -8.109 | 30.0 / 0.265 / -6.66 | 30.0 / 0.323 / -3.978 | -0.069 [-0.17, 0.001] 0.973 | -2.83 | -0.245, 0.984 | -11.42 | 0 / 0 | 7 / 0 |
| EXH-09 | 30.0 / 0.182 / -5.48 | 30.0 / 0.351 / -4.433 | 20.0 / 0.201 / -3.475 | -0.046 [-0.121, 0.008] 0.946 | -1.85 | -0.223, 0.976 | -10.57 | 0 / 0 | 5 / 0 |
| TRL-01 | 37.0 / 1.617 / 8.576 | 37.0 / 1.573 / 7.961 | 38.5 / 1.447 / 5.868 | 0.01 [-0.207, 0.215] 0.454 | 2.39 | -0.088, 0.910 | -4.47 | 2 / 0 | 4 / 27 |
| TRL-02 | 41.7 / 1.872 / 12.798 | 37.5 / 1.869 / 12.57 | 33.3 / 1.758 / 10.047 | 0.031 [-0.214, 0.273] 0.386 | 1.9 | -0.056, 0.762 | -1.84 | 2 / 0 | 9 / 24 |
| TRL-03 | 34.6 / 1.326 / 4.538 | 34.6 / 1.282 / 3.919 | 36.0 / 1.181 / 2.374 | -0.028 [-0.232, 0.16] 0.599 | 2.39 | -0.131, 0.958 | -4.47 | 2 / 0 | 4 / 26 |
| TRL-04 | 40.8 / 1.391 / 15.595 | 42.9 / 1.516 / 19.03 | 45.8 / 1.407 / 14.719 | -0.119 [-0.507, 0.276] 0.719 | -1.03 | -0.21, 0.857 | -3.13 | 0 / 0 | 6 / 14 |
| TRL-05 | 39.1 / 1.254 / 11.287 | 39.1 / 1.378 / 15.321 | 41.3 / 1.175 / 8.178 | -0.17 [-0.592, 0.247] 0.779 | -4.45 | -0.255, 0.894 | -5.62 | 0 / 0 | 10 / 15 |
| TRL-06 | 34.0 / 1.031 / 1.434 | 36.2 / 1.054 / 2.449 | 41.3 / 1.22 / 7.97 | -0.228 [-0.621, 0.154] 0.875 | -1.96 | -0.327, 0.940 | -7.28 | 0 / 0 | 5 / 13 |
| M4H-01 | 54.5 / 1.127 / 7.71 | 52.9 / 1.127 / 7.753 | 53.4 / 1.122 / 7.98 | 0.014 [-0.219, 0.257] 0.449 | 1.0 | -0.113, 0.810 | -5.39 | 5 / 0 | 3 / 56 |
| M4H-02 | 48.3 / 1.209 / 13.247 | 47.7 / 1.237 / 14.316 | 45.1 / 1.268 / 16.276 | 0.037 [-0.233, 0.33] 0.399 | -2.09 | -0.079, 0.709 | -4.78 | 5 / 0 | 4 / 53 |
| M4H-03 | 43.4 / 1.172 / 10.908 | 45.5 / 1.406 / 22.906 | 42.2 / 1.25 / 14.373 | 0.017 [-0.268, 0.309] 0.448 | -3.02 | -0.097, 0.763 | -6.07 | 4 / 0 | 4 / 53 |
| M4H-04 | 55.3 / 1.121 / 1.396 | 52.6 / 1.102 / 1.236 | 52.6 / 1.173 / 2.121 | 0.008 [-0.086, 0.1] 0.406 | 0.4 | -0.163, 0.920 | -8.48 | 0 / 0 | 1 / 11 |
| M4H-05 | 44.7 / 0.919 / -1.092 | 44.7 / 0.919 / -1.074 | 44.7 / 1.022 / 0.287 | -0.02 [-0.117, 0.075] 0.649 | 0.39 | -0.185, 0.948 | -8.5 | 0 / 0 | 1 / 12 |
| M4H-06 | 44.7 / 1.074 / 1.002 | 44.7 / 1.089 / 1.169 | 44.7 / 1.208 / 2.729 | -0.005 [-0.109, 0.105] 0.523 | 1.66 | -0.168, 0.927 | -7.35 | 0 / 0 | 1 / 13 |

- **Cash competition is small, as assumed.** v12's long book holds 9.8 % of equity on average on bear days
  (90th percentile 40 %) against 51 % on bull days. Adding a short sleeve reduced at most 5 orders and skipped at
  most 2 over the window.
- **Add-on means "more RS-1".** Every RSF trade overlaps an RS-1 short in the same coin (for example 29 of 29 for
  RSF-12). Positive add-on figures for RSF variants therefore mostly measure a larger RS-1 position, not a new
  edge. No add-on has P(no gain) below 0.05 (best: RSF-02, 0.09).
- **Replacement of RS-1 is worse** for every configuration except RSF-02 (+0.018) and the duplicate RSF-14.
  RS-1 itself adds +0.177 Sharpe to the long book on this window.
- **Fragility to the fill time.** For the 1R variants a one-hour later fill moves the total by up to 8 points of
  equity (RSF-13: 11.6 % to 19.2 %) because single trades flip between stop and target. With 30-40 trades the
  result depends on a handful of paths.

## 5. Robustness (tier D)

Family-best by the frozen rule (highest Wilson lower bound; no family had a configuration meeting P1, P3, P4 and
P5, so the fallback pool of configurations with at least 20 trades and a profit was used):

| Family-best | Random twins: pnl mean / p95 (candidate, percentile) | Random twins: win rate mean / p95 (candidate, percentile) | R1 | R2 | Deflated Sharpe N = 357 (round-2 threshold) | Sharpe 95 % CI |
|---|---|---|---|---|---|---|
| RS-1 (reference) | 2.02 / 14.24 (19.52, 98.3) | 41.9 / 55.9 (52.8, 89.7) | yes | yes | 0.14 (0.01) | not recomputed here; Sharpe 0.87 |
| RSF-12 | 1.19 / 10.13 (9.07, 91.7) | 53.8 / 67.9 (65.5, 91.0) | no | yes | 0.09 (0.01) | [-0.45, 1.77] |
| EXH-03 | -0.96 / 9.07 (1.58, 62.7) | 46.6 / 60.0 (45.2, 43.0) | no | no | 0.01 (0.00) | [-0.93, 1.20] |
| TRL-04 | 9.70 / 24.47 (16.56, 79.0) | 37.8 / 50.0 (40.8, 68.7) | no | no | 0.02 (0.00) | [-0.69, 1.12] |
| M4H-01 | -0.44 / 10.92 (11.38, 95.0) | 51.2 / 56.3 (54.5, 85.3) | no | no | 0.03 (0.00) | [-0.56, 1.24] |

- **RS-1 is the only rule above its random baseline** (98th percentile of total pnl). None of the new
  family-bests is.
- **The 1R hit rate is a property of the market state, not of the entry.** Random shorts in the bear state with
  RSF-12's stop, 1R target and time exit win 53.8 % of the time on average and 67.9 % at the 95th percentile.
- PBO (CSCV, 6 blocks): 0.25 over all 37 configurations; by family RSF 0.90, EXH 0.75, TRL 0.40, M4H 0.40. Which
  RSF filter looks best is noise. White's Reality Check against cash over the 37: p = 0.41.
- Deflated Sharpe is at most 0.14 everywhere (RS-1 included). The multiple-testing burden of 357 trials is not
  cleared by any short book, as in rounds 2 and 3.
- Sensitivity of the shortlist: RSF-12 keeps PF >= 1.2 in 5 of 6 perturbations (SMA60 drops to 14 trades, PF 1.14);
  M4H-01 in 0 of 6 (PF 1.09-1.19). R4 fails for both (one coin above 60 % of the pnl).
- Random twins of TRL-04 and M4H-01 realise fewer trades than the candidate (35 against 49, 170 against 191)
  because of the spacing rule; this does not change a verdict.

Shortlist frozen in the registry (note `R4-SHORTLIST`) before tiers V / H were opened: **M4H-01 and RSF-12**.
Neither was eligible by rule; they filled the two slots through the fallback rule and could end at most
INCONCLUSIVE.

## 6. Validation run (one run; V is contaminated, H is spent)

Bear days: V 481, H 96. Add-on / replacement columns compare the joint account with v12. For the RS-1 rows
"add-on" means RS-1 twice and "replacement" means RS-1 as a separate sleeve (about zero by construction).
D rows come from the continuous run and include trades opened in D and closed in V (M4H-01: 194 against 191).

| candidate | tier | trades | / bear month | win % | 95 % CI | PF | expectancy % eq | sum pnl % eq | max DD % | streak | worst % eq | stress sum % | add-on dSharpe (P no gain) | replacement dSharpe (P no gain) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| RS1 | D | 36 | 1.74 | 52.8 | [37.0, 68.0] | 2.443 | 0.5423 | 19.524 | -6.0 | 4 | -2.203 | 18.834 | 0.114 (0.12) | 0.014 (0.29) |
| RS1 | V | 34 | 2.15 | 50.0 | [34.1, 65.9] | 2.266 | 0.5144 | 17.49 | -5.59 | 3 | -1.649 | 16.488 | -0.005 (0.53) | -0.005 (0.57) |
| RS1 | H | 3 | 0.95 | 0.0 | [0.0, 56.1] | 0.0 | -0.9766 | -2.93 | -2.9 | 3 | -1.203 | -3.044 | -0.222 (1.00) | 0.031 (0.18) |
| RS1 | V+H | 37 | 1.95 | 45.9 | [31.0, 61.6] | 1.869 | 0.3935 | 14.561 | -5.59 | 5 | -1.649 | 13.444 | -0.03 (0.68) | -0.001 (0.48) |
| RS1 | ALL | 73 | 1.84 | 49.3 | [38.2, 60.5] | 2.126 | 0.4669 | 34.084 | -6.0 | 5 | -2.203 | 32.278 | 0.04 (0.25) | 0.007 (0.34) |
| M4H-01 | D | 194 | 9.36 | 53.6 | [46.6, 60.5] | 1.165 | 0.0512 | 9.924 | -10.99 | 7 | -1.483 | 6.153 | 0.014 (0.45) | -0.113 (0.81) |
| M4H-01 | V | 180 | 11.39 | 50.0 | [42.8, 57.2] | 0.913 | -0.0318 | -5.733 | -16.5 | 11 | -1.819 | -10.539 | -0.159 (0.86) | -0.283 (0.96) |
| M4H-01 | H | 31 | 9.83 | 54.8 | [37.8, 70.8] | 1.349 | 0.1079 | 3.345 | -4.15 | 4 | -1.324 | 2.431 | 0.151 (0.36) | 0.375 (0.18) |
| M4H-01 | V+H | 211 | 11.13 | 50.7 | [44.0, 57.4] | 0.968 | -0.0113 | -2.388 | -16.72 | 11 | -1.819 | -8.109 | -0.122 (0.82) | -0.203 (0.90) |
| M4H-01 | ALL | 405 | 10.2 | 52.1 | [47.2, 56.9] | 1.055 | 0.0186 | 7.536 | -18.92 | 11 | -1.819 | -1.955 | -0.055 (0.72) | -0.156 (0.94) |
| RSF-12 | D | 29 | 1.4 | 65.5 | [47.3, 80.1] | 2.007 | 0.3127 | 9.067 | -4.57 | 4 | -2.203 | 8.433 | 0.056 (0.14) | -0.097 (0.82) |
| RSF-12 | V | 24 | 1.52 | 50.0 | [31.4, 68.6] | 1.478 | 0.182 | 4.367 | -3.82 | 3 | -1.179 | 3.592 | 0.014 (0.36) | -0.109 (0.90) |
| RSF-12 | H | 2 | 0.63 | 0.0 | [0.0, 65.8] | 0.0 | -0.8634 | -1.727 | -1.72 | 2 | -0.954 | -1.805 | -0.129 (1.00) | 0.122 (0.02) |
| RSF-12 | V+H | 26 | 1.37 | 46.2 | [28.8, 64.5] | 1.243 | 0.1016 | 2.641 | -4.07 | 4 | -1.179 | 1.787 | -0.003 (0.53) | -0.081 (0.85) |
| RSF-12 | ALL | 55 | 1.39 | 56.4 | [43.3, 68.6] | 1.59 | 0.2129 | 11.708 | -4.57 | 4 | -2.203 | 10.219 | 0.027 (0.20) | -0.087 (0.92) |

- **M4H-01**: loses on V (-5.7 % of equity, PF 0.91, 50.0 % wins, 11 consecutive losses, -10.5 % at stress costs).
- **RSF-12**: profitable on V (+4.4 %, PF 1.48) but the win rate is 50.0 % (CI 31-69 %), not the 65.5 % of
  development; V rule "win rate >= 55 %" is missed. H: 2 trades, both stopped (no information by rule).
  As a replacement for RS-1 it lowers the account Sharpe on D (-0.10) and on V (-0.11).
- **RS-1** (reference): V 34 trades, 50.0 % wins, PF 2.27, +17.5 %; H 3 trades, all stopped, -2.9 %.
  All periods together: 73 trades, 49.3 % wins (CI 38-61 %), PF 2.13, +34.1 % of equity, trade-level t 2.31.

## 7. Verdicts

| Candidate | Rule in one line | Trades D / V / H | Win rate D (95 % CI) | Win rate V (95 % CI) | PF D / V / H | Max DD D / V | Trades per bear month D / V | Verdict |
|---|---|---|---|---|---|---|---|---|
| **RSF-12** | RS-1 entry only when ATR14 / close is below its 100-day median; target 1R; stop 5-day high; 15 days | 29 / 24 / 2 | 65.5 % (47.3-80.1) | 50.0 % (31.4-68.6) | 2.01 / 1.48 / 0.00 | -4.6 % / -3.8 % | 1.40 / 1.52 | **INCONCLUSIVE**: misses P1, P2, P5, P7, R1, R4 on D; win rate not replicated on V; not better than RS-1 |
| **M4H-01** | daily bear state + 4h failed rally at the 4h SMA50; stop 2-day high; target 1R; 7 days | 194 / 180 / 31 | 53.6 % (46.6-60.5) | 50.0 % (42.8-57.2) | 1.17 / 0.91 / 1.35 | -11.0 % / -16.5 % | 9.36 / 11.39 | **FAIL**: PF below 1.2 on D, loss on V |
| other RSF (12 configurations) | RS-1 with one filter or a filter score | 19-42 / not looked at | 51-63 % | - | 1.55-2.70 on D | -3.6 % .. -6.6 % | 0.9-2.0 | INCONCLUSIVE, not selected (none meets P2) |
| RSF-03, RSF-05, RSF-09 | volume filter (2R), slope filter (2R), volume filter (1R) | 17, 16, 20 / not looked at | 41 %, 50 %, 45 % | - | 1.71, 1.10, 1.12 on D | -6.8 %, -4.6 %, -8.9 % | 0.8, 0.8, 1.0 | FAIL (win rate below 50 % or PF below 1.2) |
| EXH (9) | exhaustion-of-rally shorts | 10-42 / not looked at | 30-65 % | - | 0.14-1.10 on D | -4.7 % .. -10.0 % | 0.5-2.0 | FAIL (all) |
| TRL (6) | long-hold trailing-stop shorts | 24-49 / not looked at | 34-42 % | - | 1.05-1.92 on D | -9.4 % .. -30.0 % | 1.2-2.4 | FAIL (all; win rate below 50 %) |
| M4H-02 .. 06 | 4h timing, other targets / trigger | 38-174 / not looked at | 45-55 % | - | 0.97-1.27 on D | -4.3 % .. -15.1 % | 1.8-8.4 | FAIL (all 5: win rate below 50 % or PF below 1.2) |
| **RS-1** (live, reference) | failed rally at the falling SMA50, target 2R | 36 / 34 / 3 | 52.8 % (37.0-68.0) | 50.0 % (34.1-65.9) | 2.44 / 2.27 / 0.00 | -6.0 % / -5.6 % | 1.74 / 2.15 | unchanged: paper trial, modest evidence |

D statuses of the 37 configurations by the frozen rule: 24 FAIL, 13 INCONCLUSIVE, 0 NEEDS MORE DATA, 0 PASS.

## 8. Comparison with RS-1

| | RS-1 | RSF-12 | M4H-01 |
|---|---|---|---|
| Win rate D / V | 52.8 % / 50.0 % | 65.5 % / 50.0 % | 53.6 % / 50.0 % |
| Profit factor D / V | 2.44 / 2.27 | 2.01 / 1.48 | 1.17 / 0.91 |
| Total pnl, % of equity, D / V / H | +19.5 / +17.5 / -2.9 | +9.1 / +4.4 / -1.7 | +9.9 / -5.7 / +3.3 |
| Expectancy per trade, % of equity, D / V | 0.54 / 0.51 | 0.31 / 0.18 | 0.05 / -0.03 |
| Above random entries (D) | yes, 98th percentile | no, 92nd | no, 95.0 |
| Better than RS-1 by the frozen rule (D, V) | - | no, no | no, no |

RS-1 is not a high-win-rate rule and cannot be turned into one by the filters tested. It wins about half the
time and makes its money because winners are about twice the size of losers. That is the profile that survived
development, validation and the random baseline; the "win more often" variants give up more than they gain.

## 9. Recommendation

1. **Do not add or change a short strategy.** Keep RS-1 unchanged in the paper trial. No implementation sketch is
   given because nothing passed.
2. **Do not move RS-1's target to 1R to "win more often".** It was tested (RSF-13): +7 points of hit rate, -40 %
   of profit, and the result becomes sensitive to one hour of fill time.
3. Expectation for the owner: a selective daily short rule on these 4 coins produces about **2 trades per bear
   month** with about **50 % winners** and losses of about 0.8 % of equity each (worst seen -2.2 %); losing
   streaks of 3-5 are normal (RS-1 lost 3 in a row in 2026H2). "Almost always wins" is not available on this
   data at any trade frequency tested.
4. If the owner still prefers a smoother short book, the only honest lever found is size (half size halves both
   the pnl and the drawdown; round 2), not a different entry.
5. **Stop testing short variants on this data.** 357 trials have been spent; each further one lowers the
   credibility of whatever is found. New evidence should come from forward data after 2026-12-21 (RS-1's own
   paper trades).

## 10. Limitations

- Small samples: three bear episodes in D, 16-42 trades for the daily rules; confidence intervals on win rates
  are 30 points wide. A true 60 % win rate cannot be excluded for some RSF variants; it also cannot be shown.
- V was seen by earlier research and H is spent; a failure there is informative, a pass would have been weak.
- Four correlated coins: up to four shorts can stop out together (RS-1's worst week on D: -3.7 % of equity).
- Costs are assumed (CONSERVATIVE), not measured; funding is taken from history; 1x isolated perp, no leverage.
- The add-on comparison runs the candidate as a separate sleeve, so it can short a coin RS-1 is already short
  (overlap counts are in the table); a live implementation would have to choose one position per coin.
- The win-rate rules are the researcher's translation of the owner's wish. A different translation (for example
  55 % with a 2 : 1 payoff) would not change the ranking: nothing beats RS-1.
- The Python environment had to be rebuilt for this round (Python 3.12.16, numpy 2.2.1, pandas 2.2.3); the
  reconciliation tests of the engine against the round-2 figures pass in it.

## 11. Reproduce

```
python research/r4_freeze.py          # rules + 37 configurations into the registry
python research/tests/test_r4.py      # RS-1 identity, truncation invariance, helpers, budget (about 27 min)
python research/r4_run.py             # Phase B, about 4 min
python research/r4_robust.py          # Phase C, about 15 min; writes the shortlist note
python research/r4_validate.py        # Phase D, the single validation run
python research/r4_tables.py && python research/make_registry_md.py
```

Results: `research/results/r4/` (`dev_results.json`, `robust_results.json`, `validation_results.json`,
`tables.md`, `dev_returns.csv`, `trades/`). Registry: `research/registry/trials.jsonl` (entries FREEZE-R4,
R4-SHORTLIST, VL-R4-M4H-01, VL-R4-RSF-12, R4-FINAL), view in `research/registry/REGISTRY.md`.
Seeds: bootstrap 7; random twins 4000 + i. Data manifest `82729b3d…65cd`.
