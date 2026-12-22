# UI redesign implementation plan

Status: Stage 0 approved by the owner (2026-12-22, all four decisions accepted). **Stage 1 done.**
Review: open `http://localhost:3000/design-system`. It uses sample data only.

## Navigation: 4 sections (Vietnamese labels)
| Section | Sub-pages → existing route |
|---|---|
| **Tổng quan** | (single page) → `/` |
| **Giao dịch** | Tín hiệu → `/signals` (pending approvals become a "Chờ duyệt" tab, from `/approvals`) · Vị thế đang mở → `/portfolio` · Lịch sử lệnh → `/trades` · Thị trường → `/market` |
| **Trí tuệ AI** | Tổng quan học máy → `/learning` (Reports becomes a tab) · Khám phá chiến lược → *new view* · Thí nghiệm → `/strategy-lab/experiments` · Backtest → `/strategy-lab/backtests` · Quy luật → `/learning/patterns` · Nhận định → `/learning/insights` · Đề xuất chiến lược → `/learning/proposals` · Phiên bản chiến lược → `/strategy-lab/versions` · Cổng chất lượng → `/strategy-lab/quality-gate` |
| **Hệ thống** | Tình trạng → `/system/health` · Nguồn dữ liệu → `/system/data-sources` · Lịch chạy → `/system/scheduler` · Nhật ký → `/system/audit` · Cài đặt → `/system/settings` |

Nothing is deleted. Pages that are not in the menu stay reachable:
| Page | Where it is reached from |
|---|---|
| `/performance` (P&L by day/month/year) | "Xem báo cáo chi tiết" link under the dashboard chart |
| `/analytics` (monthly analysis) | Tab inside that report |
| `/replay/*` (decision replay) | "Xem lại quyết định" on a signal or trade |
| `/signals/[id]`, `/market/[symbol]` | Their lists |
| `/strategy-lab` (combined lab) | Redirects to Backtest (its tabs duplicate the sub-pages) |

### Owner decisions needed
1. **Thị trường (`/market`)** is not in the brief's Trading list. Proposal: keep it as the 4th Trading item.
2. **Performance reports** live under the dashboard (link), not in the menu. Is that OK?
3. **Short display.** The paper bot simulates RS-1 shorts using perpetual-futures costs, but it never trades futures or leverage, and it never trades real money. The UI will label these "Short giả định" (hypothetical short) next to "Long giả lập" and "Không vào lệnh", as the brief asks. This is display only; strategy logic does not change.

## Backend gaps (documented only; each needs separate approval, none is in Stage 0)
| UI need | Gap | Proposed read-only API |
|---|---|---|
| Dashboard coin comparison for 7d/30d/90d/1y/all | `/api/analytics/coins` is monthly only | `GET /api/analytics/coins-range?range&scope=current` |
| Real scheduler page | page is hardcoded | `GET /api/system/scheduler` (jobs, next run, last success from APScheduler + `LAST_SUCCESS`) |
| Audit log page | placeholder | none needed: use the existing `GET /api/system/events?activity_only=false` |
| Strategy versions history | only the active config | `GET /api/trading/strategy-versions` |
| Strategy discovery (research registry, candidates vs baseline) | research results live outside the DB | `GET /api/learning/research` (needs a small table + migration) |
| AI summary counts | derivable on the frontend from `/api/learning/experiments` | none for Stage 2 |

Until a gap is approved, the page shows "Chưa có dữ liệu từ hệ thống". It never shows invented numbers.

## Stages
| Stage | Content | Exit check |
|---|---|---|
| 0 ✅ | Audit, 10 docs, `/design-system` preview, `geist` 1.10 | Owner approval |
| 1 ✅ | Tokens into `globals.css` + Tailwind; Geist; `lang="vi"`; remove glass/glow/ambient and the Tailwind-v4 imports; new AppShell, sidebar (4 sections), header; shared components (Button, Input, Select, Tabs, Segmented, Badge, StatusDot, Metric, HeroMetric, Table, Tooltip, Dialog, Menu, Toast, Skeleton, Empty/Error/Stale states); remove dead code and unused packages; favicon | All pages still work (old content inside the new shell); screenshots; tests |
| 0 v2 ✅ | Reference-image analysis; 2-page prototype (Tổng quan, Thí nghiệm) at `/design-system/prototype/*` with labelled sample data; desktop + mobile screenshots | Approved 2026-12-22 |
| 1 v2 ✅ | Re-skin the Stage 1 shell with the v2 tokens: frame, icon rail + section sub-nav, header pills, mobile bottom bar; update shared components | All routes still work; screenshots |
| 2 ✅ | Dashboard (v2 layout: balance + AI card / PnL chart, metric strip, activity, market): hero + 5 KPIs, P&L charts (cumulative + per-period, day/week/month), coin table, AI summary, activity (`/api/system/events`) | 10-second check on screenshots; data matches API |
| 3 ✅ | Trading: signals (+ Chờ duyệt tab), open positions, history, market chart restyle | Write actions tested (approve, reject, close) |
| 4 ✅ | AI Intelligence: 9 pages; learning landing = what is being researched / tested / learned / failed / promising / validated | Copy reviewed in Vietnamese |
| 5 ✅ | System: health, data sources, scheduler, audit, settings | No hardcoded statuses left |
| 6 ✅ | QA: every route at 1440 / 820 / 390 px, console errors, empty/error/stale states, keyboard, contrast, build + tests | Screenshot set for review |

