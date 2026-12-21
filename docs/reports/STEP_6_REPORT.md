# Step 6 Report — Cost-aware Dashboard and Monthly Analytics

- **Branch:** `step-6-dashboard-costs` (from `a9412f5`, Step 5).
- **Safety:** display only. Nothing here can place orders or change trading mode. No values are fabricated: unavailable data is `null` from the API and `--` in the UI.

## 1. Decisions taken without the owner

| Open question | Chosen | Why |
|---|---|---|
| Which month a trade belongs to | The month in which it **closed** (`exit_time`). Periods are **UTC and half-open**: `[1st 00:00, next 1st 00:00)`. | The old `23:59:59` inclusive end lost trades closing in the last second. One convention is used everywhere. |
| Future months | `400 FUTURE_MONTH`. The month picker never offers them. | A month that has not started has no data. It is not a month with zero activity. |
| Months before the system ran | Excluded from frequency statistics and counted separately (`months_excluded_before_first_activity`) | Otherwise "months with zero trades" counts time the bot did not exist. |
| Zero vs unavailable | Counts are integers (0 = none). PnL, costs, ratios and returns are `null` when there is no closed trade, no cost breakdown or no starting equity. | Required by the spec. |
| Trades closed before Step 4 (fees only) | Included in fees, total costs and net. Excluded from the spread/slippage/impact breakdown. Shown in the UI as `fees_only_trades`. | Their other cost components were never measured, and inventing them would be fabrication. |
| Max drawdown in analytics | Peak-to-trough of **closed-trade realized equity**, starting from the equity at period start, labelled `CLOSED_TRADE_EQUITY` | This basis works under any filter (symbol, version, timeframe). Portfolio snapshots are portfolio-wide and cannot be filtered. |
| Net return | Net PnL ÷ account equity at period start (paper equity + realized PnL before the start) | Defined for both monthly and all-time views. `null` without an active strategy config. |
| Timeframe filter | Uses the trigger timeframe of the trade's signal (`signals.trigger_timeframe`) | `paper_trades` has no timeframe column, so no migration is needed. |
| `/portfolio` with no snapshot | Equity = the configured `paper_equity` **only if no trade has ever existed** (`source: INITIAL_PAPER_EQUITY`). Otherwise every value is `null` (`source: UNAVAILABLE`). | Replaces the hard-coded `10000`. |

## 2. What was built

### Backend (contracts extended, nothing removed)

| Endpoint | Change |
|---|---|
| `GET /api/analytics/overview` (**new**) | Trading Cost Overview: fees, spread, slippage, estimated impact, total costs, average cost per trade, average slippage in bps, and cost coverage. Performance Overview: gross PnL, net PnL, net return, PF after costs, win rate, expectancy ($ and R), max drawdown. Symbol comparison: BTC/ETH/SOL/BNB gross, net, costs, average slippage, closed trades. Filters: `start`, `end`, `symbol`, `strategy_version`, `timeframe`. Open positions are excluded and counted. |
| `GET /api/analytics/monthly` | Adds `timeframe` filter, `period_status`, `timezone`, the cost breakdown, `cost_per_trade`, `trades_opened_per_week`, PF, net return, expectancy in R, and the drawdown basis. Half-open UTC bounds. Nulls instead of zeros. Future month → 400. |
| `GET /api/analytics/coins` | Adds `gross_pnl`, `total_costs`, `avg_slippage_bps`, `closed_trades`, `insufficient_sample`, and filters `strategy_version` and `timeframe` |
| `GET /api/analytics/frequency` | Only months since the first activity are counted. Each month carries `period_status`. Averages are `null` when there are no active months. |
| `GET /api/analytics/months-available` | Adds `strategy_versions`, `timeframes`, `timezone`. Includes exit months. |
| `GET /api/trading/portfolio` | No fabricated 10000. `win_rate` is `null` without closed trades. New `historical_max_drawdown_pct` (the existing `max_drawdown_pct` is the drawdown *at* the latest snapshot). New `source`. |

The shared conventions live in one module, [`app/analytics/trade_metrics.py`](../../src/app/analytics/trade_metrics.py), and are returned verbatim in `overview.conventions`.

### Frontend

- **Dashboard:** new Performance Overview, Trading Cost Overview and Symbol Comparison panels. All values come from the server. Notes explain "unavailable, not zero", fees-only legacy trades, and excluded open positions.
- **Monthly Analytics:**
  - The month/year, symbol, **strategy version** and **timeframe** filters are all live.
  - Shows gross, net, trading costs, cost per trade, spread + slippage, trades per week, closed trades, wins/losses, PF and drawdown.
  - The coin table adds Gross, Costs, Net and Avg Slip columns.
  - The frequency chart marks the month in progress and says how many earlier months were excluded.

