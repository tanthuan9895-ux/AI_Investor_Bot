# AI Investor Bot — Project Audit (Step 1)

- **Date:** 2026-12-21
- **Commit audited:** `87c3a62` (branch `main`, clean tree)
- **Scope:** entire repository: `src/` (backend), `frontend/`, `AI_Investor_Bot_UI_Blueprint/`, `start.sh`
- **Mode:** read-only. No production logic was modified.

## 0. How this audit was done

The backend and frontend source was read in full, module by module. Docstrings and READMEs were treated as claims, not as evidence. Every finding carries a `file:line` reference.

The highest-impact findings were checked a second time against the source, and two were reproduced at runtime. Each of these carries a ✅ marker.

### Checks that were run

| Check | Command / method | Result |
|---|---|---|
| Backend syntax | `py_compile` over `src/app/**/*.py` | ✅ OK |
| Backend import | Python 3.12 venv (scratch) + `requirements.txt`, import every `app.*` module | ✅ all modules import |
| Backend static analysis | `pyflakes app` | 30 warnings: unused imports and 2 unused locals. No undefined names. |
| Backend tests | search for `test_*.py`, `*_test.py`, `conftest.py`, `pytest.ini` | ❌ **No tests exist** (pytest is listed in requirements but unused) |
| Backend runtime / DB | — | ⚠️ **Not run.** Docker is not installed on the audit machine and there is no PostgreSQL. No API was exercised. |
| Frontend typecheck | `npx tsc --noEmit` | ✅ exit 0 |
| Frontend lint | `npm run lint` | ❌ **exit 1**: 1 error (`candlestick-chart.tsx:3` unused `useCallback`) and 3 `react-hooks/exhaustive-deps` warnings |
| Frontend production build | `next build` | ✅ exit 0, 28 routes. Lint is skipped during build via `eslint.ignoreDuringBuilds`. |
| Frontend tests | search for jest/vitest/playwright/`*.test.*` | ❌ **No test runner, no tests** |
| DB migrations | search for `alembic.ini`, `alembic/`, `migrations/` | ❌ **None.** Schema is created by `Base.metadata.create_all()` only. |

### Reproduced or re-checked by hand

- ✅ `approve_signal` checks only `approval_status`, never `signal.status` (`src/app/strategy/approval_service.py:68`).
- ✅ The backtester picks the higher-timeframe bar with `open_time <= bar_time`, which is look-ahead (`src/app/quality_gate/backtester.py:204-212`).
- ✅ Monthly learning cron is `day=1, hour=20 UTC`, which is the **2nd** at 03:00 ICT (`src/app/scheduler/data_scheduler.py:224`).
- ✅ `float("inf")` profit factor is returned by `quality_gate.py:198`, `performance_analyzer.py:66` and `monthly_analytics.py:212`. Starlette JSON rejects it, so the endpoint returns 500.
- ✅ `unrealized_pnl = 0.0` is hard-coded (`src/app/strategy/risk_manager.py:173`).
- ✅ `paper_trades.signal_uid` is not unique (`src/app/database/models.py:237`).
- ✅ Pydantic parses `"2024-01-01"` into a naive `datetime`. Comparing it with tz-aware candle times raises `TypeError: can't compare offset-naive and offset-aware datetimes`, so UI-triggered backtests fail. *(reproduced in Python 3.12 + pydantic 2.10)*
- ✅ The collector fetches klines up to `now` and stores the still-forming candle. No `close_time` filter exists (`src/app/collector/collector_service.py:137-144`).
- ✅ `GET /signals/pending` omits `approval_status`, while `frontend/src/app/approvals/page.tsx:37-42` filters on it. The Approval Queue is therefore always empty.
- ✅ Indicators are returned DESC (`src/app/api/data.py:82`), while `frontend/src/app/market/page.tsx:25` takes `.at(-1)`. The page shows the oldest indicator as "latest".
- ✅ Backend `win_rate` is already a percentage (`src/app/api/trading.py:215`), and `performance-breakdown.tsx:119` multiplies it by 100 again.

---

## 1. Architecture and directory structure

