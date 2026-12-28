# Round 7 — the frozen strategy v12 with 2x and 3x leverage (diagnostic)

Date: 2026-12-28. Data anchor: 2026-12-21 (nothing later is loaded). Registry entry: `LEV-R7-V12`
(`engine_check`, round 7; no configuration added, cumulative N stays 403). Code: `research/r7_leverage.py`,
tests: `research/tests/test_r7.py`, result files: `research/results/r7/`.

This is a **diagnostic for information**, not a strategy trial: no parameter was searched or selected, v12 is not
changed, and the bot stays paper-only. Nothing here is a recommendation to trade real money.

## 1. Short answer

1. **Leverage does not multiply the result proportionally.** Over 2020-09-15 .. 2026-12-21 (conservative costs) v12
   made 77 % a year unleveraged, 125 % at 2x and 154 % at 3x (long book leveraged). Risk grew faster than return:
   maximum drawdown -25 % -> -50 % -> -66 %, the Sharpe ratio fell 1.91 -> 1.68 -> 1.59, the worst month went from
   -11 % to -22 % and -32 %, and the time spent under water grew from 523 to about 725 days.
2. **Where the missing return goes:** funding paid by the longs (5.8 % of equity a year at 1x, 9.8 % at 2x, 12.5 % at
   3x; 11 % / 19 % / 22 % a year in the 2020-2022 bull-and-bust window), higher trading costs (3.3 -> 4.7 -> 7.0 % a
   year) and volatility drag. Just moving the longs from spot to a 1x perp, without any leverage, already costs about
   4.4 % a year of log return (77 % -> 70 % CAGR).
3. **Liquidations:** none at 2x (the closest any 2x long came to its liquidation price was 28 % away). At 3x one long
   was liquidated — SOL on 2025-10-10 21:00 UTC, when the mark price dropped 35 % below the entry inside a single
   hour and came back; the position lost its whole margin (14 % of the account) while the unleveraged trade lost about
   2 %. Three more 3x longs came within 1-7 % of liquidation (BNB Feb 2020, SOL May 2021, BNB Sep 2020), and with a
   one-hour execution delay the May 2021 SOL trade is liquidated too. All of them are SOL or BNB.
4. **Risk of a deep drawdown over four years** (bootstrap, assuming the historical edge persists): P(drawdown >= 50 %)
   is 0.3 % unleveraged, 33 % at 2x and 79 % at 3x; P(>= 80 %) is 0 %, 0.2 % and 4.8 %. If the edge disappears, 2x has a
   58 % and 3x an 82 % chance of an 80 % drawdown within four years (unleveraged: 9 %).
5. **What is defensible on this evidence:** 3x is not — a single wick removed 14 % of the account and the path was
   one tick away from several more. 2x survived every observed event with a wide liquidation buffer, but it turns a
   25 % drawdown strategy into a 50 % drawdown strategy and its extra return depends entirely on the historical edge
   continuing. The mildest variant measured, 2x on BTC and ETH longs only (SOL / BNB unleveraged on spot), gave 95 %
   a year with a -40 % drawdown and no liquidation near-miss. Whether any of this is worth it is the owner's decision.

## 2. What was simulated

| id | longs | shorts (RS-1) |
|---|---|---|
| BASE | spot, 1x — v12 as benchmarked and as the live paper bot | isolated perp, 1x |
| P1 | isolated perp, 1x (shows the cost of the instrument alone) | 1x |
| L2 / L3 | isolated perp, 2x / 3x | 1x |
| L2B / L3B | isolated perp, 2x / 3x | 2x / 3x |
| L2BE / L3BE | BTC and ETH on perp at 2x / 3x, SOL and BNB on spot at 1x | 1x |

Rules common to all variants (nothing tuned):

* Signals, sizing and exits are the frozen v12 (`strategies.v12_sleeves`): daily SMA50 long with entry notional
  `min(25 %, 10 % / sigma30)` of equity per coin, RS-1 short. A leveraged position has notional = L x that amount and
  posts margin = notional / L, i.e. **the margin equals the cash the unleveraged strategy would have spent**. The 25 %
  cap and the daily trim cap scale with L (cap on notional = L x 25 % of equity).
* Execution as in `engine.py`: decisions on closed daily bars, fill at the next 1h open, intrabar stops on the 1h grid.
  `simulate_lev` is a port of `engine.simulate`; in the BASE configuration it reproduces the engine to 7e-16 on every
  daily return (tested), so all numbers are tied to the benchmarked baseline.
