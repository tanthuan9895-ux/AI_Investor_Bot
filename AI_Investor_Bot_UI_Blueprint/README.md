# AI Investor Bot — UI Design & AI Coding Handoff

**Version:** 1.0  
**Product:** AI Investor Bot  
**UI direction:** Modern AI Dashboard  
**Platform:** Responsive Web Application  
**Primary mode:** Paper Trading only

This package is the implementation handoff for an AI coding agent or frontend developer. It translates the agreed UI blueprint into a practical set of Markdown specifications.

## Read order

1. `01_PRODUCT_SCOPE.md`
2. `02_DESIGN_SYSTEM.md`
3. `03_APP_LAYOUT_AND_NAVIGATION.md`
4. `04_SCREEN_SPECIFICATIONS.md`
5. `05_COMPONENT_CATALOG.md`
6. `06_FRONTEND_ARCHITECTURE.md`
7. `07_API_AND_DATA_CONTRACT.md`
8. `08_INTERACTION_STATES_AND_VALIDATION.md`
9. `09_SECURITY_AND_OPERATIONAL_REQUIREMENTS.md`
10. `10_RESPONSIVE_BEHAVIOR.md`
11. `11_IMPLEMENTATION_ROADMAP.md`
12. `12_AI_CODING_AGENT_INSTRUCTIONS.md`
13. `13_ACCEPTANCE_CRITERIA.md`

## Important implementation rules

- Build a real, usable web application, not a static mockup.
- Use clearly labeled mock data only where backend endpoints are not available.
- Never present mock data as live market data.
- Backend Python services are authoritative for trading calculations, risk, PnL, indicators, and strategy decisions.
- The MVP is **Paper Trading only**. Do not implement live order placement or exchange trading credentials in the UI.
- All approvals must be explicit, auditable, and protected against duplicate submission.
- Treat `INCONCLUSIVE` as distinct from `PASS` and `FAIL`.
- Display timestamps in the user's configured timezone; store/transport timestamps in UTC.
- Do not invent backend endpoints or claim an integration exists until it has been implemented and verified.

## Suggested initial stack

- Next.js (App Router)
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide React
- TanStack Query
- Zustand
- React Hook Form + Zod
- TradingView Lightweight Charts
- Recharts for non-candlestick analytics
- FastAPI backend
- PostgreSQL
- Docker Compose

Pin compatible dependency versions during implementation and commit the lockfile. Do not blindly install the latest major version of every package.