```
AI_Investor_Bot/
├── start.sh                       one-click start: docker compose (backend) + `next dev` (frontend)
├── AI_Investor_Bot_UI_Blueprint/  product/UI specification 01–13 (not code)
├── src/                           backend (Python 3.12, FastAPI)
│   ├── Dockerfile, docker-compose.yml, nginx/, scripts/, Makefile, .env.example
│   └── app/
│       ├── main.py, config.py
│       ├── database/      models.py (19 tables), database.py, init_db.py
│       ├── collector/     binance_client.py, collector_service.py, validator.py, indicator_engine.py
│       ├── scheduler/     data_scheduler.py (APScheduler, in-process)
│       ├── strategy/      trend_detector.py, signal_scorer.py, strategy_engine.py,
│       │                  risk_manager.py, approval_service.py, paper_executor.py
│       ├── learning/      outcome_collector.py, performance_analyzer.py, pattern_detector.py,
│       │                  learning_engine.py, decision_replay.py
│       ├── quality_gate/  backtester.py, quality_gate.py, system_validator.py, forward_monitor.py
│       ├── analytics/     monthly_analytics.py
│       └── api/           health.py, data.py, trading.py, learning.py, analytics.py, quality_gate.py
└── frontend/                      Next.js 14 App Router, TS strict, Tailwind, shadcn/ui, TanStack Query
    └── src/{app, features/*/{api,hooks,components}, components, lib, types, stores, config}
```

**Runtime topology:**

- nginx (:80; :443 is published but has no listener) → api (uvicorn, 1 worker, bound to 127.0.0.1:8000) → postgres (private network).
- The scheduler runs **inside the API process**.
- The frontend is not part of compose. It runs only as `next dev`.

**Architectural risks**

1. All DB access is synchronous SQLAlchemy, yet it is called from `async def` scheduler jobs and endpoints. This blocks the event loop (see §5).
2. The scheduler is embedded in the API process. Multiple workers or replicas would duplicate jobs, and API latency and job execution interfere with each other.
3. There is no authentication anywhere. All mutating endpoints are open to anyone who can reach port 80.
4. Business logic is duplicated: trade plan ×2, SL/TP exit simulation ×3, and win rate / PF / expectancy ×7 with inconsistent conventions (see §8, §9).

---

## 2. Database schema and migrations

**Files:** `src/app/database/models.py`, `database.py:8-28`, `init_db.py:10-14`

- **No migrations.** `init_db()` calls `create_all()`. On an existing database, new columns are silently not added, and the app then fails at runtime. Alembic is in `requirements.txt` but not set up. This is a **blocker for Step 2**, which requires migrations.
- **Tables (19):**

  | Table | Line |
  |---|---|
  | `system_events` | 24 |
  | `health_checks` | 38, never written |
  | `ohlcv_candles` | 58, uq symbol/timeframe/open_time |
  | `indicators` | 83 |
  | `data_freshness` | 112 |
  | `strategy_configs` | 135 |
  | `signals` | 174 |
  | `paper_trades` | 230 |
  | `portfolio_states` | 284 |
  | `feature_snapshots` | 309 |
  | `trade_outcomes` | 352 |
  | `learning_runs` | 405 |
  | `learning_insights` | 436 |
  | `strategy_proposals` | 468 |
  | `backtest_runs` | 506 |
  | `walk_forward_windows` | 549 |
  | `system_validation_checks` | 575 |
  | `quality_gate_reports` | 592 |
  | `forward_paper_status` | 643 |

- **Integrity:**
  - **No foreign keys.** `signal_uid`, `trade_uid`, `run_id`, `backtest_id` and `gate_id` are plain columns.
  - `paper_trades.signal_uid` is **not unique** (`:237`).
  - Status columns are free-text `String` with no enum or check constraint.
- **Money and price columns are `Float`.** That is acceptable for analytics, but not ideal for fee and cost accounting.
- **Cost fields that exist today:**
  - `StrategyConfig.maker_fee_pct`, `taker_fee_pct` and `slippage_pct` (`:152-154`). These are single global values, not per pair.
  - `PaperTrade.entry_slippage`, `entry_fee`, `exit_slippage`, `exit_fee`, `total_fees`, `gross_pnl` and `net_pnl` (`:249-273`).
  - `BacktestRun.fee_model` and `slippage_model` are strings only (`:534-535`).
  - **Missing:** spread, market impact, fee asset, bid/ask/depth at fill, order-book snapshots, exchange symbol filters.
