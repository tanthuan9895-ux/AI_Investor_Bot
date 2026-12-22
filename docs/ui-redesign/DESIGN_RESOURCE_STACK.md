# Design resource stack

The rule: reuse what is installed and add only what gives clear value.
Before adding anything, `package.json` and `package-lock.json` were checked.

| Need | Choice | Status | Why |
|---|---|---|---|
| Font | **Geist 1.10** (npm `geist`, Vercel, OFL) | **Added in Stage 0** (`1.10.0`, exact) | Brief's preferred font. The bundled v1.2 files lack Vietnamese; 1.10 covers it. It is self-hosted through `next/font/local` (no Google request at runtime), and Next 14.2's Google font list does not include Geist |
| Icons | lucide-react | Installed | Already the only icon set |
| Primitives | shadcn/ui on @base-ui/react | Installed | Keep base-ui (already the primitive layer); restyle all components |
| Toast | base-ui Toast | Installed (part of @base-ui/react) | No need for sonner |
| Table | Plain semantic `<table>` + shared styles | – | A data-grid library is not needed for ≤ 200 rows |
| Forms | react-hook-form + zod | rhf installed but unused; zod used | Stage 3+: use for backtest and reject forms (shadcn Form); otherwise remove rhf |
| Styling | Tailwind 3.4 + CSS variables | Installed | **Stay on v3** (no stack upgrade). Stage 1 removes the two Tailwind-v4 stylesheet imports and rewrites the base-nova classes that v3 does not understand |
| Analytics charts | Recharts 3 | Installed | P&L, equity, drawdown, distributions, experiments |
| Market charts | lightweight-charts 5 | Installed | Candles, volume, indicators (market, replay); colours move to tokens |
| Animation | CSS transitions + base-ui data attributes | – | **Motion not added for now.** Every animation the brief allows (hover, dropdown, small page fade, loading) is a CSS transition. Add `motion` later only if a specific interaction needs it |

## To remove in Stage 1 (after checking each is unused)
| Package | Reason |
|---|---|
| `next-themes` | Dark only; never imported |
| `cn` | Duplicates `clsx` + `tailwind-merge` (both installed); `lib/utils.ts` will use them directly |
| `tw-animate-css` | Tailwind v4 stylesheet in a v3 build |
| `@hookform/resolvers`, `react-hook-form` | Only if Stage 3 does not use them for forms |

The `shadcn` package is a CLI plus a CSS file. It stays as a devDependency for adding components, but its v4 CSS import is removed.

No other dependency changes are planned.