Each stage is deployed and verified live, then committed on `develop` and merged into `main`.

## Stage 1 notes
- Legacy CSS variable names (`--glass-*`, `--accent-violet`, `--text-*`…) now point at the new palette, so pages not yet rebuilt already use it; violet as a generic accent became the brand blue. New code uses only the new Tailwind names (`bg`, `surface`, `line`, `fg`, `brand`, `gain`, `loss`, `warn`, `ai`).
- Until stages 3–4, three pages stay in the menu so nothing becomes unreachable: "Chờ duyệt" (`/approvals`), "Xem lại quyết định" (`/replay`) and "Khám phá chiến lược" → `/strategy-lab`. A test checks that every route has a menu entry.
- Removed: `features/dashboard` (unused), the common barrel, the Geist v1.2 files, `favicon.ico`, and the packages `next-themes`, `cn`, `tw-animate-css`. `react-hook-form` is kept for the Stage 3 forms decision.
- Page titles and status badges are Vietnamese; page content is translated stage by stage.

## Risks
- **No authentication.** Write actions are open to anyone who can reach port 3000. Out of scope (owner decision needed). Keep 127.0.0.1-only access; add a login before any remote access.
- **Tailwind v3 vs base-nova v4 classes.** Stage 1 rewrites the ui components. A Tailwind v4 upgrade is avoided.
- **Old pages inside the new shell** will look mixed between Stage 1 and Stage 5. This is expected; each stage closes one area.

## Stage 1 v2 + Stage 2 notes (2026-12-22)
- The v2 tokens and component classes live in `frontend/src/styles/fx.css` (imported after `globals.css`). The `--ds-*` and legacy variables now point at the v2 palette, so every page already sits on navy surfaces inside the frame.
- The shell (`components/layout/app-shell.tsx`, `app-sidebar.tsx`, `app-header.tsx`) is backdrop → frame → header + icon rail + section sub-navigation. The sub-navigation can be folded from the rail. On mobile it becomes a pill row, and the rail becomes a bottom tab bar. `PageHeader` uses the 52 px light title on every page.
- Primary buttons are white with dark text, as in the reference.
- **The coin comparison gap is closed without a new endpoint.** `/api/analytics/overview?scope=current&start=…` already returns `by_symbol` (closed trades, net PnL) for any range, so `GET /api/analytics/coins-range` is not needed. Backend unchanged.
- Market card: price and 24 h change come from the existing hourly candles (`/api/data/candles/{symbol}/1h?limit=25`). This is a market display figure; it is not a bot performance metric.
- Activity rows are produced by `features/overview/describe.ts`, which only re-labels backend events in Vietnamese. For a closed trade, the net USDT is the value written by the executor.
- The old Executive Overview component was removed; `/` renders `features/overview/dashboard.tsx`.

## Stage 3 notes (2026-12-22)
- **Tín hiệu** has two tabs: "Tất cả tín hiệu" and "Chờ duyệt", which replaces `/approvals`; that address now redirects to `/signals?tab=pending`.
  - Proposals show as cards with Duyệt / Bỏ qua.
  - The detail page shows the score parts, the trade plan, the decision and links to the decision replay.
  - Fix: the list showed no score because the history API returns `score`, not `score_total`.
  - SMA50 / RS-1 signals have no score parts, so the detail page says so instead of drawing empty bars.
- **Navigation:** Giao dịch = Tín hiệu, Vị thế đang mở, Lịch sử lệnh, Thị trường. "Chờ duyệt" and "Xem lại quyết định" are reached from Tín hiệu and from the trade tables, and are kept active via `alsoActiveFor`.
- **Vị thế đang mở:**
  - summary strip;
  - open positions with manual close and a confirm step;
  - equity chart;
  - all-time performance.
  
  "Vốn đang dùng" shows "—" because no endpoint returns the exposure; we do not add up notionals on the frontend.
