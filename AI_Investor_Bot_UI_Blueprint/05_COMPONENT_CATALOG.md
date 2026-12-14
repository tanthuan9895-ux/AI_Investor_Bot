# 05 — Component Catalog

## 1. Layout components

| Component | Responsibility |
|---|---|
| `AppShell` | Authenticated application wrapper |
| `AppSidebar` | Main navigation |
| `AppHeader` | Global header and status |
| `PageHeader` | Page title, description, actions |
| `Breadcrumbs` | Hierarchical navigation |
| `NotificationDrawer` | Global notification list |
| `UserMenu` | User preferences and sign-out |

## 2. Generic UI components

- `Button`
- `IconButton`
- `Card`
- `StatCard`
- `StatusBadge`
- `Tooltip`
- `Popover`
- `Tabs`
- `Select`
- `DateRangePicker`
- `SearchInput`
- `FilterBar`
- `DataTable`
- `Pagination`
- `EmptyState`
- `ErrorState`
- `LoadingSkeleton`
- `InlineAlert`
- `ConfirmDialog`
- `Drawer`
- `Toast`
- `CopyButton`

Prefer accessible primitives from shadcn/ui and compose product-specific components around them.

## 3. Trading components

| Component | Required display |
|---|---|
| `MarketTicker` | Symbol, price, change, timestamp |
| `TradingChart` | Candles, interval, overlays, loading/error |
| `IndicatorPanel` | Indicator name, value, timeframe |
| `MarketRegimeBadge` | Regime and provenance |
| `SignalCard` | Symbol, setup, score, status |
| `SignalScoreBreakdown` | Weighted criteria and values |
| `TradeRiskSummary` | Entry, SL, TP, risk, R/R |
| `ApprovalDialog` | Explicit paper-only confirmation |
| `PositionTable` | Open paper positions |
| `TradeHistoryTable` | Closed simulated trades |
| `EquityCurve` | Equity over time |
| `DrawdownChart` | Drawdown over time |
| `PerformanceBreakdown` | Metrics by symbol/setup/regime |

## 4. AI learning components

| Component | Required behavior |
|---|---|
| `LearningRunStatus` | Run state, timestamps, errors |
| `LearningReportCard` | Period, sample size, summary |
| `InsightCard` | Type, statement, evidence, limitations |
| `EvidencePanel` | Source metrics and sample |
| `PatternTable` | Pattern, count, measured outcomes |
| `HypothesisCard` | Hypothesis and validation status |
| `StrategyProposalCard` | Candidate summary and lifecycle |
| `ExperimentComparison` | Baseline/candidate comparison |
| `QualityGatePanel` | PASS/FAIL/INCONCLUSIVE with criteria |
| `DecisionTimeline` | Ordered historical events |

## 5. System components

- `ServiceHealthCard`
- `DataFreshnessIndicator`
- `SchedulerJobTable`
- `AuditLogTable`
- `BackupStatusCard`
- `SystemMetricChart`

## 6. Component contract

Each data-driven component should:
- Receive typed props.
- Avoid owning business rules.
- Support loading, empty, error, and stale states where relevant.
- Format values using shared formatters.
- Provide accessible labels and keyboard behavior.
- Avoid direct API calls from deeply nested presentational components.
- Not silently replace null/missing values with zero.

## 7. Naming conventions

- React components: PascalCase.
- Hooks: `useX`.
- Types/interfaces: PascalCase.
- Functions/variables: camelCase.
- Constants: UPPER_SNAKE_CASE where appropriate.
- Route segments: lowercase kebab-case.
