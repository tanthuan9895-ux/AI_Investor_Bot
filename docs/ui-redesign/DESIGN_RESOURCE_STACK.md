# Design resource stack and dependency record

The rule: reuse what is installed and add only what gives clear value.
`package.json` and `package-lock.json` were checked before every change.
This file is the record of every frontend dependency and why it is there.

## Resource stack
| Need | Choice | Where it lives |
|---|---|---|
| Font | **Geist 1.10** (Sans + Mono), self-hosted from the npm `geist` package | `app/layout.tsx` (`GeistSans.variable`, `GeistMono.variable`); Tailwind `font-sans` / `font-mono` |
| Icons | **lucide-react** only, outline, stroke 1.75 | `config/icons.ts` (semantic map); [ICON_USAGE_GUIDELINES.md](ICON_USAGE_GUIDELINES.md) |
| Components | **shadcn/ui** pattern on **@base-ui/react**, restyled to the design system (Tailwind v3) | `components/ui/*` |
| Toast | base-ui Toast (part of @base-ui/react) | prototyped in `features/design-system/primitives.tsx` |
| Styling | Tailwind CSS 3.4 + CSS variables | `app/globals.css`, `tailwind.config.ts` |
| Analytics charts | **Recharts 3** | P&L, equity, drawdown, distributions |
| Market charts | **TradingView Lightweight Charts 5** | `features/market`, `features/replay` |
| Chart colours | one theme file (canvas charts cannot read CSS vars) | `lib/chart-theme.ts` |
| Animation | CSS transitions + base-ui `data-starting-style` / `data-ending-style`; `prefers-reduced-motion` honoured globally | no library |
| Brand | SVG mark, logo lock-up, favicon | `components/brand/logo.tsx`, `app/icon.svg` |

## Dependencies (current `package.json`)
### Runtime
| Package | Version | Purpose | Used in |
|---|---|---|---|
| next, react, react-dom | 14.2.21 / 18 | framework | everywhere |
| @base-ui/react | ^1.9.0 | accessible primitives (dialog, select, menu, tabs, tooltip, toast, sheet) | 13 files |
| @tanstack/react-query | ^5.108 | API data fetching and caching | 12 files |
| recharts | ^3.11 | analytics charts | 6 files |
| lightweight-charts | ^5.4 | candlestick charts | 2 files |
| lucide-react | ^1.91 | icons | 54 files |
| geist | **1.10.0** (exact) | font; the bundled v1.2 files lacked all Vietnamese glyphs | 2 files |
| class-variance-authority | ^0.7 | component variants (button, badge, tabs) | 3 files |
| clsx + tailwind-merge | ^2.1 / ^3.7 | `cn()` class merging; tailwind-merge is configured for the custom text sizes | `lib/utils.ts` |
| date-fns | ^4.4 | date formatting | 3 files |
| zod | ^4.6 | dialog input validation | 2 files |
| zustand | ^5.1 | sidebar UI state | 1 file |

### Development
`typescript`, `eslint` + `eslint-config-next`, `tailwindcss` 3.4, `postcss`, `vitest`, `@types/*`, and **`shadcn`** (CLI for adding components; moved from runtime dependencies because it is never imported).

## Change log
| Date | Change | Reason |
|---|---|---|
| 2026-12-22 (Stage 0) | **added** `geist@1.10.0` | Vietnamese glyph coverage (0/98 missing vs 88/88 in v1.2); self-hosted via `next/font/local`; Next 14.2's Google list has no Geist |
| 2026-12-22 (Stage 1) | **removed** `next-themes` | dark only; never imported |
| 2026-12-22 (Stage 1) | **removed** `cn` | duplicated clsx + tailwind-merge |
| 2026-12-22 (Stage 1) | **removed** `tw-animate-css` (and the `shadcn/tailwind.css` import) | Tailwind v4 stylesheets loaded into a v3 build; their classes did nothing |
| 2026-12-22 (Stage 1) | **removed** Inter + JetBrains Mono (`next/font/google`) | one font family (Geist) |
| 2026-12-22 (addendum) | **removed** `react-hook-form`, `@hookform/resolvers` | never imported; Stage 3 re-adds them only if the forms need them, with a reason recorded here |
| 2026-12-22 (addendum) | **moved** `shadcn` to devDependencies | CLI only |

## Decided against
| Package | Why not |
|---|---|
| `motion` | Every animation the brief permits (hover, dropdown, page fade, loading) is a short CSS transition. A 30+ kB library adds no clear value now. Revisit only for a specific interaction CSS cannot do, and record it here |
| `sonner` | base-ui already ships a Toast |
| a data-grid library | tables hold ≤ 200 rows; semantic `<table>` plus shared styles is enough |
| Tailwind v4 upgrade | not needed for the redesign; would touch every file |
| icon packs other than lucide, image or illustration packs | one icon library, no decorative imagery |