- **Lịch sử lệnh:**
  - coin / direction / result pills;
  - sortable close time and net PnL;
  - a warning below 30 trades;
  - "Xem lại" per trade.
- **Thị trường:** coin and timeframe pills, the candlestick chart, an indicator strip and plain-language readings. The indicator API exposes EMA, not SMA50; the frontend does not compute SMA50.
- **Xem lại quyết định:**
  - a verdict card (Đã vào lệnh / Không vào lệnh, with the reason);
  - the chart at signal time, plus a clearly labelled hindsight chart;
  - a 7-step timeline.
  
  Fix: entry slippage is an absolute price difference, not a percentage.
- **Shared:**
  - `lib/trading-labels.ts`: direction, pair, exit reason, and Vietnamese risk/rejection reasons;
  - `components/common/direction-chip.tsx`: one neutral chip with an arrow; violet stays AI-only.
- **Backend gaps found (all fixed 2026-12-22, owner-approved backend fixes):**
  - an exposure field → fixed: `/api/trading/portfolio` returns `open_notional_usdt` and `exposure_pct`; "Vốn đang dùng" shows them.
  - `signal_uid` on `/api/trading/positions` → fixed (the tables already link through `/api/trading/trades`).
  - offset paging on `/api/trading/trades` → fixed: `offset`, `total`; Lịch sử lệnh loads older trades 200 at a time.
  - SMA50 in `/api/data/indicators` → fixed with `GET /api/data/sma/{symbol}/{timeframe}?length=50`; the market chart draws SMA50.
  - structured reason codes → fixed: signals carry `rejection_code`; `reasonLabel` maps it to Vietnamese.

