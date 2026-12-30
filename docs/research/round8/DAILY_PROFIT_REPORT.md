# Round 8: a trade every day and a profit every day?

Date 2026-12-30. Paper research only. Nothing in `src/`, the database, Docker or the active strategy was touched.
Every number below is produced by the code in `research/` (`r8_*.py`) and is in
`research/results/r8/summary.json` / `tables.md`; none is estimated by hand.

## 1. Answer

**No. No tested strategy is profitable on every day, and none passes the rules frozen before the run.**

Owner's question: with the market falling, is there a strategy that enters a trade every day and makes sure every
day is profitable, even if the profit is very small?

- 28 configurations in 3 families were registered before any result. **0 of 28** have every active day positive.
  **0 of 28** pass the frozen "daily-profit profile". The highest share of positive days over the full history
  (2019-09-11 .. 2026-12-21) is **79.1 %** (CAR-10), so the best case still loses on about one day in five.
- The most any configuration achieved is 3 calendar months in which every active day was positive, out of 88
  months.
- The only family with a positive result is **funding carry** (long spot + short perp of the same coin, no price
  exposure). BTC carry held all the time (CAR-01) was positive on **77.0 %** of 2 659 days and earned **5.6 % a
  year** on the account, with a worst day of -0.56 % and a maximum drawdown of -1.27 %. The yield has fallen:
  16.5 % in 2021, 2.5 % in 2025, 1.3 % in 2026 to 21 December.
- **Shorting every day in the bear regime loses money.** The reference rule (IDS-02) won on 43.4 % of its days and
  lost 68.8 % of the account over the full history after costs. Fees and slippage alone were 146 % of equity.
- **A small target with a wide stop wins almost every trade and still loses.** SCP-07 won **97.9 %** of 2 082
  trades and lost 50.3 % of the account: the average win was 0.028 % of equity, the average loss 2.73 %.
- The existing v12 strategy is positive on only 51.1 % of its active days and RS-1 on 47.6 %, yet both make money.
  The share of winning days is the wrong target. What matters is the size of the losses compared with the wins.

Verdicts under the frozen rules: **CAR INCONCLUSIVE, IDS FAIL, SCP FAIL.** A grid family was not tested (section 9).

Recommendation: change nothing in the bot. No candidate qualifies for a trial under the frozen rules. Carry is the
only one worth a passive paper-shadow, and only if the owner wants a low-yield market-neutral sleeve (section 8).

## 2. How the request was made measurable (frozen before any run)

"Guaranteed profit every day" does not exist for anything that takes price risk. The rules were written to the
hash-chained registry as entry **FREEZE-R8** (text: `research/r8_freeze.py`) before the first backtest.

- Day = UTC day, equity marked at 00:00 UTC. Positive day = active day with net return > 0 after fees, slippage
  and funding. Active day = a position was open, something traded, or funding was paid or received.
- Cost scenario for decisions: CONSERVATIVE. Spot 20.5 bps per side, perp 15.5 bps per side. A carry round trip
  pays both legs twice: 72 bps of the leg notional. Stress = 1.5 x. Normal costs are reported.
- Tiers: D = 2019-09-11 .. 2022-12-31 (development). V = 2023-01 .. 2026-06 is contaminated and H = 2026-07-01 ..
  2026-12-21 is spent by earlier rounds. They are a consistency check here, not clean out-of-sample data. All tiers
  come from one full-history run (`VL-R8-FULL`).

| Rule | Requirement |
|---|---|
| E0 every day | 100 % of active days positive (the literal request) |
| D1 activity | active on at least 50 % of the scope days (all days for carry, bear days for the shorts) |
| D2 positive days | at least 60 % of active days positive and Wilson 95 % lower bound at least 55 % |
| D3 profit | net > 0, winning days / losing days at least 1.3, bootstrap P(Sharpe <= 0) < 0.05 |
| D4 tail | worst day no worse than -1.5 %, worst month -3 %, max drawdown -6 %, worst day at most 15 average winning days |
| D5 streak | at most 7 losing active days in a row |
| D6 cost, delay | at 1.5 x costs and with +1 h delay: net > 0 and at least 55 % positive days |
| D7 bear 2022 | inside 2021-12-01 .. 2022-12-31: net > 0 and at least 55 % positive days |
| V1 validation | V: net > 0, at least 55 % positive days, worst day -1.5 %, drawdown -6 %; H: net >= 0 |

