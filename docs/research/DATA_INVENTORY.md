# Data Inventory (Phase 0 audit)

Audit date: 2026-12-22 (about 09:40 UTC). Source: production Postgres (`investor_bot_db`), **read-only**
queries, plus a CSV export of `ohlcv_candles`, `indicators`, `funding_rates` and `market_snapshots` taken at
the same time into the session scratchpad (`research3/data/`, volatile).
sha256 of the export: `candles.csv 8f808d6c…2af34`, `funding.csv a3f3b360…d6044`, `indicators.csv d80cc1e1…d5cf6`.
Scripts that produced the numbers: `docs/research/phase0_scripts/`.

Everything here was measured. Nothing is assumed from documentation.

## 1. Tables (row counts from `pg_stat_user_tables`, approximate)

| Table | Rows | Note |
|---|---|---|
| `ohlcv_candles` | 386,621 | spot klines, 4 symbols x 3 timeframes |
| `indicators` | 386,609 | one row per closed candle (derived data) |
| `funding_rates` | 30,198 | USD-M perpetual funding, public endpoint |
| `market_snapshots` | 2,654 | order books (top 50 levels), spot and perp |
| `fee_schedules` | 8 | 4 spot + 4 perp, all `is_confirmed = false` |
| `cost_assumption_sets` | 3 | OPTIMISTIC / NORMAL / CONSERVATIVE, version 1 |
| `strategy_configs` | 12 | v1-v12; only v12 is active |
| `data_freshness` | 12 | collector bookkeeping |
| `scheduler_job_runs` | 11 | scheduler bookkeeping |
| `signals`, `paper_trades`, `paper_orders`, `portfolio_states`, `trade_outcomes`, `feature_snapshots`, `backtest_runs`, `walk_forward_windows`, `strategy_experiments`, `strategy_proposals`, `learning_runs`, `learning_insights`, `quality_gate_reports`, `trade_cost_records`, `system_events`, `forward_paper_status`, `health_checks`, `system_validation_checks` | **0** | wiped by the owner on 2026-12-22 |

The pre-wipe state is in `backups/investor_bot_before_reset_20261222_161904.dump` (61 MB, `pg_dump -Fc`).
`pg_restore -l` lists table data for all 28 tables. It was **not** restored anywhere during this audit, so the
contents of the wiped tables (old backtests, experiments, holdout ledger) were not inspected.

## 2. Spot candles: ranges by symbol and timeframe

Query: `SELECT symbol,timeframe,count(*),min(open_time),max(open_time),sum((NOT is_closed)::int) FROM ohlcv_candles GROUP BY 1,2`.
All times UTC. Each series has exactly one unclosed (forming) candle, the latest one.

| Symbol | TF | Rows | First open | Last open |
|---|---|---|---|---|
| BTCUSDT | 1d | 3,415 | 2017-08-17 | 2026-12-22 |
| BTCUSDT | 4h | 20,469 | 2017-08-17 04:00 | 2026-12-22 08:00 |
| BTCUSDT | 1h | 81,813 | 2017-08-17 04:00 | 2026-12-22 09:00 |
| ETHUSDT | 1d | 3,415 | 2017-08-17 | 2026-12-22 |
| ETHUSDT | 4h | 20,469 | 2017-08-17 04:00 | 2026-12-22 08:00 |
| ETHUSDT | 1h | 81,813 | 2017-08-17 04:00 | 2026-12-22 09:00 |
| BNBUSDT | 1d | 3,334 | 2017-11-06 | 2026-12-22 |
| BNBUSDT | 4h | 19,985 | 2017-11-06 00:00 | 2026-12-22 08:00 |
| BNBUSDT | 1h | 79,877 | 2017-11-06 03:00 | 2026-12-22 09:00 |
| SOLUSDT | 1d | 2,325 | 2020-08-11 | 2026-12-22 |
| SOLUSDT | 4h | 13,946 | 2020-08-11 04:00 | 2026-12-22 08:00 |
| SOLUSDT | 1h | 55,760 | 2020-08-11 06:00 | 2026-12-22 09:00 |

Columns: `open_time, close_time, open, high, low, close, volume, quote_volume, trades_count, is_closed, created_at`.
Unique key `(symbol, timeframe, open_time)`; no duplicates (query returned 0).
Not stored: taker-buy volume, 1-minute or tick data, any timeframe other than 1h/4h/1d.

Closed bars per calendar year (script `audit_checks.py`, section 2):

| Series | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|
| BTC/ETH 1d | 137 | 365 | 365 | 366 | 365 | 365 | 365 | 366 | 365 | 355 |
| BTC/ETH 4h | 820 | 2,179 | 2,186 | 2,195 | 2,190 | 2,190 | 2,190 | 2,196 | 2,190 | 2,132 |
| BTC/ETH 1h | 3,277 | 8,698 | 8,732 | 8,766 | 8,747 | 8,760 | 8,759 | 8,784 | 8,760 | 8,529 |
| BNB 1d | 56 | 365 | 365 | 366 | 365 | 365 | 365 | 366 | 365 | 355 |
| BNB 1h | 1,341 | 8,698 | 8,732 | 8,766 | 8,747 | 8,760 | 8,759 | 8,784 | 8,760 | 8,529 |
| SOL 1d | - | - | - | 143 | 365 | 365 | 365 | 366 | 365 | 355 |
| SOL 1h | - | - | - | 3,420 | 8,747 | 8,760 | 8,759 | 8,784 | 8,760 | 8,529 |