### Known frontend contract bugs fixed

| Bug (audit) | Fix |
|---|---|
| Win rate shown ×100 (`performance-breakdown.tsx`) | Component rewritten to use the server's percentage. No browser-side PF (which gave `Infinity`), consecutive losses or average win/loss over an arbitrary 200 trades. |
| Reversed equity and forward-paper charts (DESC data) | New [`lib/series.ts`](../../frontend/src/lib/series.ts) `chronological()` used by every time-series chart |
| Indicator `.at(-1)` on DESC data showed the **oldest** value as "latest" | `latest()` picks the newest row by `open_time` (both market pages) |
| Flat gate reports read as nested `trading_metrics` | `QualityGateReport` type now matches the flat list endpoint. This also fixed the review column, which always said "Pending". |
| Fabricated sparklines | Removed from the KPI row |
| Two-point "equity curve" from a hard-coded 10 000 | Real portfolio snapshot history, oldest → newest. Shows an empty state with fewer than 2 snapshots. The reference line is the configured equity, or none if no config exists. |
| `/portfolio` 10000 fallback, and `?? 10_000` in the UI | Backend fixed (above). The UI no longer substitutes 10 000. |
| Static "Data streaming" and "Healthy" header pills, plus a permanent notification dot | Pills now reflect `/api/data/freshness` and `/health`. The dot was removed. |
| *(found while fixing)* The dashboard health card compared with `"healthy"`, but the API returns `"ok"`, so it always showed API/DB as down | Fixed |

## 3. Evidence

| Check | Result |
|---|---|
| Backend `pytest` (Postgres) | **198 passed**. 17 are new in [`test_analytics.py`](../../src/tests/test_analytics.py): last-second-of-month trades, future month 400, null vs real zero (a break-even month gives 0.0, PF 1.0), full monthly metric arithmetic including drawdown and net return, net = gross − costs in every view, open positions excluded (even with a populated `exit_time`), timeframe and version filters, frequency exclusion, `/portfolio` without a snapshot, historical max drawdown. |
| Backend mutation testing | **12/12 caught**: inclusive end bound, old 23:59:59 bound, null→0, missing status filter (initially survived; a guard test was added), fees fallback, starting equity, drawdown base, breakdown detection, future-month guard, frequency exclusion, pristine check, historical drawdown |
| Frontend `tsc --noEmit` | Clean. Making the API nullable surfaced 10 places that treated `null` as a number; all were fixed. |
| Frontend `next lint` | **No warnings or errors** (the 2 earlier `useMemo` warnings are fixed) |
| Frontend `vitest` | **22 passed** (8 before). The new tests cover series ordering; panels rendering `null` as `--` and 0 as `$0.00`; win rate not ×100; no `<polyline>` sparkline; month options never in the future; UTC month at the boundary. |
| Frontend mutation testing | **7/7 caught**: ×100 in the KPI and in the overview, latest = oldest, sort direction, null→0 costs, future months allowed, local time instead of UTC |
| `next build` (production) | Success, 28 routes |
| Live: dev Docker stack | All analytics endpoints return 200 on real data. The future month returns 400. `/portfolio` returns `source=INITIAL_PAPER_EQUITY` (no trades yet). Frequency excludes 11 months before the first activity on 2026-12-21. |
| Live API/UI contract | Keys in the live JSON were compared with the TypeScript interfaces for 12 response shapes (overview, costs, performance, symbol row, monthly, coins, coin row, frequency, month row, months-available, portfolio, gate report list). **0 mismatches.** |

**Environment note:** the host Node (Homebrew `node 25.9`) no longer starts, because it is missing `libllhttp.9.3.dylib` after a Homebrew upgrade. Frontend checks were run in a `node:20-bookworm` container with a separate `node_modules` volume. Nothing on the host was changed. Fix for the owner: `brew reinstall node` (or `brew upgrade node llhttp`).

## 4. Not done in Step 6

- **Scheduler page.** It still shows a hard-coded job list, and the backend has no endpoint for live job state. This was not in the Step 6 list; it is reported for Step 7.
- **Timestamps in tables** are formatted in the browser's local time. Charts and API periods are UTC. Changing every table formatter was out of scope; analytics pages label their periods as UTC.
- **Placeholder header controls** (search, notifications, settings) still do nothing.
- **Dashboard data.** There are no closed paper trades yet, so the live dashboard correctly shows "unavailable" everywhere. Panels with real numbers are covered by tests and fixtures, not by live data.