PASS = D1..D7 and V1. FAIL = on D net <= 0, or positive days < 50 %, or day profit factor < 1.1; or net <= 0 on V.
INCONCLUSIVE = everything else. Rule D4 exists because a high share of winning days bought with rare large losses
was declared not acceptable in advance.

## 3. The families

| Family | Idea | Configurations |
|---|---|---|
| CAR | Funding carry: long spot + short 1x perp in equal units. 48 % of equity per leg. Always on, or only while the trailing 3 / 7 / 30-day funding is above 0 / 5 / 10 % a year. | 10 |
| IDS | One short per coin per day while BTC is at or below its SMA100, entered at 00:00, 08:00 or 13:00 UTC, closed by 23:00 UTC the same day (stop, optional target). | 10 |
| SCP | Short with a 0.5-1 % target and a 3-25 % stop, held up to 1-30 days, bear regime (SCP-08 without the regime filter). | 8 |

Reference configurations, fixed before the run: CAR-04, IDS-02, SCP-04. Each has 4 registered perturbations.

## 4. Results by family

Full history 2019-09-11 .. 2026-12-21 (2 659 days, 1 208 of them bear days), CONSERVATIVE costs.

| Config | What it is | Positive days | Avg day | Per year | Net | Max DD | Worst day | Losing streak | Trades | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| CAR-01 | BTC carry, always on | 77.0 % | +1.49 bps | +5.57 % | +48.4 % | -1.27 % | -0.56 % | 9 days | 1 position, 37 resizes | INCONCLUSIVE |
| CAR-04 | 4 coins, on while 7-day funding > 0 (reference) | 69.1 % | +0.80 bps | +2.95 % | +23.6 % | -2.55 % | -0.48 % | 9 days | 158 round trips | INCONCLUSIVE |
| CAR-06 | 4 coins, on while 30-day funding > 0 | 74.6 % | +1.11 bps | +4.13 % | +34.3 % | -0.58 % | -0.48 % | 9 days | 38 round trips | INCONCLUSIVE |
| CAR-10 | BTC + ETH, 7-day filter (highest share) | 79.1 % | +1.25 bps | +4.68 % | +39.5 % | -1.90 % | -0.63 % | 11 days | 61 round trips | INCONCLUSIVE |
| CAR-02 | 4 coins, always on | 64.3 % | +0.74 bps | +2.72 % | +21.6 % | -6.86 % | -4.17 % | 25 days | 4 positions, 227 resizes | INCONCLUSIVE |
| IDS-02 | daily short, coin below falling SMA50 (reference) | 43.4 % | -3.88 bps | -14.79 % | -68.8 % | -76.0 % | -5.15 % | 11 days | 3 112 | FAIL |
| IDS-06 | same, only after a green day (best of family on D) | 44.7 % | -2.26 bps | -8.39 % | -47.2 % | -56.4 % | -4.03 % | 11 days | 1 417 | FAIL |
| SCP-04 | target 0.5 %, stop 5 %, up to 5 days (reference) | 72.6 % | -4.14 bps | -14.19 % | -67.2 % | -67.9 % | -4.30 % | 9 days | 2 745 | FAIL |
| SCP-02 | target 0.5 %, stop 5 %, same day (highest share on D) | 77.0 % | -4.59 bps | -15.58 % | -70.9 % | -71.2 % | -4.30 % | 4 days | 3 112 | FAIL |
| SCP-07 | target 0.5 %, stop 25 %, up to 30 days | 64.0 % | -2.41 bps | -9.15 % | -50.3 % | -55.0 % | -5.84 % | 9 days | 2 082 | FAIL |
| v12 | active strategy (benchmark) | 51.1 % | +15.61 bps | +68.03 % | +4 284 % | -25.3 % | -10.40 % | 16 days | 350 | benchmark |
| RS-1 | short book of v12 alone (benchmark) | 47.6 % | +1.28 bps | +4.55 % | +38.3 % | -6.0 % | -3.60 % | 9 days | 73 | benchmark |
| do nothing | cash | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 | benchmark |

