# Data Quality Report (Phase 0 audit)

Audit date 2026-12-22. Read-only SQL on production plus `docs/research/phase0_scripts/` on a CSV export.
Each finding gives the check that produced it. Severity is for **research use**, not for the live bot.

## Summary

| # | Finding | Severity |
|---|---|---|
| 1 | Candles are internally consistent: no duplicates, no OHLC violations, 1h aggregates reproduce 4h and 1d | good |
| 2 | Independent Binance download for 2026-07-01..12-20 matches the DB exactly (1d) | good |
| 3 | 27-28 gaps in 1h series (129 missing 1h bars for BTC/ETH), all exchange outages of 2017-2023 | medium |
| 4 | 113 partial candles (outage bars that closed early) are stored as normal closed bars | medium |
| 5 | **`indicators.ema_200` is not a pure function of the candles**: frozen rows from three backfill generations | **high for anything that reads the `indicators` table** |
| 6 | Funding: complete at 8h cadence, but no mark price before 2023-10-31; extreme episodes are real | medium |
| 7 | Order-book data: 29 hours only | high for cost calibration |
| 8 | Early history is illiquid (BNB 2017: median 1h quote volume 0.04 M USDT) | medium |
| 9 | Fee schedules unconfirmed and undefined before 2020-01-01 | medium |
| 10 | No survivorship-free universe: four coins chosen today | high for interpretation |

## 1. Structural checks on candles

- Duplicates on `(symbol, timeframe, open_time)`: **0**.
- `high < low`, `high < max(open, close)`, `low > min(open, close)`, non-positive prices: **0** rows in all 12 series.
- Zero-volume bars: 14 rows, all 1h, all flat (`open = high = low = close`, `trades_count = 0`), all inside
  exchange outages (2017-08-19, 2017-09-09, 2017-11-23, 2019-06-07, 2021-02-11, 2023-03-24).
- Cross-timeframe consistency (SQL in `phase0_scripts/queries.sql`): for every day that has 24 hourly bars,
  the 1d open/high/low/close/volume equal the aggregate of the 1h bars: 0 mismatches in 3,384 (BTC), 3,384
  (ETH), 3,304 (BNB), 2,313 (SOL) full days. Same for 4h vs 1h: 0 mismatches, except **one** ETH 4h bar
  (2017-09-09 20:00, open 298.62 vs 298.76 from 1h; one of the hourly bars is a zero-trade filler).
- `is_closed = false` on exactly one row per series (the forming candle). `indicators` has no row for an
  unclosed candle and no closed candle lacks an indicator row (both queries returned 0).

## 2. Independent source check

`prior_research/verify/fetch.py` downloaded Binance 1d klines for 2026-07-01..2026-12-20 separately on
2026-12-21. Compared with the DB: 173 rows per symbol, **0 mismatches** in open/high/low/close/volume for all
four symbols. The earlier history was not re-downloaded in this audit; its only check is internal consistency.

The research CSV exports of rounds 1 and 2 equal the DB (24 files, 0 OHLC mismatches), so the prior research
ran on the same numbers that are in the DB today.

## 3. Gaps

Query: `lag(open_time)` per series, rows where the step differs from the bar length.

| Series | Gaps | Missing bars | Largest gap |
|---|---|---|---|
| BTC 1h, ETH 1h | 28 | 129 | 34 h (2018-02-08 00:00 -> 02-09 10:00) |
| BNB 1h | 27 | 122 | 34 h |
| SOL 1h | 10 | 20 | 5 h |
| BTC 4h, ETH 4h | 9 | 17 | 32 h |
| BNB 4h | 8 | 16 | 32 h |
| SOL 4h, all 1d | 0 | 0 | - |

The gaps hit all listed symbols at the same times (Binance maintenance or outages: 2017-09-06, 2018-01-04,
2018-02-08, 2018-06-26/27, 2018-07-04, 2018-10-19, 2018-11-14, 2019-03-12, 2019-05-15, 2019-08-15,
2019-11-13, 2019-11-25, 2020-02-09, 2020-02-19, 2020-03-04, 2020-04-25, 2020-06-28, 2020-11-30, 2020-12-21,
2020-12-25, 2021-02-11, 2021-03-06, 2021-04-20, 2021-04-25, 2021-08-13, 2021-09-29, 2023-03-24). The last
gap is 2023-03-24; 2024-2026 are complete.

Research implications:
- Rolling windows counted in bars silently span less or more wall-clock time across a gap. The app's
  indicator engine does this (it treats the series as contiguous).
- No trading was possible during an outage. A backtest that holds a stop through a gap must fill at the first
  bar after the gap, not at the stop level.
