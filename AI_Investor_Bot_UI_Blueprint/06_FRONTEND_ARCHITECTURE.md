# 06 — Frontend Architecture

## 1. Stack

Recommended:
- Next.js App Router.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Lucide React.
- TanStack Query for server state.
- Zustand for small cross-page client state.
- React Hook Form + Zod for forms.
- TradingView Lightweight Charts for candles.
- Recharts for analytics charts.

Use a stable compatible version set and commit the package lockfile.

## 2. Architecture principles

1. Feature-based organization.
2. Route components compose feature components.
3. API access lives in a typed API layer.
4. Backend is authoritative for financial/trading calculations.
5. Server state is managed with TanStack Query.
6. UI-only state is managed locally or in Zustand.
7. Avoid unnecessary global state.
8. Avoid putting secrets in browser bundles or browser storage.
9. Keep chart rendering isolated from page composition.
10. Use reusable formatters for money, price, percent, quantity, and time.

## 3. Suggested folder structure

```text
frontend/
├── app/
│   ├── (auth)/
│   │   └── login/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── market/
│   │   │   ├── page.tsx
│   │   │   └── [symbol]/page.tsx
│   │   ├── signals/
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx
│   │   ├── approvals/page.tsx
│   │   ├── portfolio/page.tsx
│   │   ├── trades/page.tsx
│   │   ├── learning/
│   │   │   ├── page.tsx
│   │   │   ├── reports/page.tsx
│   │   │   ├── patterns/page.tsx
│   │   │   ├── insights/page.tsx
│   │   │   └── proposals/page.tsx
│   │   ├── strategy-lab/
│   │   │   ├── page.tsx
│   │   │   ├── versions/page.tsx
│   │   │   ├── experiments/page.tsx
│   │   │   ├── backtests/page.tsx
│   │   │   └── quality-gate/page.tsx
│   │   ├── replay/
│   │   │   ├── page.tsx
│   │   │   └── [signalId]/page.tsx
│   │   └── system/
│   │       ├── page.tsx
│   │       ├── health/page.tsx
│   │       ├── data-sources/page.tsx
│   │       ├── scheduler/page.tsx
│   │       ├── audit/page.tsx
│   │       └── settings/page.tsx
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── ui/
│   ├── layout/
│   ├── charts/
│   ├── trading/
│   ├── learning/
│   ├── strategy/
│   └── common/
├── features/
│   ├── dashboard/
│   ├── market/
│   ├── signals/
│   ├── portfolio/
│   ├── learning/
│   ├── strategies/
│   ├── replay/
│   └── system/
├── lib/
│   ├── api/
│   ├── websocket/
│   ├── formatters/
│   ├── constants/
│   └── utils/
├── hooks/
├── stores/
├── types/
├── config/
├── public/
├── tests/
├── package.json
└── tsconfig.json
```

## 4. Feature module pattern

Example:

```text
features/signals/
├── api/
│   └── signals-api.ts
├── components/
│   ├── signal-table.tsx
│   ├── signal-card.tsx
│   ├── signal-detail.tsx
│   └── signal-filters.tsx
├── hooks/
│   └── use-signals.ts
├── schemas/
│   └── signal-schema.ts
├── types/
│   └── signal.ts
└── utils/
    └── signal-formatters.ts
```

Keep components focused. Do not create a single giant page component containing all fetching, state, formatting, and rendering logic.

## 5. Data fetching

- Use TanStack Query for API data.
- Define query keys centrally by feature.
- Configure retry behavior thoughtfully; do not retry non-idempotent actions automatically.
- Use pagination for large tables.
- Use query invalidation after successful mutations.
- Handle request cancellation on route changes where appropriate.
- Use polling only where justified.
- Prefer WebSocket for meaningful live events, not for every historical data request.

## 6. State ownership

| State | Owner |
|---|---|
| Market candles/history | API / TanStack Query |
| Signals and trades | API / TanStack Query |
| Learning reports | API / TanStack Query |
| Selected symbol/timeframe | URL or lightweight UI store |
| Sidebar open/collapsed | UI store |
| Dialog open/close | Local component state |
| Form input | React Hook Form |
| Auth/session | Secure server-managed session |

## 7. Environment variables

Use server-side environment variables where possible.

Example names:
- `NEXT_PUBLIC_API_BASE_URL` only for a non-secret API origin.
- `API_INTERNAL_BASE_URL` for server-to-server access.
- `NEXT_PUBLIC_APP_NAME`.

Never put exchange API secrets, database credentials, signing keys, or private tokens in `NEXT_PUBLIC_*` variables.

## 8. Rendering guidance

- Use Server Components by default for static composition where practical.
- Use Client Components for interactive charts, filters, dialogs, and browser-side state.
- Keep chart components client-side and dynamically load them if needed.
- Avoid rendering large datasets in one client component.
- Use pagination, virtualization, or aggregation for large tables.