RS-1 in this run: 73 trades, 49.3 % wins, profit factor 2.13, the same as the known figures. All 28
configurations are in `results/r8/tables.md` sections 2-6.

By tier (positive days / per year):

| Config | D 2019-09 .. 2022 | V 2023 .. 2026-06 | H 2026-07 .. 12-21 | Bear episode 2021-12 .. 2022-12 |
|---|---|---|---|---|
| CAR-01 | 74.1 % / +8.14 % | 78.5 % / +3.62 % | 85.6 % / +2.48 % | 69.4 % / +1.97 % |
| CAR-04 | 68.4 % / +5.60 % | 69.1 % / +0.81 % | 74.1 % / +0.75 % | 58.9 % / -1.05 % |
| CAR-06 | 72.7 % / +6.66 % | 75.5 % / +2.11 % | 79.9 % / +1.76 % | 65.4 % / +0.65 % |
| CAR-10 | 76.1 % / +7.54 % | 81.4 % / +2.45 % | 83.9 % / +1.66 % | 65.8 % / -1.10 % |
| CAR-02 | 61.5 % / +4.00 % | 64.6 % / +1.63 % | 81.0 % / +1.89 % | 45.5 % / -5.68 % |
| IDS-02 | 45.9 % / -11.24 % | 41.2 % / -21.87 % | 39.0 % / +21.21 % | 46.1 % / -20.70 % |
| SCP-04 | 80.9 % / -7.30 % | 63.6 % / -20.61 % | 68.8 % / -11.15 % | 78.5 % / -15.97 % |
| v12 | 53.3 % / +96.51 % | 49.3 % / +48.01 % | 48.3 % / +43.81 % | 48.6 % / -13.57 % |
| RS-1 | 49.8 % / +5.83 % | 47.2 % / +4.86 % | 15.4 % / -5.99 % | 51.2 % / +11.98 % |

### 4.1 Carry (CAR): INCONCLUSIVE

- It is the only family with a positive result, and the result is statistically solid: CAR-01 has a Newey-West t
  of 6.62 on D, and the p-value multiplied by all 443 trials of the program is 8.2e-09.
- It is not a daily profit. BTC funding was negative on 12.4 % of the days (22.0 % of bear days, 4.5 % of other
  days). The daily mark also moves with the spot-perp gap, so CAR-01 had a positive net day on 77.0 % of days
  although funding was positive on 87.6 %. On bear days CAR-01 was positive 68.2 % of the time and earned 0.35 bps
  a day; on other days 84.3 % and 2.43 bps.
- No carry configuration passes. CAR-01 misses rule D4 by a small margin (its worst day costs 15.8 average winning
  days; the limit is 15). CAR-06 misses only D5 (9 losing days in a row; the limit is 7). CAR-04 and CAR-10 lose
  money in the 2022 bear episode. CAR-05, CAR-07 and CAR-09 lose money in 2023-2026 and FAIL.
- **Filtering by trailing funding does not help.** Switching the pair on and off costs 72 bps each time. CAR-04
  collected 36.5 % in funding and paid 15.6 % in costs; only 27.8 % of its 158 round trips made money. Holding BTC
  all the time (CAR-01) collected 41.9 % and paid 2.0 %. The slow 30-day filter (CAR-06) is the only filter that
  comes close to always-on.
- **Altcoin carry has a real tail.** Always-on carry on all 4 coins (CAR-02) lost 4.17 % in one day (2022-11-10)
  and 5.2 % in one month. SOL funding in the data reached -17.2 % in a single day and -35.5 % in one month in
  November 2022. BNB funding was negative in every month of the 2022 bear episode.
- **The yield is shrinking.** CAR-01 by year: 2020 +8.5 %, 2021 +16.5 %, 2022 +1.7 %, 2023 +4.0 %, 2024 +6.1 %,
  2025 +2.5 %, 2026 +1.3 %. In the current stretch (tier H) it earned 1.17 % in 174 days.
- Weekly and monthly view of CAR-01: 88.5 % of weeks and 92.0 % of months positive, worst month -0.56 %.
  Longest winning streak 53 days, longest losing streak 9 days.