- 30 of 3,414 BTC days do not have 24 hourly bars.

## 4. Partial candles

113 stored candles have a `close_time` earlier than a full bar (44 at 1h, 66 at 4h, 3 at 1d), for example
the 1d bar of 2018-02-08 for BTC/ETH/BNB closes at 00:28 UTC: it contains 28 minutes of trading. They are
marked `is_closed = true` and get indicator rows like any other bar. Their volume and range are not
comparable to full bars. A research loader should carry a `bar_complete` flag
(`close_time - open_time = bar length - 1 ms`).

## 5. The `indicators` table is not reproducible from the candles

Check (`audit_checks.py` section 1, `ind_diff.py`, `ind_diff2.py`): recompute every indicator from the full
closed-candle history with the app's own pure function `compute_indicator_frame`
(`app/collector/indicator_engine.py:104`) and compare with the stored rows.

Result: EMA20, RSI, ATR and volume ratio match to rounding. EMA50 and MACD differ slightly in a few places.
**EMA200 differs materially**:

| Series | Rows with EMA200 off by > 0.1 % | > 1 % | Max error | Price-vs-EMA200 flag differs |
|---|---|---|---|---|
| BTC 1d | 1,245 of 3,215 | 374 | **14.9 %** | 29 rows |
| SOL 1d | 815 of 2,125 | 331 | 7.9 % | 15 |
| ETH 1d | 402 | 91 | 3.4 % | 3 |
| BNB 1d | 512 | 30 | 1.3 % | 3 |
| BTC 4h | 887 of 20,269 | 219 | 5.9 % | 41 |
| ETH 1h | 567 of 81,613 | 143 | 4.5 % | 53 |
| BTC 1h | 514 | 54 | 1.8 % | 38 |

Affected windows for BTC 1d: 2019-04-21..2020-09-26, 2021-07-19..2023-08-24, 2025-07-09..2026-12-20.
The latest rows have converged (error 0.0 % today).

Cause: the engine freezes any row whose indicators are all non-NULL
(`indicator_engine.py:12-14, 167-175, 203-209`). History was backfilled in several generations (live start,
then from 2021-01-01, then from 2017). Each generation seeded EMA200 from its own first 200 bars, and those
rows were never recomputed after older candles arrived. `STEP_3_REPORT.md:148` mentions this for 1h/4h rows;
it is wider than stated there (1d rows are the worst), and the statement "identical values" in
`LEARNING_REVIEW_AND_PROTOCOL_V2.md:10` holds only for incremental updates, not for the stored history.

Impact:
- The in-app PULLBACK backtester and the edge study read these rows (`backtester.py:178-214`). In the
  protocol-v2 development window (2021-07..2026-06) BTC 1d EMA200 is off by more than 1 % on 257 days and
  the "price above EMA200" condition differs on 28 days; SOL 205 days / 14 flips. The v1-v4 results were
  produced with these inputs. The conclusion "no edge" is unlikely to change (the errors are in a slow
  filter), but the runs are not exactly reproducible from candles alone.
- The live v12 strategy is **not** affected: it computes its SMAs from candles (`sma_trend.py:65-68`).
- Research rounds 1 and 2 are not affected: they computed features from the CSV candles.

Rule for the new program: **never read the `indicators` table; compute every feature from candles.**

## 6. Funding rates

- Cadence: every interval is 8 h for BTC, ETH and BNB (0 gaps longer than 8 h). SOL has 98 two-hour and 3
  four-hour intervals, all between 2022-11-09 and 2022-11-18 (Binance shortened the interval during the FTX
  collapse). No gap longer than 8 h in any symbol.
- Mean rate per event by year (bps): BTC 2019 0.68, 2020 1.57, 2021 2.80, 2022 0.38, 2023 0.72, 2024 1.09,
  2025 0.47, 2026 0.31. SOL 2020 -1.14, 2021 2.61, 2022 **-3.25**, 2023 0.12, 2024 1.24, 2025 0.03, 2026 -0.01.
  BNB is negative on average in 2022-2025.
- Extremes are real events, not errors: SOL -0.75 % per 8 h on 2021-01-06/07; SOL **-2.0 % per 2 h** on
  2022-11-09/10 (a short paid about 24 % per day); BNB -0.58 % on 2020-03-13. `|rate| >= 0.3 %`: SOL 40 events,
  BNB 12, ETH 5, BTC 2.
- `mark_price` missing before 2023-10-31: funding cash flows before that date are computed on the spot 1h
  close. Perp/spot basis at daily closes (from the round-2 perp klines, not in the DB) was usually small
  (median -4 bps, 1st-99th percentile about -9..+18 bps for BTC/ETH, -28..+28 for SOL) but reached
  **-1,690 bps for SOL** (November 2022), -127 bps BNB, +180 bps BTC. A short simulated on spot prices is
  wrong by that amount on those days.