- **Config duplication:** `config.py:31-33` (`paper_equity`, `risk_per_trade_pct`, `max_concurrent_positions`) are **never read**. `StrategyConfig` is the effective source. Also unused: `timezone`, `secret_key`, `allowed_hosts`, `openai_api_key`.

---

## 3. Binance market data client

**File:** `src/app/collector/binance_client.py`

- **Public only ✅.** It calls only `GET /api/v3/klines` (`:137`) and `GET /api/v3/time` (`:208`). There is no API key, no signing, no order/account/withdraw endpoint, and no `X-MBX-APIKEY` header.
- **Main code:**
  - `BinanceClient` `:47`
  - `_request` `:67`
  - `fetch_klines` `:106`
  - `fetch_all_klines` `:156` (pagination is correct)
  - `get_server_time` `:206`
- **Retries:**
  - 429 is handled with `Retry-After` and up to 3 attempts (`:78-82`).
  - Network errors and timeouts use backoff of 1 s, then 2 s.
  - **5xx is not retried** (`:90`).
  - `X-MBX-USED-WEIGHT` is never read. Pacing is a fixed 0.12 s sleep.
  - **A 418 ban is not remembered.** The scheduler keeps calling, which can extend the ban.
  - `BinanceRateLimited` is defined but never raised.
- **Not implemented (needed for the cost engine):**
  - `/api/v3/depth`
  - `/api/v3/ticker/bookTicker`
  - `/api/v3/exchangeInfo` (lot size, tick size, minNotional)
  - Account fee endpoints are signed and must **not** be used. Fees must remain configuration.

---

## 4. Market data collector and scheduler

### Collector — `src/app/collector/collector_service.py`, `validator.py`, `indicator_engine.py`

- **Symbols and timeframes:** `SYMBOLS = BTCUSDT, ETHUSDT, SOLUSDT, BNBUSDT` and `TIMEFRAMES = 1d, 4h, 1h` (`:22-23`).
- **Backfill windows:** 1d = 365 days, 4h = 180 days, 1h = 90 days (`:26-30`).
- **Main code:**
  - `backfill` `:42`
  - `backfill_all` `:101`
  - `collect_latest` `:112`
  - `_upsert_candles` `:175` (`ON CONFLICT`)
- **Tables:** `ohlcv_candles`, `data_freshness`, `system_events`, `indicators`.

**Bugs and risks**

1. **The forming (unclosed) candle is stored and overwritten every run ✅.** Signals, indicators, feature snapshots and the backtest all consume it. Consequences are covered in §5, §8 and §9.
2. **`data_freshness.candle_count` is inflated.** Each run adds the re-fetched rows again (`:234-236`).
3. **`gap_count` reflects only the latest batch** (`:238`). Gaps are logged but **never repaired**.
4. **No automatic initial backfill.** The empty-DB path fetches only 7 days (`:130-133`).
5. **Indicator warm-up is wrong:**
   - EMA, MACD and ATR have no `min_periods` (`indicator_engine.py:23, 42-46, 62`). EMA200 is stored as non-null from bar 1, and the strategy uses these meaningless values.
   - ATR uses `ewm(span=14)`, not Wilder smoothing.
   - The full history is recomputed every cycle, so earlier rows are rewritten whenever the history start changes. **Past signals cannot be reproduced.**
6. `freshness` is measured on `open_time` of the forming candle, so it hides holes in closed history.
7. The `ta` package is unused.

### Scheduler — `src/app/scheduler/data_scheduler.py`

The scheduler is `AsyncIOScheduler(timezone="UTC")`, with no `job_defaults` set.