- Margin: the largest rise of the mark price between two daily checks was 43.6 % for BTC and 78.1 % in the 4-coin
  runs. A 1x isolated short is liquidated near +95 %, so the daily check was enough in this history, with little
  room to spare on altcoins.
- The 4 perturbations of CAR-04 (lookback 5 or 10 days, resize band 15 % or 35 %) all stay positive with a
  positive-day share within 5 points (66.4-69.7 % on D).

### 4.2 Daily intraday short (IDS): FAIL

- All 10 configurations FAIL. On D, 9 of 10 lose money and none reaches 52 % positive days. The best on D, IDS-06,
  made +0.9 % in 3.3 years and then lost 44.7 % in V.
- IDS-02 over the full history: 3 112 trades, 43.4 % wins, profit factor 0.84, longest run of losing trades 21,
  worst trade -3.86 % of equity. With normal costs instead of conservative it still loses 36.8 %.
- In the current bear stretch (tier H, 96 bear days) IDS-02 made +9.6 % with 39.0 % positive days. This is one
  short period after losses of 32.6 % (D) and 57.8 % (V), and it is the opposite of "profit every day": most days
  lost and a few large days paid. It is not evidence of an edge.
- The 4 perturbations of IDS-02 all lose (-29 % to -34 % on D).
- A daily round trip costs 31 bps of the notional. Round 4 already found no daily or 4h short rule that beats
  random entries; entering every day multiplies the cost.

### 4.3 Small target, wide stop (SCP): FAIL

This is the "wins almost every day until one day takes it back" pattern, measured.

| Config | Trades | Trades won | Average win | Average loss | Loss / win | Worst trade | Net (full) |
|---|---|---|---|---|---|---|---|
| SCP-02 (0.5 % / 5 %, same day) | 3 112 | 85.3 % | +0.028 % | -0.43 % | 15 x | -1.33 % | -70.9 % |
| SCP-04 (0.5 % / 5 %, 5 days) | 2 745 | 91.5 % | +0.028 % | -0.77 % | 28 x | -1.33 % | -67.2 % |
| SCP-05 (0.5 % / 10 %, 10 days) | 2 450 | 95.1 % | +0.027 % | -1.36 % | 50 x | -2.59 % | -64.5 % |
| SCP-07 (0.5 % / 25 %, 30 days) | 2 082 | 97.9 % | +0.028 % | -2.73 % | 97 x | -6.32 % | -50.3 % |
| SCP-08 (no bear filter) | 7 500 | 94.8 % | +0.029 % | -1.43 % | 49 x | -2.89 % | -97.2 % |

(Wins and losses are in % of account equity; one position is at most 25 % of equity.)

- All 8 configurations FAIL. The share of positive days is high (62-77 % over the full history, up to 83.6 % on
  D), which is exactly what the owner asked for, and every one of them loses 50-97 % of the account.
- A 0.5 % target leaves about 0.19 % of the notional after 31 bps of costs. One average losing trade erases 15 to 97
  average winning trades. One bad day of SCP-02 costs 52.6 average winning days.
- With normal instead of conservative costs some configurations are positive on D (SCP-07 +23.0 %), and all are
  negative over the full history (SCP-07 -22.4 %). The result does not depend on the cost assumption.
- The 4 perturbations of SCP-04 all lose (-19 % to -28 % on D).

## 5. Evidence and multiple testing

- Cumulative N after this round: **443** (403 + 28 configurations + 12 perturbations).
- Holm-adjusted p over the 28 configurations (mean daily return on D, Newey-West lag 10): below 0.01 for 9 of the
  10 carry configurations (CAR-02 0.33), 1.0 for every IDS and SCP configuration.
- Bonferroni with N = 443: CAR-01 8.2e-09, CAR-06 6.9e-06, CAR-10 1.1e-04, CAR-04 1.9e-03.
- Deflated Sharpe with the round's own trial variance: 0.015 for CAR-01 and 0.0 for the rest. The threshold Sharpe
  is 9.86 because the round mixes carry (Sharpe 4-8) with losing directional rules, which inflates the variance.
  Against the round-2 threshold Sharpe of 2.03 the PSR is 0.999 or higher for 9 carry configurations (CAR-02: 0.34). This second figure was
  not in the frozen rules and is given for context only.