## 7. Order-book data and what it says about costs

29 hours (2026-12-21 04:25 -> 2026-12-22 09:36), 351-353 spot and 311-313 perp snapshots per symbol.
Computed from the stored levels (walk the book for a market order, cost versus mid):

| Market | Symbol | Half-spread median (bps) | Cost vs mid, 2.5k USDT (median / p95) | 25k USDT (median / p95) |
|---|---|---|---|---|
| SPOT | BTC | 0.001 | 0.001 / 0.010 | 0.001 / 0.67 |
| SPOT | ETH | 0.034 | 0.034 / 0.47 | 0.034 / 1.09 |
| SPOT | SOL | 0.87 | 0.87 / 0.88 | 0.87 / 2.13 |
| SPOT | BNB | 1.13 | 1.13 / 1.14 | 1.54 / 2.92 |
| PERP | BTC | 0.011 | 0.011 / 0.011 | 0.011 / 0.15 |
| PERP | ETH | 0.034 | 0.034 / 0.034 | 0.034 / 0.26 |
| PERP | SOL | 0.87 | 0.87 / 0.88 | 0.87 / 1.17 |
| PERP | BNB | 0.11 | 0.11 / 0.66 | 0.78 / 1.86 |

Reading: at the paper account's size (10,000 USDT equity, positions up to 2,500 USDT) spread plus book-walk
cost is about 0-1.2 bps per side in this sample. **Fees dominate** (10 bps spot taker, unconfirmed). But this
is one calm 29-hour window in December 2026. It says nothing about 2017-2022, about stress, or about the
minutes around a daily close. Top-50 depth is also too shallow for BTC spot above about 100k USDT (99 of 706
simulated 100k orders did not fill inside 50 levels), which is a depth-limit artefact.

## 8. Liquidity through time

Median 1h quote volume (million USDT) by year: BTC 0.38 (2017), 9.0 (2018), 22 (2020), 106 (2021), 47 (2023),
40 (2026). BNB 0.04 (2017), 0.61 (2018), 2.0 (2020), 24 (2021), 2.65 (2026). SOL 0.13 (2020), 7.3 (2021),
7.1 (2026). A 2,500 USDT order was a material share of an hourly bar for BNB in 2017 and SOL in 2020.
Flat cost assumptions understate costs in those periods. BNB's first stored 1h bar (2017-11-06 03:00) has a
260 % high/low range; ETH has a 114 % range bar on 2017-08-22. Listing-week bars should be excluded.

## 9. Extreme bars

1h bars with |return| > 15 % or range > 30 % occur on known dates only (2017 listing weeks, 2018-01-16/17,
2020-03-12/13, 2021-05-19, 2021-09-07 for SOL, etc.). 1d bars with range > 50 %: 35 rows, the largest
are the listing bars and 2020-03-12, 2021-05-19, 2022-11-09 (SOL -42 %). They are consistent across
timeframes (section 1), so they are treated as real. Any strategy whose result depends on a handful of these
bars must be reported as such.

## 10. Fees

All eight fee rows are unconfirmed third-party figures effective from 2020-01-01. Before that date the app
has **no** fee schedule: `fee_terms_resolver` raises `NO_FEE_SCHEDULE` (`app/costs/service.py:375`), so the
in-app backtester cannot price a trade in 2017-2019 at all. Historical fee tiers are not stored.

## 11. Selection and survivorship

The universe (BTC, ETH, SOL, BNB) was chosen in 2026 from coins that are large today. SOL rose about
113x in 2021 and BNB about 13.7x (computed from 1d closes). Any long-biased rule looks good on such a panel.
Daily returns are highly correlated (2020-08 onward: BTC-ETH 0.81, others 0.56-0.65, average 0.65), which
gives an effective number of independent assets of about 1.4 (N / (1 + (N-1) * rho)). Four coins are not
four independent tests.

## 12. Time and timestamps

- Stored in UTC (`timestamptz`). Daily bars close at 00:00 UTC.
- `is_closed` is set from the **local clock** at upsert time (`collector_service.py:233`), not from exchange
  time. Harmless for history; for the live bot a wrong system clock could close a bar early.
- The 1d collector runs hourly and the scan every 10 minutes (`data_scheduler.py:352, 356`), so the live bot
  can learn of a daily close up to about 70 minutes late. Research that fills at "the next daily open" is
  faster than the live system. See `EXISTING_STRATEGY_AUDIT.md`.
