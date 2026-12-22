# Font and typography

## Family
- **Geist Sans 1.10** for all UI text and numbers, from `geist/font/sans` (self-hosted via `next/font/local`).
- **Geist Mono 1.10** only for technical identifiers (signal/trade IDs, raw symbols in logs).
- Fallback stack: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`.
- Why not the bundled `GeistVF.woff`: it is v1.2 and is missing every Vietnamese precomposed character tested (88/88). v1.10 is missing 0/98.
- Removed in Stage 1: Inter, JetBrains Mono (Google), the old local Geist files.

## Implementation (Stage 1)
- `app/layout.tsx` sets `GeistSans.variable` and `GeistMono.variable` on `<html lang="vi">`.
- Tailwind `font-sans` = `var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`.
- Tailwind `font-mono` = `var(--font-geist-mono), ui-monospace, monospace`.
- `body` sets `font-variant-numeric: tabular-nums` globally; `.num` sets it on a single element.

## Numerals
- `font-variant-numeric: tabular-nums` on every number. Columns align and values do not jitter when they update.
- Money uses Vietnamese format with a real minus sign: `+1.284,50`, `−888,08`, `10.000,00`.
- The sign is always shown for P&L. The unit (USDT) is in secondary colour after the number.
- Missing values are "—". Zero is "0,00". A percentage keeps 1 decimal; a P&L figure keeps 2.

## Scale (px, independent of the root size)
The html root stays at 14px until every page is rebuilt (Stage 6): changing it earlier would
enlarge every rem-based size on the pages not yet redesigned. New components size text in px
(Tailwind names `text-hero`, `text-page`, `text-section`, `text-metric`, `text-body`,
`text-small`, `text-label`, `text-caption`), so they are not affected.
| Token | Size / line | Weight | Use |
|---|---|---|---|
| display | 40 / 44 | 600, −0.02em | only the design-system page and empty hero screens |
| hero | 36 / 40 | 600, −0.02em | Net P&L |
| page | 24 / 32 | 600, −0.01em | page title |
| section | 16 / 24 | 600 | section and chart titles |
| metric | 22 / 28 | 600 | secondary KPI values |
| body | 14 / 22 | 400 | text |
| small | 13 / 20 | 400 | secondary text, table cells |
| label | 12 / 16 | 500 | field and metric labels (sentence case, **never uppercase**) |
| caption | 12 / 16 | 400 | units, timestamps, chart notes |
| mono | 12 | 400 | IDs |

Nothing smaller than 12px. That removes today's 9, 10 and 11px text (316 occurrences).

## Rules
- At most 3 sizes in one component.
- Weight 600 for titles and key numbers, 500 for labels and active items, 400 elsewhere. No 700 or more.
- Truncate long text with an ellipsis and a `title` attribute; numbers never wrap.
