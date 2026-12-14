# 12 — Instructions for an AI Coding Agent

You are implementing the frontend for AI Investor Bot from this specification package.

## 1. First actions

Before writing code:
1. Inspect the existing repository and preserve existing working code.
2. Identify the current backend API routes and schemas.
3. Compare them with `07_API_AND_DATA_CONTRACT.md`.
4. Record mismatches; do not silently invent backend behavior.
5. Check existing package manager and lockfile.
6. Confirm deployment and environment conventions.
7. Implement in small, verifiable steps.

If no frontend exists, initialize the project using the stack in `06_FRONTEND_ARCHITECTURE.md`.

## 2. Required implementation standards

- Use Next.js App Router, React, and strict TypeScript.
- Use reusable components and feature-based organization.
- Use Tailwind and shadcn/ui for primitives.
- Use Lucide React icons.
- Use TanStack Query for server state.
- Use Zustand only for cross-page UI state where justified.
- Use React Hook Form and Zod for forms.
- Use TradingView Lightweight Charts for candlestick charts.
- Use shared formatters for financial values and timestamps.
- Add tests for important state transitions and consequential actions.
- Run lint, typecheck, tests, and production build after each meaningful milestone.

## 3. Non-negotiable product rules

- Paper Trading only.
- No live order placement.
- No exchange trading secret in frontend.
- No fake live market data.
- No invented metrics.
- No client-side authoritative trading calculations.
- No automatic strategy deployment.
- No conflation of experiment approval and deployment approval.
- No look-ahead data in Decision Replay.
- No treating rejected/watchlist signals as executed trades.
- No treating signal score as win probability unless calibrated.

## 4. Mock data rules

If backend APIs are not ready:
- Use a dedicated mock adapter or fixture directory.
- Add a visible `DEMO DATA` or `MOCK DATA` label.
- Keep mock data out of production API code paths.
- Do not use realistic-looking changing values to imply live data.
- Make it easy to replace mock adapters with real API clients.

## 5. Build order

Implement in this order:
1. Theme tokens and typography.
2. App shell and navigation.
3. Shared primitives and states.
4. Overview page.
5. Market page.
6. Signal list and detail.
7. Paper portfolio.
8. Learning Center.
9. Strategy Lab and Quality Gate.
10. Decision Replay.
11. System Management.
12. Responsive and accessibility hardening.

## 6. Output expectations

At each milestone:
- Summarize files created/changed.
- Explain any API assumptions.
- List commands run and results.
- List known gaps.
- Do not claim completion if build/tests fail.
- Keep this documentation updated when implementation decisions change.

## 7. Avoid

- Giant monolithic page components.
- `any` types without a documented reason.
- Duplicated API clients.
- Hardcoded credentials.
- Direct database access from frontend.
- Unbounded polling.
- Rendering huge unpaginated datasets.
- Decorative charts with no real data contract.
- Unlabeled placeholder metrics.
- Buttons that look functional but do nothing.