## Stage 4 notes (2026-12-22)
- **Trí tuệ AI** has nine pages in the v2 design, all Vietnamese:
  - **Tổng quan học máy** (`/learning`): the current conclusion (the only AI card), the latest experiment with its criteria, "AI đang làm gì" (six questions answered from real data), latest insights and proposals.
  - **Nhận định**: the edge-study table, and one card per research question with sample size, period, limitations and the original English text.
  - **Quy luật**: executed vs watch vs rejected (hypothetical) signals, results by coin / regime / exit reason, and per-signal results.
  - **Đề xuất chiến lược**: who decides what (AI may run experiments; applying a strategy is the owner's decision; never live). Approve and reject only show for PENDING.
  - **Báo cáo học máy**: learning runs with details, and the manual run button.
  - **Khám phá chiến lược** (`/strategy-lab`): the active strategy, the forward PAPER trial, candidates and the edge study. Tabs were removed; each feature has its own route.
  - **Thí nghiệm**: the selected experiment with every criterion (pass and fail), candidate vs baseline net R, quarterly net R bars from `dev_results.quarters` (no frontend recalculation), the evaluation rules from `policy`, and all experiments with filters.
  - **Backtest**: the form with Vietnamese validation, and a results table with expandable cost rows.
  - **Phiên bản chiến lược**: the running version (read-only), its parameters, and the versions seen in backtests and experiments.
  - **Cổng chất lượng**: the verdict, trading and system checks, the owner review and the history.
- Backend-written English (insights, proposals, approval notes) is translated by sentence patterns in `features/learning/lib/translate.ts`; unmatched sentences stay in English.
- **Backend gaps found (not changed; each needs approval):**
  - `/api/learning/experiments` is about 4 MB because it includes `dev_results.entries`; a summary endpoint would help. → fixed: the list drops per-trade `entries` unless `include_entries=true`; `/experiments/{id}` keeps them. No list consumer used them.
  - The backtest endpoint simulates PULLBACK only, so the form cannot backtest SMA_TREND v12. **Still open:** it needs a new SMA_TREND / RS-1 simulator, which touches how strategies are judged; owner decision.
  - No endpoint lists strategy versions. → fixed: `GET /api/trading/strategy-versions` (role, parent, ledger start, backtest and experiment counts); **Phiên bản chiến lược** lists every stored version from it.
  - The quality-gate report has no per-criterion pass/fail or thresholds; the frontend reads them from the report text. → fixed: reports carry `criteria` (value, operator, threshold, `met`); the page shows them grouped as sample vs performance, and the trial meters take thresholds from the latest report. Report-text parsing is kept only for the assessment line.
  - Forward-paper snapshots do not name their strategy version, and they report 0 instead of null when there are no trades. → fixed: snapshots carry `strategy_version`; win rate, Profit Factor and expectancy are null before the first closed trade.
  - Learning runs and forward paper return 0 instead of null for ratios with 0 trades. → fixed: both return null; the pages show "—" from the API value.
  - `types/learning.ts` and `types/strategy.ts` lack fields the API sends; they are extended locally in the features. → fixed for the new fields (`criteria`, `strategy_version`, `StrategyVersion`, `ShortRules`). The RS-1 rules on the strategy pages now come from `short_rules` of `/api/trading/config` instead of hardcoded text.

## Stage 5 notes (2026-12-22)
- **Hệ thống** has five pages in the v2 design, all Vietnamese:
  - **Tình trạng**: services (API, database, scheduler, market data, signal generation), the PAPER-only mode with the active strategy, key jobs, and freshness per coin and timeframe.
  - **Nguồn dữ liệu**: totals, every series with staleness, allowed staleness, candles, gaps and first date, and the three data actions (backfill asks for confirmation).
  - **Lịch chạy**: real last-run times from `/api/system/status` (`last_success`, `cron_last_run`) for the 15 scheduler jobs, which mirror `INTERVAL_JOBS` / `CRON_JOBS`. The status is "on schedule", "late", "not recorded" or "stopped". The old page had placeholder rows.
  - **Nhật ký**: real events from `/api/system/events?activity_only=false`, grouped and filterable, with the original text on click. The old page was a placeholder.
  - **Cài đặt**: read-only trading settings from `/api/trading/config`, the safety rules, display conventions and connection.
- Event descriptions now label shorts "Short giả định" everywhere (dashboard included), and describe `backfill_complete`.
- **Backend gaps found (all fixed 2026-12-22):**
  - Only three jobs recorded their last success, in memory → fixed: every job records its last success and failure in `scheduler_job_runs` (migration 0015), kept across restarts.
  - `/api/system/events` had no paging or type filter → fixed: `offset`, repeatable `type`, `total`, plus `GET /api/system/event-types`; Nhật ký pages 50 at a time and its group filter covers the whole log.
  - The job list was mirrored in the frontend → fixed: `GET /api/system/jobs` (cadence, next run, last success/failure, last error); the frontend keeps only Vietnamese descriptions and shows unknown jobs by their backend name.
  - `POST /api/data/backfill` was synchronous → fixed: it returns 202 and runs in the background; `GET /api/data/backfill/status` is polled every 3 s while it runs.

## Stage 6 notes (2026-12-22)
- Root font size is now 16px (browser default).
- `/performance` (Báo cáo lời/lỗ) and `/analytics` (Phân tích theo tháng) were rebuilt in the v2 design. Frontend-computed metrics were removed: running PnL sums, average cost per trade and the signal conversion rate.
- **QA method:** Playwright 1.49 in docker, with every route at 1440 / 820 / 390 px (28 routes, 84 page loads). Each load records console errors, failed requests, page-level horizontal overflow and axe-core 4.10 (WCAG 2 A/AA), and takes a full-page screenshot. The script is in the session scratchpad and is not part of the repo.
- **Keyboard:** on 4 pages the first Tab lands on the skip link "Bỏ qua menu", and the next 11 focus stops all show a visible focus style.
- **Error states:** with the API unreachable, 7 key pages show "Không tải được …" with a retry button. None crash.
- **Fixed:**
  - roles for pass/fail icons and loading rows;
  - `aria-expanded` moved from a table row to its button;
  - chart containers are figures;
  - scrollable tables are focusable, with an outline;
  - `.sr-only` labels inside scrollable tables widened the page; `.overflow-x-auto` is now `position: relative`;
  - segmented-control buttons no longer shrink and overlap;
  - Lịch chạy on mobile shows the schedule and last run under the job name;
  - the 404 page is in Vietnamese.
- **Final sweep:** no axe violations and no page-level overflow at any width. The only console message is the expected 404 on the 404 route. In one run, the ~4 MB `/api/learning/experiments` request failed once inside the test proxy and passed on rerun; this is the known payload-size gap.
- **Backend gaps found (not changed; each needs approval):**
  - `/api/analytics/pnl` has no cumulative series. → fixed: each bucket has `cumulative_net` (null for buckets not started); **Báo cáo lời/lỗ** draws it as a dashed line.
  - `/api/analytics/pnl` returns 0 instead of null for periods with no trades. → handled: a 0 net for an empty bucket is a true 0; every ratio (win rate, average cost) is null without trades, and the page shows "—" for empty buckets.
  - No average cost per trade, and no monthly signal conversion rate. → fixed: `avg_cost_per_trade` on totals, coins and buckets; `signal_to_execution_rate` per month in `/api/analytics/frequency`. Both are shown as sent.
  - The frequency note is English-only. → fixed: `note_code` (`LOW_FREQUENCY_BY_DESIGN`) is shown in Vietnamese.
