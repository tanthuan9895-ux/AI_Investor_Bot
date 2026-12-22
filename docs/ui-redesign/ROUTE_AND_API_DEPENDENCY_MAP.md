# Route and API dependency map (Stage 0 audit, 2026-12-22)

Frontend: Next.js 14 app router, `frontend/src`. API client `lib/api/client.ts`
(`apiGet`, `apiPost`, base URL `NEXT_PUBLIC_API_BASE_URL` or `http://localhost:8000`,
30 s timeout, `ApiError`). React Query defaults: `staleTime` 30 s, no refetch on focus.

**Authentication/authorization: none.** No middleware, login or token. Anyone who can
reach the UI can approve/reject signals, close positions and run jobs. The UI is bound to
127.0.0.1, which is the only protection today. The redesign keeps this unchanged (out of
scope); see "Risks" in UI_REDESIGN_IMPLEMENTATION_PLAN.md.

## Global (every route)
- Header: `GET /health` (30 s), `GET /api/system/status` (60 s).

## Routes

| Path | Purpose and user actions | Reads | Writes | Module |
|---|---|---|---|---|
| `/` | Executive overview (Stage 1 of the earlier redesign): Net PnL hero, 5 KPIs, P&L chart, range + coin filter | `GET /api/analytics/pnl-series?range&scope=current[&symbol]`, `GET /api/analytics/overview?scope=current[&start][&symbol]` (60 s) | – | `features/overview` |
| `/performance` | Owner P&L by day/month/year, prev/next, scope, coin; tiles, 5 charts, trades table | `GET /api/analytics/pnl?period&day&scope[&symbol]` (60 s) | – | `features/owner-dashboard` |
| `/analytics` | Monthly analytics: month, symbol, version, timeframe; signal and trade metrics, coin table, 12-month frequency | `GET /api/analytics/monthly`, `/coins`, `/frequency?months_back=12`, `/months-available` | – | `features/analytics` |
| `/signals` | Signal history table; symbol (server), status/direction (client) filters | `GET /api/trading/signals/history?[symbol]&limit=50` | – | `features/signals` |
| `/signals/[id]` | Signal detail, score breakdown, risk summary; approve/reject | `GET /api/trading/signals/{uid}` | `POST /api/trading/signals/{uid}/approve`, `/reject` | `features/signals` |
| `/approvals` | Pending TRADE_PROPOSAL / STRONG_PROPOSAL queue; approve/reject | `GET /api/trading/signals/pending` (15 s) | approve/reject | `features/signals` |
| `/portfolio` | Paper portfolio; tabs Open (manual **Close**), Closed, Analytics (equity chart) | `GET /api/trading/portfolio` (30 s), `/config`, `/trades?status=OPEN` (15 s), `/trades?status=CLOSED`, `/portfolio/history?limit=100`, `GET /api/analytics/overview` (60 s) | `POST /api/trading/trades/{uid}/close?reason=MANUAL` | `features/portfolio` |
| `/trades` | Closed trade history; symbol + Long/Short (client) | `GET /api/trading/trades?status=CLOSED&limit=200` | – | `features/portfolio` |
| `/market`, `/market/[symbol]` | Candlesticks + indicators; symbol, timeframe | `GET /api/data/candles/{s}/{tf}?limit=200`, `/indicators/{s}/{tf}?limit=50`, `/freshness/{s}/{tf}` (60 s) | – | `features/market` |
| `/replay`, `/replay/[signalId]` | Decision replay list and detail (chart, features, timeline) | `GET /api/learning/replay?[symbol]&limit=50`, `/replay/{uid}` | – | `features/replay` |
| `/learning` | Tabs Overview (run daily/weekly/monthly learning), Reports, Patterns, Insights, Proposals | `GET /api/learning/runs`, `/runs/{id}`, `/performance?population=EXECUTED`, `/performance/compare`, `/outcomes`, `/insights`, `/proposals` | `POST /api/learning/run/{daily,weekly,monthly}`, `/proposals/{id}/approve`, `/reject` | `features/learning` |
| `/learning/reports` | Learning runs, expandable | `/runs`, `/runs/{id}` | – | `features/learning` |
| `/learning/patterns` | Trade outcomes; population, symbol | `/outcomes` | – | `features/learning` |
| `/learning/insights` | Insight cards by category | `/insights` | – | `features/learning` |
| `/learning/proposals` | Proposal cards, status filter; approve/reject | `/proposals` | approve/reject | `features/learning` |
| `/strategy-lab` | Config card; tabs Backtests, Quality Gate (run + review), Forward Paper | `GET /api/trading/config`, `GET /api/quality-gate/reports`, `/reports/{id}`, `/backtests`, `/forward-paper` | `POST /api/quality-gate/evaluate`, `/backtest`, `/walk-forward`, `/reports/{id}/review` | `features/strategies` |
| `/strategy-lab/versions` | Active config card only (no history) | `GET /api/trading/config` | – | `features/strategies` |
| `/strategy-lab/experiments` | Edge study vs random; auto-approved experiments | `GET /api/learning/edge-study`, `/experiments?limit=20` (60 s) | – | inline in page |
| `/strategy-lab/backtests` | Run backtest / walk-forward; table | `/config`, `/backtests` | `POST /api/quality-gate/backtest`, `/walk-forward` | `features/strategies` |
| `/strategy-lab/quality-gate` | Run gate, history, review dialog | `/reports`, `/reports/{id}` | `/evaluate`, `/reports/{id}/review` | `features/strategies` |
| `/system` | Redirect to `/system/health` | – | – | – |
| `/system/health` | Service health, freshness, data stats, data actions | `GET /health` (30 s), `GET /api/data/freshness` (60 s), `/stats` | `POST /api/data/backfill`, `/collect`, `/compute-indicators` | `features/system` |
| `/system/data-sources` | Freshness, stats, actions | same | same | `features/system` |
| `/system/scheduler` | **Hardcoded** job list (fake PENDING, `--` times) | none | – | `features/system` |
| `/system/audit` | **Placeholder** | none | – | `features/system` |
| `/system/settings` | Read-only rows, partly typed into the page | none | – | – |

## Problems found
- **Fake or placeholder content:** `/system/scheduler` shows static data; `/system/audit` is a placeholder; settings values are typed into the page. The redesign must show real data or a clear "not available" state.
- **Duplicates:**
  - Insights and proposals each exist twice: as tabs in `/learning` and as their own pages. The proposals tab copy is missing the PROMOTED status.
  - The same endpoint is fetched with different query keys: `["health"]` and `["system","health"]`; `["trading","config"]` and `["strategy","config"]`.
- **Dead code:** `features/dashboard/*` (kpi-row, cost-performance, equity-curve, recent-activity, recent-signals, system-health-summary) is not rendered by any route, but one test still covers it.
- **Unused:** local Geist fonts (the app loads Inter + JetBrains Mono from Google) and next-themes.
- **Unlinked routes:** `/market/[symbol]` has no link to it.

## Existing tests
Vitest, node environment: 29 tests in 7 files, covering formatters, series, API errors, month options, overview model, owner-dashboard model, and the dead `features/dashboard` panels. No test covers a page, hook or integration.