| Job | Trigger | Line | Note |
|---|---|---|---|
| collect_1h | every 5 min | 154 | |
| collect_4h | every 15 min | 161 | |
| collect_1d | every 1 h | 168 | first run 1 h after boot |
| strategy_scan | every 10 min | 177 | not ordered after collection |
| exit_check | every 5 min | 186 | |
| outcome_processing | every 30 min | 195 | |
| daily_learning | cron 18:00 UTC | 206 | = 01:00 ICT ✅ |
| weekly_learning | cron Sat 19:00 UTC | 215 | = Sun 02:00 ICT ✅ |
| monthly_learning | cron day=1 20:00 UTC | 224 | ❌ = **2nd** 03:00 ICT |
| forward_paper_snapshot | cron 18:30 UTC | 233 | |

**Bugs**

- Every job is `async def` but calls synchronous DB or pandas code. This blocks the API event loop, and jobs can miss their grace window.
- `stop_scheduler` calls `run_until_complete` inside a running loop (`:257`), which raises `RuntimeError` on shutdown.
- There is no job ordering: scan and exit-check can run before collection finishes.

---

## 5. Indicators and signal generation

**Files:** `src/app/strategy/trend_detector.py`, `signal_scorer.py`, `strategy_engine.py`

**Flow:** `scan_all_symbols` (`strategy_engine.py:314`) → `scan_for_signals` (`:165`). For each timeframe it takes the latest indicator row (`:42-47`), then:

1. `detect_trend_1d` (`trend_detector.py:56`)
2. `detect_pullback_4h` (`:144`)
3. `confirm_entry_1h` (`:250`)
4. `_calculate_trade_plan` (`strategy_engine.py:108`): SL = 1.5 × ATR, TP = SL distance × min R:R
5. `score_signal` (`signal_scorer.py:45`): weights trend 25, pullback 25, momentum 20, volume 15, R:R 15; REJECT < 40 ≤ WATCHLIST < 60 ≤ TRADE_PROPOSAL < 80 ≤ STRONG
6. Store in `signals`. `signal_uid` is a hash of symbol, `1h`, 1h `open_time` and version.

**Tables:** reads `data_freshness`, `strategy_configs`, `indicators`, `ohlcv_candles`; writes `signals`.

**Bugs and risks**

- **P0: repainting / look-ahead.**
  - The scan uses the forming 1H, 4H and 1D bars.
  - The first scan of each hour (after about 0–10 minutes of data) creates the signal. Later scans return DUPLICATE.
  - The candle and indicator rows behind the signal are later overwritten, so the signal is not reproducible.
- **P0: SHORT signals on a Spot market** (`strategy_engine.py:131-134, 209`). Spot cannot short without margin, and there is no flag to disable shorts.
- **Gates that are scored but do not block:** `confirm_entry_1h.confirmed` and `structure_intact` are not used as gates (`strategy_engine.py:205-208`, `trend_detector.py:197, 211, 227, 237`).
- **The R:R score component is constant.** TP is always min R:R × SL, so R:R always scores 10.5/15 and carries no information.
- **1H `volume_ratio` is counted twice:** once in entry strength and again in the volume score.
- **No multi-timeframe alignment check.** Indicator freshness is not verified, only `data_freshness`.
- **Sizing uses the static `config.paper_equity`, not current equity** (`:218`).
- **No notional or cash cap.** Quantity is `risk / (1.5·ATR)`, so notional can exceed equity, which amounts to implicit leverage on Spot.
- **No lot-size, tick-size or minNotional handling.** Prices are rounded to 2 dp, which is wrong for any pair whose tick size differs.

---

## 6. Risk management

**File:** `src/app/strategy/risk_manager.py`

**Main code:** `check_risk` `:60`, `calculate_aggregate_risk` `:51`, `update_portfolio_snapshot` `:158`.

**Tables:** reads `portfolio_states` and `paper_trades`; writes `portfolio_states`.

**Rules as actually enforced**

| Rule | Implementation |
|---|---|
| Max concurrent positions | `config.max_concurrent_positions` = **4**. The docstring says 2. |
| Per-trade risk | ≤ 1.05 × equity × 0.5%. The 5% tolerance is hard-coded. |
| Aggregate open risk | ≤ **2% of equity**, hard-coded (`:107`) |
| Min R:R | always passes (see §5) |
| No averaging down | blocks only same symbol **and** same direction. LONG and SHORT on the same symbol at once is allowed. |