* Perp longs fill and mark on perp 1h klines (so the perp-spot basis is in the result), pay funding from the stored
  funding history every 8 hours (`units x rate x mark`; a negative rate is received), and pay the perp taker fee plus
  the engine's spread / slippage / impact model on the leveraged notional. Scenarios: conservative (decision
  scenario), normal, stress.
* Margin must be available: free balance = wallet - posted margins; unrealised profit of an isolated position cannot
  be used. An entry that does not fit is scaled down (6 entries at 2x, 17 at 3x in the main run; none skipped).
* No margin is ever added to a position and nothing is re-leveraged inside a trade: a winning position's effective
  leverage falls, a losing position's rises.

### Assumptions

| item | value |
|---|---|
| Window (main) | 2020-09-15 .. 2026-12-21: first day on which all four perps have klines and funding (SOL perp listed 2020-09-14). Tier D = 2020-09-15 .. 2022-12-31, V = 2023-01-01 .. 2026-06-30, H = 2026-07-01 .. 2026-12-21. All variants, including BASE, are run on this same window |
| Window (secondary) | "staggered" from 2019-09-11 (BTC perp), each coin joining when its perp is listed; the baseline is restricted the same way |
| Before the perps existed | not observable, not simulated (2017-08 .. 2019-09 is missing from every number here) |
| Margin mode | isolated, per position |
| Maintenance margin rate | BTC, ETH 0.5 %; SOL, BNB 1.0 % of notional (first tier, Binance-like; **assumed, not checked against the exchange's current table**). Liquidation distance from entry without funding: 2x -49.7 % / -49.5 %, 3x -33.0 % / -32.7 % |
| Liquidation trigger | 1h mark-price low (long) or high (short); perp last price where the mark kline is missing (before 2019-12-23) |
| Liquidation loss | the whole remaining margin (the residual maintenance margin is assumed to be consumed by the liquidation fee: 0.5-1 % of notional) |
| Funding | paid funding is taken from the isolated margin (moves the liquidation price closer); received funding goes to the free balance |
| Costs | `engine.COSTS`: perp taker 0.05 % + 0.105 % spread/slippage per side (conservative), 10k USDT account for impact |
| Equity marks | daily at 00:00 UTC; intraday drawdowns are deeper than the daily figures |

## 3. Results — conservative costs

Funding = funding paid by the longs, % of equity per year. Costs = fees + spread + slippage + impact, % of equity per
year. "Worst trade" = worst single trade in % of the equity at its entry. P(DD>=50 %) = four-year bootstrap (section 5).

### Full window 2020-09-15 .. 2026-12-21

| variant | CAGR % | total % | Sharpe | vol % | max DD % | longest underwater (days) | worst month % | worst trade % eq | liquidations | funding %/yr | costs %/yr | P(DD>=50 %) 4y | P(DD>=80 %) 4y |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BASE | 77.3 | 3,534 | 1.91 | 32.9 | -25.3 | 523 | -10.9 (2024-04) | -2.2 | 0 | 0.0 | 3.3 | 0.3 % | 0.0 % |
| P1 | 69.8 | 2,665 | 1.76 | 33.2 | -25.5 | 523 | -11.0 (2024-04) | -2.2 | 0 | -5.8 | 2.7 | 0.5 % | 0.0 % |
| L2 | 125.2 | 16,153 | 1.68 | 58.6 | -49.9 | 725 | -21.8 (2021-05) | -4.4 | 0 | -9.8 | 4.7 | 32.9 % | 0.2 % |
| L3 | 153.7 | 34,207 | 1.59 | 76.8 | -65.8 | 730 | -31.7 (2022-11) | -14.2 | 1 | -12.5 | 7.0 | 79.3 % | 4.8 % |
| L2B | 137.3 | 22,488 | 1.75 | 59.2 | -44.6 | 721 | -17.5 (2021-05) | -4.4 | 0 | -9.8 | 5.3 | 27.3 % | 0.1 % |
| L3B | 177.7 | 60,410 | 1.70 | 78.0 | -58.1 | 722 | -24.6 (2022-11) | -14.2 | 1 | -12.5 | 8.6 | 74.0 % | 2.9 % |
| L2BE | 94.6 | 6,401 | 1.70 | 45.0 | -40.2 | 722 | -14.7 (2022-11) | -4.1 | 0 | -6.7 | 4.0 | 7.6 % | 0.0 % |
| L3BE | 112.6 | 11,238 | 1.64 | 55.5 | -52.0 | 730 | -19.8 (2022-11) | -6.1 | 0 | -9.1 | 4.9 | 27.6 % | 0.2 % |

The total-return column compounds a 2021 in which the unleveraged strategy made +525 %; it is an in-sample number
(v12 was chosen on tier D) and should not be read as an expectation.

### Tier D (2020-09-15 .. 2022-12-31)

| variant | CAGR % | Sharpe | max DD % | worst month % | worst trade % eq | liq. | funding %/yr | costs %/yr |
|---|---|---|---|---|---|---|---|---|
| BASE | 144.0 | 2.49 | -25.3 | -9.3 | -2.2 | 0 | 0.0 | 2.5 |
| P1 | 124.1 | 2.25 | -25.5 | -9.2 | -2.2 | 0 | -11.0 | 2.0 |
| L2 | 226.6 | 2.06 | -49.9 | -21.8 | -4.1 | 0 | -18.7 | 3.5 |
| L3 | 294.7 | 2.02 | -65.8 | -31.7 | -6.2 | 0 | -22.5 | 4.8 |
| L2B | 257.1 | 2.18 | -44.6 | -17.5 | -4.4 | 0 | -18.7 | 4.0 |
| L3B | 360.5 | 2.19 | -58.1 | -24.6 | -6.6 | 0 | -22.5 | 5.9 |
| L2BE | 164.2 | 2.13 | -40.2 | -14.7 | -4.1 | 0 | -11.2 | 3.0 |
| L3BE | 185.6 | 1.99 | -52.0 | -19.8 | -6.1 | 0 | -14.8 | 3.7 |

### Tier V (2023-01-01 .. 2026-06-30; contaminated — seen in earlier rounds)

| variant | CAGR % | Sharpe | max DD % | worst month % | worst trade % eq | liq. | funding %/yr | costs %/yr |
|---|---|---|---|---|---|---|---|---|
| BASE | 48.0 | 1.50 | -17.9 | -10.9 | -2.2 | 0 | 0.0 | 3.9 |
| P1 | 45.0 | 1.42 | -19.0 | -11.0 | -2.2 | 0 | -2.8 | 3.1 |
| L2 | 80.6 | 1.40 | -33.8 | -17.0 | -4.4 | 0 | -4.9 | 5.6 |
| L3 | 92.0 | 1.28 | -47.1 | -20.3 | -14.2 | 1 | -7.0 | 8.4 |
| L2B | 88.7 | 1.47 | -31.3 | -17.0 | -4.4 | 0 | -4.9 | 6.2 |
| L3B | 108.0 | 1.37 | -41.8 | -20.4 | -14.2 | 1 | -7.0 | 10.2 |
| L2BE | 61.9 | 1.40 | -27.7 | -14.5 | -2.8 | 0 | -4.3 | 4.7 |
| L3BE | 76.1 | 1.38 | -36.0 | -17.3 | -4.2 | 0 | -6.1 | 5.8 |

In V the step from 2x to 3x added 11 points of CAGR (80.6 -> 92.0) for 13 more points of drawdown and one liquidation.

### Tier H (2026-07-01 .. 2026-12-21; 174 days, spent; annualised figures of a half year are noisy)

| variant | return over the window % | CAGR % | Sharpe | max DD % | worst month % | liq. | funding %/yr | costs %/yr |
|---|---|---|---|---|---|---|---|---|
| BASE | 18.9 | 43.8 | 1.40 | -11.0 | -8.6 | 0 | 0.0 | 3.2 |
| P1 | 18.1 | 41.7 | 1.34 | -11.2 | -8.7 | 0 | -2.1 | 2.5 |
| L2 | 35.8 | 90.0 | 1.48 | -18.8 | -15.1 | 0 | -3.7 | 4.5 |
| L3 | 49.6 | 132.9 | 1.52 | -24.0 | -19.7 | 0 | -4.9 | 7.2 |
| L2B | 31.7 | 78.3 | 1.35 | -18.9 | -15.1 | 0 | -3.7 | 5.2 |
| L3B | 40.1 | 103.0 | 1.33 | -24.2 | -19.9 | 0 | -4.9 | 9.2 |
| L2BE | 29.6 | 72.4 | 1.49 | -14.2 | -10.7 | 0 | -2.5 | 3.7 |
| L3BE | 40.8 | 105.0 | 1.58 | -16.3 | -12.0 | 0 | -3.5 | 4.5 |

### Per-year returns % (conservative; 2020 = from 15 September, 2026 = to 21 December)

| variant | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|
| BASE | 39.4 | 524.5 | -11.0 | 107.4 | 53.4 | 27.6 | 15.5 |
| P1 | 36.0 | 425.0 | -10.7 | 103.7 | 46.2 | 26.8 | 14.8 |
| L2 | 77.2 | 1122.5 | -30.2 | 267.8 | 69.5 | 47.6 | 16.8 |
| L3 | 122.3 | 1852.2 | -46.1 | 437.6 | 64.9 | 47.4 | 12.3 |
| L2B | 77.2 | 1231.7 | -21.3 | 260.0 | 78.6 | 53.8 | 22.9 |
| L3B | 122.3 | 2091.0 | -31.6 | 417.2 | 80.5 | 59.0 | 22.4 |
| L2BE | 84.7 | 556.4 | -23.3 | 152.3 | 65.1 | 36.7 | 22.7 |
| L3BE | 142.5 | 595.4 | -34.0 | 203.4 | 78.2 | 45.4 | 29.6 |

Leverage amplified the good years (2021, 2023) and the bad one (2022: -11 % -> -30 % -> -46 %). In 2024-2026 the 3x
long book was no better than the 2x one (64.9 / 47.4 / 12.3 against 69.5 / 47.6 / 16.8), and in 2026 it was worse
than no leverage at all (12.3 against 15.5).

### Cost scenarios and the variant closest to the live bot (full window)

| variant | normal: CAGR % / Sharpe / max DD % | stress: CAGR % / Sharpe / max DD % | no trim + 1h delay (conservative): CAGR % / Sharpe / max DD % / liq. / worst month % |
|---|---|---|---|
| BASE | 79.4 / 1.94 / -24.3 | 74.5 / 1.85 / -26.5 | 82.7 / 1.77 / -27.7 / 0 / -12.0 |
| P1 | 71.9 / 1.80 / -24.5 | 67.6 / 1.72 / -26.5 | 74.2 / 1.60 / -28.1 / 0 / -15.6 |
| L2 | 129.3 / 1.71 / -48.9 | 120.0 / 1.63 / -51.1 | 120.8 / 1.61 / -51.9 / 0 / -23.5 |
| L3 | 159.0 / 1.62 / -65.0 | 145.2 / 1.55 / -67.0 | 141.1 / 1.52 / -67.9 / 2 / -36.3 |
| L2B | 141.9 / 1.79 / -43.3 | 131.2 / 1.71 / -46.1 | 131.9 / 1.68 / -45.9 / 0 / -19.3 |
| L3B | 183.9 / 1.73 / -56.9 | 166.7 / 1.64 / -59.9 | 162.6 / 1.62 / -61.4 / 2 / -32.2 |
| L2BE | 97.6 / 1.74 / -39.2 | 90.8 / 1.66 / -41.4 | 96.0 / 1.64 / -42.3 / 0 / -16.2 |
| L3BE | 116.7 / 1.67 / -51.0 | 107.5 / 1.59 / -53.2 | 111.3 / 1.59 / -54.0 / 0 / -22.0 |

Per-year returns of the no-trim + 1h-delay variant:

| variant | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|
| BASE | 51.9 | 593.6 | -10.7 | 133.1 | 39.2 | 25.2 | 14.5 |
| L2 | 94.4 | 1077.6 | -31.6 | 281.8 | 47.6 | 41.7 | 14.9 |
| L3 | 138.9 | 1425.3 | -49.2 | 451.0 | 56.1 | 41.5 | 10.7 |
| L2B | 94.4 | 1158.5 | -21.5 | 274.2 | 53.7 | 45.9 | 21.4 |
| L3B | 138.9 | 1633.9 | -36.4 | 429.1 | 68.3 | 49.1 | 22.0 |

In the configuration closest to the live bot the leveraged variants lose more than the baseline does: BASE gains
5 points of CAGR from not trimming, L2 loses 4 and L3 loses 13 (and takes a second liquidation). All per-tier tables
for every scenario are in `research/results/r7/tables.md`.

### Staggered window from 2019-09-11 (conservative)

| variant | CAGR % | Sharpe | max DD % | worst month % | worst trade % eq | liq. | funding %/yr |
|---|---|---|---|---|---|---|---|
| BASE | 68.0 | 1.79 | -25.3 | -11.0 | -3.4 | 0 | 0.0 |
| P1 | 60.2 | 1.63 | -25.5 | -11.0 | -3.8 | 0 | -6.0 |
| L2 | 106.3 | 1.55 | -49.9 | -21.8 | -7.6 | 0 | -10.3 |
| L3 | 130.4 | 1.49 | -65.8 | -31.7 | -14.2 | 1 | -13.3 |
| L2B | 115.6 | 1.62 | -44.6 | -20.9 | -7.6 | 0 | -10.3 |
| L3B | 148.3 | 1.57 | -58.2 | -27.1 | -14.2 | 1 | -13.3 |

The March 2020 crash did not hurt: v12 held no long on 12 March 2020 (prices were already below their SMA50). The
extra year adds one event that matters: a 3x BNB long opened on 2020-02-11 ended 1.0 % above its liquidation price
(mark low -28.7 % from entry) and cost 11.5 % of the account even without being liquidated.

## 4. Liquidations and near misses

Every liquidation recorded (file `research/results/r7/liquidations.csv`):

| run | variant | time (UTC) | coin | entry | liquidation price | margin lost, % of equity |
|---|---|---|---|---|---|---|
| conservative / normal / stress / staggered | L3, L3B | 2025-10-10 21:00 | SOL long 3x (opened 2025-10-02) | 221.92 | 149.59 | 14.0 |
| no trim + 1h delay | L3, L3B | 2025-10-10 21:00 | SOL long 3x | 219.69 | 148.09 | 13.8 |
| no trim + 1h delay | L3, L3B | 2021-05-23 00:00 | SOL long 3x (opened 2021-05-21 01:00) | 45.68 | 30.78 | 4.7 |

The 2025-10-10 hour in the data: SOL mark price open 196.60, **low 143.83**, close 190.90 (perp last price low 141.28,
spot low 168.79). On daily bars this is an ordinary bad day; on the mark price inside the hour it is -35 % from the
entry. A daily-bar check cannot see it — this is why the earlier quick check ("0 of 346 entries reached -30 %") was too
optimistic.

Trades that came closest to liquidation (buffer = how much further the mark price had to move, at its worst point):

| variant | book | trades | liquidated | within 10 % of liquidation | closest cases (buffer) |
|---|---|---|---|---|---|
| L2 | long | 247 | 0 | 0 | SOL 2025-10 (28 %), SOL 2021-05 (39 %), BNB 2020-09 (43 %) |
| L3 | long | 247 | 1 | 3 | SOL 2025-10 (liquidated), SOL 2021-05 (4.1 %), BNB 2020-09 (7.0 %), SOL 2020-11 (11 %) |
| L3, staggered | long | 268 | 1 | 3 | adds BNB 2020-02 (1.0 %) |
| L2B | short | 68 | 0 | 0 | SOL 2024-08 (57 %) |
| L3B | short | 68 | 0 | 2 | SOL 2024-08 (4.7 %), SOL 2022-07 (7.7 %), BTC 2022-11 (16 %) |

Adverse excursion of the 247 long trades on the mark price (1x perp run): median -3.6 %, 90th percentile -10.1 %,
99th percentile -26.1 %, worst -35.2 %. Number of these trades that reach the liquidation distance of a given
leverage (descriptive only; higher leverages were not simulated): 2x 0, 3x 1 (SOL), 4x 3 (2 SOL, 1 BNB), 5x 6
(5 SOL, 1 BNB), 7x 12, 10x 29 (16 SOL, 6 BTC, 4 BNB, 3 ETH). No BTC or ETH long reached the 5x distance.

Because v12 has no stop on its longs (it exits on a daily close below the SMA50), the liquidation price *is* the stop
of a leveraged long, and it sits exactly where a crash wick goes.

## 5. Bootstrap: drawdown and terminal wealth

Stationary bootstrap (mean block 10 days, 5,000 paths, seed 7) of the conservative daily returns of the full window,
over a four-year horizon (1,461 days).

| variant | max DD % median / 90th / 95th / 99th pct | P(DD>=30 %) | P(DD>=50 %) | P(DD>=80 %) | terminal wealth x: 5th / 50th / 95th pct | P(loss after 4y) |
|---|---|---|---|---|---|---|
| BASE | -24.9 / -34.9 / -38.4 / -45.7 | 23.7 % | 0.3 % | 0.0 % | 2.9 / 9.8 / 38 | 0.1 % |
| P1 | -25.9 / -36.3 / -40.0 / -47.4 | 28.1 % | 0.5 % | 0.0 % | 2.5 / 8.3 / 30 | 0.1 % |
| L2 | -45.3 / -60.6 / -65.1 / -73.9 | 97.1 % | 32.9 % | 0.2 % | 3.2 / 25.5 / 239 | 0.5 % |
| L3 | -58.9 / -75.4 / -79.7 / -87.5 | 100.0 % | 79.3 % | 4.8 % | 2.7 / 40.9 / 789 | 1.2 % |
| L2B | -43.6 / -58.1 / -62.9 / -71.2 | 96.2 % | 27.3 % | 0.1 % | 4.0 / 32.1 / 287 | 0.2 % |
| L3B | -56.6 / -72.5 / -76.9 / -84.5 | 100.0 % | 74.0 % | 2.9 % | 3.9 / 60.2 / 1,071 | 0.7 % |
| L2BE | -35.3 / -48.5 / -53.0 / -62.0 | 76.8 % | 7.6 % | 0.0 % | 3.0 / 14.5 / 79 | 0.2 % |
| L3BE | -43.7 / -58.5 / -63.6 / -72.8 | 95.4 % | 27.6 % | 0.2 % | 3.0 / 20.8 / 161 | 0.6 % |

Note the 5th percentile of terminal wealth: it is about the same (2.7-3.2x) for BASE, L2 and L3. Leverage widened the
upside of the distribution and deepened the path; it did not lift the bad outcomes.

The same horizon with the average daily return removed (a world in which v12 has **no edge** but the same
volatility; it shows what leverage does if the past does not repeat):

| variant | median max DD % | P(DD>=50 %) | P(DD>=80 %) | median terminal wealth x | P(loss after 4y) |
|---|---|---|---|---|---|
| BASE | -60.9 | 74.9 % | 8.6 % | 0.80 | 61 % |
| L2 | -82.7 | 99.0 % | 58.3 % | 0.50 | 69 % |
| L3 | -91.5 | 100.0 % | 82.4 % | 0.31 | 75 % |
| L2BE | -72.3 | 92.6 % | 29.5 % | 0.67 | 65 % |
| L3BE | -80.4 | 98.2 % | 51.0 % | 0.55 | 69 % |

Other bootstrap settings (sample-length horizon, mean block 30) are in `tables.md`; they do not change the picture
(P(DD>=50 %) over four years with block 30: 0.2 % / 30 % / 79 % for BASE / L2 / L3).

Limits of the bootstrap: it resamples the realised daily returns, so (a) it inherits the historical edge, including
2021, (b) it contains exactly the liquidation events that happened and cannot create new wicks, and (c) daily marks hide
intraday drawdowns. It understates tail risk for the leveraged variants.

Paired bootstrap against BASE on the same days: the Sharpe difference is negative for every leveraged variant with
a 95 % interval that excludes zero (L2 -0.23 [-0.35, -0.11], L3 -0.31 [-0.51, -0.12], L2BE -0.20 [-0.35, -0.05]); the
gain in annual log return is positive (L2 +0.24, L3 +0.36, L2BE +0.09).

## 6. Does leverage multiply the return?

| | BASE | L2 | L3 |
|---|---|---|---|
| CAGR % | 77.3 | 125.2 (1.6x) | 153.7 (2.0x) |
| annual log growth | 0.573 | 0.812 (1.4x) | 0.931 (1.6x) |
| volatility % | 32.9 | 58.6 (1.8x) | 76.8 (2.3x) |
| max drawdown % | -25.3 | -49.9 (2.0x) | -65.8 (2.6x) |
| worst month % | -10.9 | -21.8 (2.0x) | -31.7 (2.9x) |
| worst trade, % of equity | -2.2 | -4.4 (2.0x) | -14.2 (6.5x) |

Each extra turn of leverage bought less: the first added 0.24 of annual log growth, the second 0.12. Losses scale
with the leverage or faster; gains scale more slowly, because (1) the longs pay funding on the whole notional and
funding is highest exactly when the strategy is long (bull phases: 11 % a year at 1x in 2020-2022), (2) costs are
charged on the notional, (3) after a loss a leveraged account has to climb back from a lower base (volatility drag),
(4) a liquidation turns a temporary wick into a permanent loss, and (5) isolated margin caps the entries when the
wallet is tied up (17 scaled-down entries at 3x).

Volatility is below 2x / 3x of the baseline only because the short book stayed at 1x, winning positions de-lever as
they run, and the trim cap binds — not because the risk is smaller than it looks.

## 7. Which leverage is defensible, and under what conditions

This section describes what the backtest supports. It is not advice to trade real money.

* **3x (any variant with SOL / BNB): not supported.** One liquidation and three near misses in 247 trades, a second
  liquidation with a one-hour delay, a -66 % historical drawdown, a 79 % bootstrap chance of a 50 % drawdown in four
  years, and no gain over 2x in 2024-2026.
* **2x long book (L2):** no liquidation and a 28 % minimum buffer in six years, CAGR 125 % against 77 %. The price is a
  historical drawdown of -50 % (twice the baseline), about two years under water, a -30 % year in 2022 and a one-in-three
  bootstrap chance of a 50 % drawdown within four years. It is only better than the baseline if v12's edge persists at
  roughly its historical size; with no edge it loses about twice as fast.
* **2x on BTC and ETH only (L2BE):** the most conservative leveraged variant measured: CAGR 95 %, drawdown -40 %,
  worst month -15 %, no trade anywhere near liquidation (no BTC / ETH long ever reached even the 5x distance), funding
  6.7 % a year, bootstrap P(DD>=50 %) 8 %. The return gain over the baseline is modest (+17 points of CAGR for +15
  points of drawdown) and its Sharpe ratio is still lower than the baseline's.
* **Leveraging the short book as well (L2B / L3B)** looks better in the table because RS-1 was profitable in 2022,
  2025 and 2026, but the short book has only 68 trades, two 3x shorts ended within 8 % of liquidation, and in tier H
  the leveraged shorts reduced the result. The evidence for it is thin.
* Conditions that would have to hold for any of the above: isolated margin with nothing else in the account, the
  exchange's real maintenance-margin table and liquidation fee no worse than assumed, funding no higher than in
  2020-2026, and fills at the next hourly open. None of these is guaranteed, and the bot has never traded live.
* On risk-adjusted terms nothing beats the unleveraged baseline: every leveraged variant has a lower Sharpe ratio.
  Leverage here buys more return only by accepting proportionally more (2x) or disproportionately more (3x) loss.

## 8. Limits — what could not be computed

* No perp data before 2019-09 (BTC) .. 2020-09 (SOL): the 2018 bear market and the 2017 top are not in any leveraged
  number. The main window has a single full cycle and starts just before the strongest year in the data.
* v12 was selected on tier D; V is contaminated and H is spent. There is no untouched out-of-sample period for a
  leveraged variant, so these figures describe the past and are not an estimate of future returns.
* Liquidation is tested on 1h mark-price lows / highs. Real liquidation engines act on the live mark price; the 1h
  extreme captures it, but the maintenance-margin tiers, the liquidation fee and the insurance / ADL mechanics are
  simplified (whole margin lost). The maintenance rates are assumptions.
* Exchange outages, order rejection during crashes, and funding-rate caps or spikes outside the stored history are not
  modelled. Cross-margin was not simulated (it would avoid some isolated liquidations and expose the whole account
  instead).
* Equity is marked once a day; the intraday drawdown on 2025-10-10 and similar days is larger than reported.
* Leverages other than 1x, 2x and 3x were not simulated; the 4x-10x counts in section 4 are read off the 1x adverse
  excursions and ignore funding and compounding.

## 9. Reproduce

```
python research/r7_leverage.py                 # about 1 minute; writes research/results/r7/
pytest research/tests/test_r7.py               # 9 tests
```

`research/results/r7/`: `summary.json` (all metrics, bootstrap, near misses), `tables.md` (every table for every
scenario and tier), `daily_returns_cons.csv`, `liquidations.csv`, `trades_{P1,L2,L3,L3B}_cons.csv`.
