# Frontend audit (Stage 0, 2026-12-22)

Scope: `frontend/` only. No backend, API or database changes in Stage 0.
Companion maps: [ROUTE_AND_API_DEPENDENCY_MAP.md](ROUTE_AND_API_DEPENDENCY_MAP.md), [EXISTING_COMPONENT_MAP.md](EXISTING_COMPONENT_MAP.md).

## Stack (as installed)
| Area | Today |
|---|---|
| Framework | Next.js 14.2.21 app router, React 18, TypeScript 5 |
| Data | @tanstack/react-query 5; `lib/api/client.ts` (fetch, 30 s timeout, `ApiError`) |
| Styling | Tailwind **3.4**; `globals.css` (287 lines of CSS variables + glass/glow classes) |
| Components | shadcn/ui "base-nova" on **@base-ui/react** (not Radix), 14 files in `components/ui` |
| Icons | lucide-react only (55 files, 67 icons); no emoji icons |
| Charts | Recharts 3 (6 files), lightweight-charts 5 (2 files: market, replay) |
| Fonts | Inter + JetBrains Mono from Google; local Geist v1.2 files present but unused |
| State | zustand (sidebar only) |
| Tests | vitest, node env: 33 tests in 8 files (formatters, models, API errors; no page tests) |
| Auth | **none** (UI bound to 127.0.0.1) |

## What works and must be kept
- All 27 routes and their features, including the write actions: approve/reject signals, close a paper position, run learning, approve/reject proposals, run backtest / walk-forward / quality gate, review a gate report, data backfill/collect/compute.
- The data-integrity rules already in code: missing values show "—" and are never shown as 0; null profit factor; UTC month boundaries; only closed trades count.
- Overview (`/`) and P&L (`/performance`) pages from the earlier redesign: their logic and APIs stay, only the visuals change.

## Problems (why a full replacement is justified)
1. **Visual language is the opposite of the brief.** Glassmorphism (`glass-panel` 110 uses in 54 files), violet glows, gradients, an ambient background, a pulsing status dot, and violet as the primary colour.
2. **No real token system.**
   - About 1,990 arbitrary Tailwind values: 1,206 are `*-[var(--…)]` and 585 are `text-[Npx]`.
   - 23 different font sizes.
   - The type scale defined in Tailwind is almost unused.
   - The root font size is 14px, so every `rem` is off.
3. **Uppercase everywhere:** `uppercase` 152 times plus `.label-text` 58 times, and `tracking-wider` 117 times.
4. **Duplicates:**
   - About 10 KPI/stat-tile variants.
   - 4 panel wrappers.
   - 5 equity/P&L charts.
   - 2 skeleton systems.
   - 2 approve/reject dialog sets.
   - 3 PAPER badges.
   - Duplicate pages (the learning tabs vs `/learning/*`).
5. **Broken foundation.** `globals.css` imports `tw-animate-css` and `shadcn/tailwind.css`, which are **Tailwind v4** stylesheets, into a **v3** build. Some base-nova classes (`data-open:`, `outline-hidden`, `ring-3`, `--spacing()`) silently do nothing.
6. **Navigation:** 6 groups and 25 items, mostly English. Market, Decision Replay and the duplicated learning pages make it long.
7. **Language:** about 85–90% of the UI is English. The owner requires a fully Vietnamese UI. `<html lang="en">`.
8. **Fake content:**
   - `/system/scheduler` is a hardcoded job list with fake "PENDING" statuses.
   - `/system/audit` is a placeholder.
   - Settings values are typed into the page.
9. **Dead code:**
   - `features/dashboard/*` (6 components) is unused but still tested.
   - Unused components: `badge`, `popover`, `separator`, `PaperModeBadge`, `SkeletonPage`, and the common barrel.
   - Unused packages: `next-themes`, `react-hook-form`, `@hookform/resolvers`.
   - The `cn` npm package duplicates `clsx` + `tailwind-merge`.
10. **Chart colours are hardcoded** in the lightweight-charts files: 21 hex/rgba values in market and replay.
11. **Font:** the local Geist v1.2 lacks all 88 Vietnamese characters tested (ạ, ấ, ề, ữ…). Geist **1.10** (npm `geist`) covers them all (0 of 98 missing).

## Constraints respected in Stage 0
- No backend, API, schema, trading or learning change.
- Existing pages unchanged. The only additions:
  - the `geist` package;
  - an isolated `/design-system` route, with its own scoped CSS and fixed sample data, not linked from navigation.