**Missing:**
- stale-data check at approval or entry
- daily loss limit or drawdown kill switch
- cash or notional check
- correlation limit (all four pairs are highly correlated)

**Portfolio snapshot problems**

- `unrealized_pnl = 0.0` ✅ (`:173`).
- Equity mixes all strategy versions.
- `net_pnl == 0` counts as a loss.
- The snapshot is written only when a trade closes via the exit check. It is **not** written after an entry or after a manual close, so `check_risk` and `/portfolio` see stale state.
- `max_drawdown_pct` stores the *current* drawdown, not the maximum. See §8: the quality gate relies on it.

---

## 7. Paper trading execution

**Files:** `src/app/strategy/approval_service.py`, `src/app/strategy/paper_executor.py`

**Main code:**
- `approve_signal` `:57`
- `reject_signal` `:154`
- `execute_paper_entry` `:59`
- `check_open_trades_against_candles` `:136`
- `_check_trade_exit` `:188`
- `close_trade_manually` `:294`

**Tables:** `signals`, `paper_trades`, `system_events`, `strategy_configs`, `ohlcv_candles`.

**Safety:** there is no exchange order client anywhere ✅. Execution writes DB rows only.

**Bugs and risks**

- **P0: REJECT and WATCHLIST signals can be approved and executed ✅.** The check is only on `approval_status` (`approval_service.py:68`).
  - Those signals keep `approval_status="PENDING"` forever (`models.py:212-214`).
- **P0: duplicate execution race.**
  - There is no row lock or conditional update.
  - The executor guard is read-then-insert in a separate session.
  - `paper_trades.signal_uid` is not unique.
  - Two concurrent approve calls can therefore open two trades.
  - Risk checks are not atomic across signals either.
- **Expiry is lazy.**
  - No job expires signals.
  - An expired signal is marked `REJECTED` only when someone tries to approve it. There is no EXPIRED status.
  - `/signals/pending` includes expired signals.
- **Approval before execution.** The signal is committed as APPROVED *before* execution. If execution fails, the state is `APPROVED_BUT_EXECUTION_FAILED` with no retry.
- **Fill price is stale.**
  - Entry is `signal.entry_price` (the partial-bar close at scan time) ± fixed slippage.
  - The current market price at approval time, up to 4 h later, is ignored, which allows hindsight-favourable approvals.
- **Current cost model:**
  - taker fee % on entry and exit notional
  - fixed symmetric slippage %
  - `maker_fee_pct` is never used
  - spread, order book and market impact are not modelled
- **Exit detection** looks only at the **latest 1H candle**:
  - a pre-entry wick can trigger a false SL/TP
  - hits are missed if the scheduler skips a cycle
  - a gap through SL fills at the SL price, which is optimistic
  - SL wins when SL and TP are hit in the same bar, which is conservative and documented
  - `exit_time` is `now`, not the candle time
  - exit costs use the config active at exit, not the trade's own config
  - `CLOSED_EXPIRED` is never set
- **Manual close:**
  - no freshness check
  - fallback costs 0.05 and 0.1 are hard-coded (`:322, :326`)
  - no `realized_rr`
  - no portfolio snapshot

### Trading API — `src/app/api/trading.py` (prefix `/api/trading`)

| Method | Path | Line |
|---|---|---|
| GET | `/signals/pending` | 38 |
| GET | `/signals/history` | 44 |
| GET | `/signals/{uid}` | 53 |
| POST | `/signals/{uid}/approve` | 90 |
| POST | `/signals/{uid}/reject` | 99 |
| POST | `/scan` | 111 |
| POST | `/scan/{symbol}` (no whitelist) | 118 |
| GET | `/trades` | 128 |
| POST | `/trades/{uid}/close` | 175 |
| POST | `/check-exits` | 184 |
| GET | `/portfolio` | 194 |
| GET | `/portfolio/history` | 234 |
| GET | `/config` | 263 |

With no snapshot, `/portfolio` returns a **hard-coded equity of 10000** and `win_rate: 0`, which presents a fabricated value and shows zero where the value is really unavailable.

---

## 8. Backtesting and quality gate

