# Existing component map and fate in the redesign

Legend: **Replace** = rebuilt on the new design system with the same behaviour; **Merge** = folded
into one shared component; **Keep logic** = data/logic code kept, visuals replaced; **Delete** = unused.

## components/ui (shadcn base-nova on @base-ui/react)
| Component | Importers | Fate |
|---|---|---|
| button | 14 | Replace (variants: primary, secondary, ghost, danger; sizes sm/md) |
| dialog | 5 | Replace (one ConfirmDialog pattern for every write action) |
| select | 8 | Replace |
| input | 6 | Replace |
| tabs | 3 | Replace (underline tabs for pages, segmented control for filters) |
| tooltip | 2 | Replace (used for every metric explanation) |
| dropdown-menu | 1 | Replace |
| sheet | 1 (mobile sidebar) | Replace |
| skeleton | 31 | Merge with `common/loading-skeleton` |
| scroll-area | 1 | Keep |
| card | 2 | Replace with a quiet `Surface` (used sparingly) |
| badge, popover, separator | 0 | Replace (badge becomes the single status/label pill) |
| *new* table, toast (base-ui Toast), form field | – | Add |

## components/common
| Component | Used in | Fate |
|---|---|---|
| StatusBadge (40 statuses, uppercase) | 19 | Replace: sentence-case Vietnamese labels, icon/dot + text |
| EmptyState | 25 | Replace (quiet, no gradient icon) |
| ErrorState | 26 | Replace (with Retry) |
| loading-skeleton (4 variants) | 5 | Merge into Skeleton |
| StatCard | 1 | Merge into `Metric` |
| PaperModeBadge | 0 (2 inline copies) | Merge: one `PaperBadge` |
| DataFreshnessIndicator | 1 | Merge into `StatusDot` + text |

## components/layout
| Component | Fate |
|---|---|
| AppShell | Replace (no ambient background; new content width and padding) |
| AppSidebar (6 groups, 25 links) | Replace: 4 sections with sub-items (see plan) |
| AppHeader | Replace: compact status strip (PAPER, system, data, last update, strategy) |
| PageHeader | Replace (one page title style for all pages) |

## Near-duplicates to merge
| Pattern | Today | After |
|---|---|---|
| KPI / stat tile | StatCard, KpiCard, overview Kpi + NetPnlHero, owner Tile, cost Cell, 2× MetricCell, StatRow, DataCell, IndicatorCell, HealthCard | `HeroMetric` + `Metric` |
| Panel wrapper | pnl Panel, cost Panel, equity Frame, replay ChartSection, raw `glass-panel` ×110 | `Surface` + `Section` |
| P&L / equity charts | 5 implementations | `CumulativeChart`, `PeriodBars`, `EquityChart`, `DrawdownChart` |
| Approve/Reject dialogs | signals × 2 + inside proposal-card | `DecisionDialog` |
| Status dots | 5 variants | `StatusDot` |
| PnL cell | 2 copies | `MoneyCell` |

## features/* (logic kept, visuals replaced)
| Module | Notes |
|---|---|
| overview, owner-dashboard | Keep models + tests; rebuild visuals; `useSystemStatus` moves to `features/system/hooks` |
| analytics, signals, portfolio, market, replay, learning, strategies, system | Keep API hooks and models; rebuild components |
| dashboard | Delete components (unused) and their test; keep `useDashboardHealth` (header) |
| learning `insights-tab`, `proposals-tab` | Delete; tabs reuse the page components |
| strategy-lab/experiments page | Move inline queries into `features/strategies` |