- Reality Check versus cash: p = 0.46. The test uses raw mean returns and is dominated by the high-volatility
  losing rules, so it says little about a low-volatility carry.
- PBO (CSCV, 6 blocks): 0.0 over all configurations and within CAR.
- The carry return is not a discovered pattern that could be noise. It is a known payment (funding) whose size
  changes with the market. The uncertainty is about its future level, not about whether it existed.

## 6. Comparison with doing nothing, v12 and RS-1

- Doing nothing earns 0 and never has a losing day. IDS and SCP are worse than doing nothing.
- BTC carry (CAR-01) beats doing nothing by 5.6 % a year over the full history, by 2.5 % in 2025 and by 1.3 % in
  2026. A risk-free USD
  interest rate is not in the data snapshot, so carry was not compared with simply holding dollars at interest.
- v12 earned 68.0 % a year with only 51.1 % positive days and a -25.3 % drawdown. RS-1 earned 4.5 % a year with
  47.6 % positive days. Neither is a "daily profit" strategy and neither needs to be.
- In the current bear stretch (tier H): v12 +18.9 %, RS-1 -2.9 % (3 trades), CAR-01 +1.2 %.

## 7. What is and is not achievable

- Not achievable: a profit every day. The closest result is about 4 positive days in 5.
- Not achievable with these rules: a daily directional trade that pays its costs. Every such rule tested loses.
- Achievable: a high share of positive days with a small, shrinking yield and small losses (BTC carry). About 9 of
  10 months were positive. This needs both a spot and a perp position, so it is a different kind of system from
  the current bot.
- Achievable but harmful: a very high share of winning trades (up to 97.9 %) by taking small profits and large
  losses. This loses money.

## 8. Paper-shadow trial?

- Under the frozen rules: **no candidate.** A trial was foreseen only for a PASS, and there is none.
- IDS and SCP: no. They fail on development data before any correction.
- Carry: optional, owner's decision. If the owner wants a low-yield market-neutral sleeve, the simplest variant
  (CAR-01, BTC only, always on) could be tracked passively on paper from public funding data. At
  the 2025-2026 level that means about 1.3-2.5 % a year on the account, positive on about 4 days in 5, not every
  day.
  A filter on trailing funding should not be added (section 4.1). Altcoins should not be included.
- Nothing was implemented. Implementing or activating anything in the bot needs the owner's approval.

## 9. Limitations

- Grid / range trading was not tested. The engine fills market orders at the next 1h open and cannot model a
  ladder of resting limit orders honestly. A short grid has the same payoff shape as SCP (many small wins, rare
  large losses when price leaves the range), so the SCP result is the relevant warning.
- Tiers V and H were already used by earlier rounds. There is no clean out-of-sample period; clean forward data
  starts after 2026-12-21.
- Execution is on 1h bars with next-open fills. Faster intraday rules (minutes) were not tested and would pay the
  same costs more often.
- Carry model: square-root market impact is omitted (account of 10 000 USDT). Each resize resets the perp margin
  to 1x, which stands for a free transfer between the spot and futures wallets. Exchange risk, a perp price
  detached from spot for long periods and funding-interval changes beyond the recorded history are not modelled.
- The 95 % interval of a positive-day share treats days as independent. Carry days are autocorrelated, so those
  intervals are too narrow.
- `r8_run.py` was executed twice. The second execution changed only the margin monitor (mark price instead of
  last price, after a single bad ETH perp print on 2020-03-13) and added descriptive columns. All profiles, rule
  outcomes and statuses were identical (registry note `R8-RUN-NOTE`).
- A bug was caught by the truncation test before the registered run: the ATR stop was added on misaligned
  indexes. It was fixed before any result was produced.

## 10. Reproduce

```
python research/r8_freeze.py
python research/tests/test_r8.py
nice -n 19 python research/r8_run.py && python research/r8_tables.py
python research/make_registry_md.py
```

Files: `research/r8_core.py`, `r8_freeze.py`, `r8_run.py`, `r8_tables.py`, `tests/test_r8.py`; results in
`research/results/r8/` (`summary.json`, `tables.md`, `config_table.csv`, `daily_returns.csv`, `funding_stats.csv`).
Data manifest `82729b3d507fe0ad…`. Seeds: bootstrap 7.