**Files:** `src/app/quality_gate/backtester.py`, `quality_gate.py`, `system_validator.py`, `forward_monitor.py`, `src/app/api/quality_gate.py`

### Backtester

- **Main code:** `run_backtest` `:32`, `_simulate_bars` `:173`, `_check_bt_exit` `:348`, `_force_close` `:399`, `run_walk_forward` `:424`.
- **Tables:** reads `ohlcv_candles`, `indicators`, `strategy_configs`; writes `backtest_runs`, `walk_forward_windows`.
- **Reuse vs duplication:** it reuses the detectors and the scorer, but it re-implements the trade plan (`:277-305`) and the exit/cost logic (`:348`).
- **Divergences from live:**
  - It passes the **1H close** as `close` into the 1D and 4H detectors (`:244, :249`).
  - It compounds equity.
  - It has no risk manager, no approval delay and no expiry.

**Bugs**

- **P0: higher-timeframe look-ahead ✅.** `_latest_before` uses `open_time <= bar_time` (`:204-212`).
  - At 10:00 the backtest uses the final 1D indicators of a day that closes at 24:00: up to 23 h of future data.
  - The same applies to 4H, with up to 3 h of future data.
- **Walk-forward is not real.** The train window optimizes nothing, so it is a chronological split.
  - The average PF excludes windows with PF = 0 (`:496`).
  - Failed windows are counted as 0 trades.
  - If an exception occurs, the parent run stays `RUNNING` forever.
- **Metric bugs:**
  - `total_fees` double-counts entry fees (`:307` and `:324/:383`).
  - "gross_profit" and "gross_loss" are computed from **net** PnL.
  - PF = 0 when there are no losses (`:339`).
  - The forced close at end of data has r = 0.
  - Max drawdown is realized-only.
  - No per-trade log: `details` is always `""` (`:148`).
- **Fills:** a gap through SL fills at SL, which is optimistic. SL-first within a bar is conservative.
- **UI-triggered backtests fail ✅.** Naive dates from the form are compared with tz-aware timestamps and raise `TypeError`.

### Quality gate

- **Thresholds (`:38-43`):** min 50 trades, PF ≥ 1.2, max DD 10%, 90 forward days, 2 regimes.
- **Decision:** FAIL if either the system track or the trading track fails. PASS only if both pass. Otherwise INCONCLUSIVE.
- **Backtests do not feed the decision.** They are only listed.

**Bugs**

- **The drawdown check uses the current drawdown** of the latest snapshot. A 25% drawdown that recovers passes the 10% limit.
- **`inf` PF ✅** causes HTTP 500 on `/evaluate`, `/reports` and `/reports/{id}` once there are only winning trades.
- **Forward days** are counted from outcome processing time, not from the start of paper trading.
- **Several `system_validator` checks are not evidence:**
  - `_check_no_real_orders` (`:147`) and `_check_stale_data_blocks_signals` (`:267`) are hard-coded **PASS**.
  - The max-positions check ignores `max_ever_open`, which pyflakes confirms is unused.
  - The risk-per-trade check is tautological.
- **Review:** `POST /reports/{id}/review` stores only `CONTINUE_PAPER`, `CONSIDER_LIVE` or `REJECT`. **No code acts on it, and there is no auto-promotion ✅.**

**API (`/api/quality-gate`):**

| Method | Path |
|---|---|
| POST | `/backtest` |
| POST | `/walk-forward` |
| GET | `/backtests` |
| POST | `/evaluate` |
| GET | `/reports` |
| GET | `/reports/{id}` |
| POST | `/reports/{id}/review` |
| GET | `/forward-paper` |
| POST | `/forward-paper/snapshot` |

All of these run synchronously and have no auth.

---

## 9. Learning engine

**Files:** `src/app/learning/*.py`, `src/app/api/learning.py`

**Flow:** `_run_learning` (`learning_engine.py:56`) runs:

1. `process_all_pending_outcomes`
2. `analyze_performance("EXECUTED")`
3. `detect_patterns`
4. `_generate_proposals`, only if there are ≥ 20 trades
5. Write the report

**Tables:** `learning_runs`, `learning_insights`, `strategy_proposals`, `trade_outcomes`, `feature_snapshots`.

