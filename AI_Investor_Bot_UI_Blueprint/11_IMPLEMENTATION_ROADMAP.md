# 11 — Implementation Roadmap

## Phase 1 — Foundation

Deliver:
- Next.js App Router project.
- TypeScript strict mode.
- Tailwind and shadcn/ui.
- Theme tokens.
- App shell.
- Sidebar/header.
- Route skeletons.
- Authentication boundary.
- Typed API client.
- Error/loading/empty primitives.
- Basic tests and lint/typecheck.

Acceptance:
- All primary routes load.
- Navigation works.
- Layout is responsive.
- No production route relies on hardcoded fake live data.

## Phase 2 — Trading UI

Deliver:
- Overview.
- Market Intelligence.
- Signal Center and detail.
- Approval Queue.
- Paper Portfolio.
- Trade history.
- Candlestick and analytics charts.
- REST integration for available backend routes.

Acceptance:
- API data renders correctly.
- Stale/error states are visible.
- Paper approval is confirmed and duplicate-safe.
- Financial values match backend.

## Phase 3 — AI Intelligence

Deliver:
- Learning Center.
- Reports.
- Patterns.
- Insights.
- Proposals.
- Strategy Lab.
- Candidate comparison.

Acceptance:
- Facts, hypotheses, and limitations are visually distinct.
- Sample size and time window are visible.
- Experiment approval is separate from deployment approval.
- Quality Gate supports PASS, FAIL, INCONCLUSIVE.

## Phase 4 — Advanced and operations

Deliver:
- Decision Replay.
- System Health.
- Audit Logs.
- Scheduler history.
- Backup status.
- WebSocket event updates.
- Responsive refinement.
- Accessibility and security review.

Acceptance:
- Replay is point-in-time safe.
- System health reflects backend status.
- Critical actions are audited.
- WebSocket reconnects safely.
- Mobile and desktop flows are usable.

## Suggested sprint sequence

1. Sprint 1: app shell, design tokens, routing, primitives.
2. Sprint 2: overview and market UI.
3. Sprint 3: signals, detail, approval workflow.
4. Sprint 4: portfolio and analytics.
5. Sprint 5: learning center and insights.
6. Sprint 6: strategy lab and Quality Gate.
7. Sprint 7: Decision Replay and system management.
8. Sprint 8: hardening, accessibility, responsive, integration tests.

Actual duration depends on backend readiness and available development capacity.