Consequence: a common four-coin panel exists only from **2020-08-11** (2,324 closed days). Before that the
universe is 3 coins (from 2017-11-06) or 2 (from 2017-08-17). SOL has no 2017-2019 history at all, so it
never saw the 2018 bear market.

Provenance: all rows were (re)written on 2026-12-21 and 2026-12-22 (`created_at`), by
`app.collector.history_backfill` from Binance public spot klines. The data are a **backfill**, not a
point-in-time live recording. Only the last two days were collected live.

## 3. Funding rates (USD-M perpetual)

Query: `SELECT symbol,source,count(*),min(funding_time),max(funding_time),... FROM funding_rates GROUP BY 1,2`.

| Symbol | Events | First | Last | `mark_price` missing |
|---|---|---|---|---|
| BTCUSDT | 7,981 | 2019-09-10 08:00 | 2026-12-22 08:00 | 4,536 |
| ETHUSDT | 7,747 | 2019-11-27 08:00 | 2026-12-22 08:00 | 4,302 |
| BNBUSDT | 7,522 | 2020-02-10 08:00 | 2026-12-22 08:00 | 4,077 |
| SOLUSDT | 6,948 | 2020-09-13 16:00 | 2026-12-22 08:00 | 3,503 |

- Source `binance_usdm_public_funding`. Unique on `(symbol, funding_time)`.
- `mark_price` is NULL for every event before **2023-10-31 08:00** (all four symbols). Code falls back to the
  last closed 1h **spot** close (`app/costs/funding.py:89-97`, `app/costs/service.py:471-476`).
- There is no funding, hence no perp-short simulation, before 2019-09 (BTC) to 2020-09 (SOL).

## 4. Order book snapshots

| Market | Symbols | Snapshots each | First | Last | Depth |
|---|---|---|---|---|---|
| SPOT | 4 | 351-352 | 2026-12-21 04:25 | 2026-12-22 09:36 | 50 levels |
| USDM_PERP | 4 | 311-312 | 2026-12-21 07:55 | 2026-12-22 09:36 | 50 levels |

About **29 hours** of history, one snapshot every 5 minutes. This cannot support any historical order-book
feature and cannot calibrate spread or slippage across regimes. See `DATA_QUALITY_REPORT.md` section 7 for
what the 29 hours show.

## 5. Cost configuration data

- `fee_schedules`: SPOT 0.10 % maker / 0.10 % taker, 25 % BNB discount; USDM_PERP 0.02 % maker / 0.05 % taker,
  10 % BNB discount. Tier REGULAR, `effective_from = 2020-01-01`, `is_confirmed = false` on all 8 rows
  (third-party sources, per the row notes).
- `cost_assumption_sets` (v1): OPTIMISTIC (half-spread 0.5 bps, slippage 0.5 bps, impact k 0, fees in BNB);
  NORMAL (1.0 / 2.0 bps, k 0.5); CONSERVATIVE (2.0 / 5.0 bps, multipliers 1.5, k 1.0). The row descriptions
  say "fallback bps are uncalibrated placeholders (ASSUMED)".

## 6. Data that exists only outside the database

| Data | Where | Status |
|---|---|---|
| Perp **1d** klines, 4 symbols, 2019-09-08 (BTC) to 2026-12-21 | scratchpad `research2/data/perp/` | volatile; downloaded by `prior_research/round2/code/dl_perp.py`; not in the DB |
| CSV exports used by research rounds 1 and 2 | scratchpad `research/data`, `research2/data` | volatile; verified identical to the DB (0 OHLC mismatches, all 24 files) |
| Research registries, code, frozen specs | scratchpad `research/`, `research2/` | volatile; **copied into `docs/research/prior_research/` during this audit** (registries, code, `final_specs.json`; not the 41 MB of result files) |

## 7. Data that does not exist anywhere in the project

- Perp klines at 1h or 4h, perp mark-price or index-price klines, open interest, liquidations, long/short
  ratios, taker buy/sell volume.
- Historical order books or trades (only 29 hours of 5-minute top-50 snapshots).
- Any asset outside BTC, ETH, SOL, BNB. No BTC dominance, no stablecoin supply, no macro or on-chain series.
- Any data older than the Binance listing dates above.
- Point-in-time snapshots: the tables hold today's version of history only.

## 8. Addendum 2026-12-22: research snapshot (program execution)

The research program built a frozen snapshot in `research_data/` (outside git, ignored), manifest hash
`82729b3d507fe0ad4fde641dc2828256e7c9478b143bea9023c1fa0990fe65cd`, sha256 of every file in `manifest.json`:
- `raw/db_candles.csv` (386,565 closed candles with close before 2026-12-22 00:00 UTC) and `raw/db_funding.csv`
  (30,190 events), exported read-only with `COPY ... TO STDOUT`;
- public Binance USD-M **perp klines** and **mark-price klines** at 1h / 4h / 1d for the four symbols from each
  perp's listing (BTC 2019-09-08) to 2026-12-21, including taker-buy volume (items that section 7 listed as missing);
- tier files `D/`, `V/`, `H/` split at 2023-01-01 and 2026-07-01.
Not downloaded: out-of-universe pairs and pre-2017 BTC history (approved as optional; not needed because no
candidate reached a stage where replication outside the universe would matter). Nothing was written to the app DB.