**Safety ✅:** the engine never writes `StrategyConfig`. Approving a proposal only sets `status="TESTING"`, and no experiment runner exists.

**Bugs and risks**

- **P0: feature snapshots and regime labels contain look-ahead.**
  - Snapshots are captured late, when the trade closes or 4+ days later.
  - They read `open_time <= created_at` rows, which by then hold the forming candle's **final** values.
  - Regime insights, gate regime coverage and Decision Replay inherit this.
- **Strategy versions are mixed** in `analyze_performance` and `detect_patterns` (no version filter).
- **Proposals and insights duplicate on every run.** Proposal text is hard-coded and partly mismatched with the actual config.
- **Hypothetical outcomes** for WATCHLIST/REJECT signals **ignore fees and slippage**, and they overlap heavily.
  - TRADE_PROPOSALs rejected by the user or expired never get outcomes.
- **R-multiple inconsistency:** the outcome collector uses the planned entry, while the backtester uses the slipped entry.
- **`inf` PF ✅** causes HTTP 500 on `/api/learning/performance` and `/performance/compare`.
- `max_drawdown_pct = 0  # TODO` (`learning_engine.py:85`).
- **Monthly run fires on the wrong day ✅.**
- **Decision Replay** correctly separates hindsight data (`decision_replay.py:183-186`). It still leaks look-ahead through the late snapshot and through the forming-candle final OHLC (`:209`).

**API (`/api/learning`):**

| Method | Path |
|---|---|
| POST | `/run/{daily\|weekly\|monthly}` |
| GET | `/runs` |
| GET | `/runs/{id}` |
| GET | `/performance` |
| GET | `/performance/compare` |
| GET | `/insights` |
| GET | `/proposals` |
| POST | `/proposals/{id}/approve` |
| POST | `/proposals/{id}/reject` (no PENDING check) |
| GET | `/outcomes` |
| GET | `/replay` |
| GET | `/replay/{uid}` |

---

## 10. Monthly analytics

**Files:** `src/app/analytics/monthly_analytics.py`, `src/app/api/analytics.py`

**Main code:**
- `get_monthly_summary` `:31`
- `get_per_coin_comparison` `:163`
- `get_trading_frequency` `:246`
- `get_months_available` `:366`

**Endpoints:**
- `GET /api/analytics/monthly` (year, month, symbol, strategy_version)
- `GET /coins`
- `GET /frequency`
- `GET /months-available`

**Correct ✅**
- Win rate uses closed trades only.
- PnL is net of fees.
- Trades come only from `paper_trades`; watchlist signals are never counted as trades.

**Bugs**

- **Timezone and boundaries:**
  - Month boundaries are UTC, while the product uses Asia/Ho_Chi_Minh.
  - The month end is `23:59:59` inclusive, so sub-second timestamps fall into no month.
- **Zero vs unavailable:**
  - PnL and fees return `0.0` when there are no trades, while the rate metrics return `None`.
  - Future months return zeros.
  - Months before the system existed count as zero-activity months.
- **`signals_expired`** counts not-yet-expired pending signals, plus every WATCHLIST/REJECT row.
- **`max_drawdown_pct`** uses the "current drawdown" snapshots and ignores the filters.
- **`open_positions`** is the count right now, not month-scoped.
- **Units:** expectancy is in USDT here but in R elsewhere.
- **`inf` PF on `/coins` ✅** causes HTTP 500.
- **Missing:**
  - no timeframe filter (`paper_trades` has no timeframe column)
  - no spread/slippage/impact breakdown
  - no cost per trade

---

## 11. APIs and frontend

### Backend API general

- **No authentication. No rate limiting. No `TrustedHostMiddleware`.**
- CORS allows only `localhost:3000`.
- `/docs` is enabled because `start.sh` forces `DEBUG=true`.
- `/health` always returns 200, even when the DB is down, so Docker healthchecks never fail.
- Errors come back as FastAPI's `{"detail": ...}`. Several "not found" cases return 400.
- Long operations run synchronously in the request: backfill, backtest, walk-forward and learning runs.
- **Input validation gaps:**
  - `limit` has no `ge` bound
  - no symbol validation on `/indicators`, `/freshness/{s}/{tf}` and `/scan/{symbol}`
  - `days` is unbounded on backfill
- **Endpoint inventory:** `/health`, `/`, `/api/data/*` (10 routes), plus §7–§10 above. 51 routes in total.

### Frontend (`frontend/src`)

28 routes build successfully. Every path the frontend calls exists in the backend. However, the blueprint's `/api/v1` prefix and `{items,page,total}` envelope were never implemented on either side.

**Runtime defects**

1. **The Approval Queue is always empty ✅.** Pending signals lack `approval_status`.
2. **A risk-rejected approval shows as a success.** HTTP 200 carries `status: REJECTED`, but the dialog always says "approved".
3. **The Quality Gate history page reads a nested `trading_metrics` that the backend returns flat.** This likely crashes once any report exists.
4. **The "latest" indicator is actually the oldest ✅** (DESC order + `.at(-1)`).
5. **The equity and forward-paper charts are drawn reversed.** The data comes back DESC and is never sorted.
6. **Win rate is ×100 too large ✅** (`performance-breakdown.tsx:119`).
7. **Signal score shows `--`.** The backend field is `score`, but the frontend type expects `score_total`.
8. **Backend error messages are lost.** The client reads `error.message`, but FastAPI sends `detail`.
9. **The 30 s client timeout fires** on synchronous long jobs (backfill, backtest, learning run).

**Blueprint rule violations**

- **Fabricated or decorative data with no DEMO label:**
  - hard-coded upward sparklines on the Equity and Net PnL KPIs (`kpi-row.tsx:23-47`)
  - a two-point "equity curve" from a hard-coded 10 000 (`equity-curve.tsx:23`)
  - static "Data streaming" and "Healthy" pills, and a permanent notification dot (`app-header.tsx`)
  - a hard-coded scheduler job list that also misstates the monthly job day (`scheduler-status.tsx:14-25`)
  - `?? 10_000` fallbacks
- **Controls that do nothing:** header search, Notifications, Settings. Audit Log is a placeholder.
- **Client-side trading metrics:** PF, avg win/loss and consecutive losses are computed in the browser over the last 200 trades (`performance-breakdown.tsx:39-87`). Score thresholds and weights are hard-coded in `signal-score-breakdown.tsx`.
- **Timezone:**
  - tables use the browser's local time
  - charts use UTC
  - the settings page claims Asia/Ho_Chi_Minh, but nothing applies it

**Good ✅**
- strict TS with no `any`
- all four symbols and three timeframes are present
- the "score is not a probability" note is shown
- approve/reject have confirmation dialogs and disable buttons while pending
- polling is bounded (15–60 s) and pauses in hidden tabs

**Quality issues**
- duplicated fetchers: `fetchPortfolio` ×2, `fetchStrategyConfig` ×3, and others
- inconsistent query keys, so invalidations miss
- several mutations swallow errors (proposal approve/reject, manual close, gate review)
- duplicated learning and strategy-lab pages

---

## 12. Tests and deployment

### Tests

- **None, in either backend or frontend.** No module in this repository has test evidence.

### Deployment

- **`src/Dockerfile`:** python:3.12-slim, non-root user, single worker. gcc is left in the image, and there is no `--proxy-headers`.
- **`docker-compose.yml`:**
  - postgres is not published ✅
  - the API is bound to 127.0.0.1 ✅
  - the postgres password falls back to `changeme`
  - **no frontend service**
  - no log rotation and no resource limits
- **`nginx.conf`:** HTTP only. TLS is commented out, yet 443 is published. No security headers, no rate limit, no auth.
- **`start.sh`:**
  - generates strong secrets ✅
  - forces `DEBUG=true`
  - runs the frontend as `next dev`
  - kills anything on port 3000
- **`scripts/`:**
  - `restore_db.sh` drops the DB while the API is still connected, so it will fail
  - the backup cron path assumes `scripts/` at the project root
  - the `$?` check in `backup_db.sh` is dead code under `set -e`
- **Frontend:** `next@14.2.21` has a published security advisory (npm deprecation notice, 2025-12-11). ESLint is skipped in builds.
