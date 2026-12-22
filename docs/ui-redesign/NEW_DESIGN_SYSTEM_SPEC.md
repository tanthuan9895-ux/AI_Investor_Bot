# New design system: Premium Minimal Fintech, dark

Live reference: `/design-system` (sample data only). Source of truth for values:
`frontend/src/features/design-system/tokens.css` (Stage 1 moves them to `globals.css` + `tailwind.config.ts`).

> **Stage 0 v2 (2026-12-22): visual direction revised.** The owner chose a reference dashboard as the primary visual benchmark after reviewing Stage 1. The principles, data rules, type family (Geist), icon set and chart libraries below still apply. The **surfaces, navigation, title scale and chart treatment** are superseded by the v2 language in [REFERENCE_IMAGE_DESIGN_ANALYSIS.md](REFERENCE_IMAGE_DESIGN_ANALYSIS.md):
> - a navy-black app frame inside a blue-violet backdrop;
> - a white-active icon rail;
> - 52 px light titles;
> - radius-24 navy cards;
> - a single gradient AI card;
> - a white primary chart line on a dotted grid.
>
> The prototype lives at `/design-system/prototype/dashboard` and `/design-system/prototype/experiments` (tokens in `frontend/src/features/prototype/fx.css`). Once it is approved, these tokens replace the Stage 1 values in `globals.css` and `tailwind.config.ts`.

## Principles
1. **Hierarchy over decoration.** Net P&L is the loudest element on a page. Everything else steps down.
2. **Not everything is a card.** Use whitespace, type and 1px dividers. A surface (card) only groups a chart or a table that needs a boundary.
3. **Colour has a job.**
   - Green/red = money.
   - Amber = warning and PAPER.
   - Blue = action and cumulative line.
   - Violet = AI identity only.
   - Everything else is neutral.
4. **Honest numbers.**
   - Missing data shows "—", never 0.
   - Sample-size warnings.
   - "Not available" states.
   - Labelled incomplete periods.
   - UTC everywhere.
5. **Vietnamese UI.** Sentence case, no uppercase labels. Standard terms without a common Vietnamese form stay (Profit Factor, Long/Short, SMA50, USDT, PAPER).
6. **Dark only.** One theme; no toggle (next-themes removed).

## Colour tokens
| Token | Value | Use |
|---|---|---|
| `--bg` | #0B0D12 | page |
| `--bg-2` | #10141C | inputs, segmented controls |
| `--bg-elevated` | #171C26 | popovers |
| `--surface` | #151A23 | the few cards (charts, tables) |
| `--surface-2` | #1B2230 | active nav, secondary buttons |
| `--surface-hover` | #202938 | hover |
| `--line` / `--line-strong` | rgba(161,167,179,.10 / .18) | dividers / input borders |
| `--text` | #F3F4F6 | primary, 15.9:1 on surface |
| `--text-2` | #A1A7B3 | secondary, 7.2:1 |
| `--text-3` | **#7E8696** | muted, 4.8:1. The brief's #737B8A gives only 4.1:1 on surface and fails WCAG AA, so it was adjusted |
| `--blue` | #668CFF | primary button, focus ring, cumulative line, selected tab |
| `--violet` | #9B87F5 | AI identity only (AI nav icon, "đang nghiên cứu" badge) |
| `--amber` | #FBBF24 | warnings, stale data, PAPER |
| `--gain` / `--loss` | #34D399 / #F87171 | **money text** (9.1:1 / 6.3:1) |
| `--gain-fill` / `--loss-fill` | **#0FA57A / #F0605D** | **chart fills** |

### Validation (run with the dataviz palette validator, not eyeballed)
- **#34D399 / #F87171 as fills.**
  - Too light for marks: L 0.77 / 0.71, outside the 0.48–0.70 band.
  - Red/green colour-blind separation is only ΔE 6.5 (deutan).
  - Kept for text only.
- **#0FA57A / #F0605D as fills.** Lightness in band, contrast ≥ 3:1, normal-vision ΔE 29.4, deutan ΔE 8.0 (target ≥ 8).
- **Secondary encoding is still required for gain/loss.** It is always present:
  - +/− sign on every value;
  - bars above or below the zero line;
  - text labels.
- **Blue #668CFF vs violet #9B87F5:** normal-vision ΔE 7.0, protan ΔE 1.3, which **fails**. **Rule:** violet is never used as a data series next to blue.
- **Coins are never colour-coded.** Coin comparison uses rows plus gain/loss bars, so no 4-hue categorical palette is needed. The cap for comparing coins by colour would be 3.

## Typography
See [FONT_AND_TYPOGRAPHY_SPEC.md](FONT_AND_TYPOGRAPHY_SPEC.md).
- Geist 1.10 for everything. Geist Mono only for technical IDs.
- Tabular numerals for every number.
- The scale is in px so it is independent of the old 14px root.

## Spacing and layout
- 4px base. Steps 4 / 8 / 12 / 16 / 24 / 32 / 40 / 64 / 96.
- Page padding 32px on desktop, 24px on tablet, 16px on mobile. Content max width 1280px.
- Section gap 40px on dashboards. Gap inside a section 16–24px.
- Breakpoints (Tailwind): sm 640, md 768, lg 1024 (sidebar appears), xl 1280 (KPI row goes to one line).

## Shape and depth
- Radius: 6px (small controls), 10px (buttons, inputs, popovers), 14px (surfaces). Pills: full radius.
- Borders: 1px `--line` on surfaces only.
- Shadows only on floating layers: popover, menu, dialog, toast (`0 12px 32px rgba(0,0,0,.45)`). No glows.

## Components (prototyped in the preview)
| Component | Spec |
|---|---|
| Button | 36px (sm 30). Primary = blue fill with dark text. Secondary = surface-2. Ghost. Danger = red outline. Disabled at 45% opacity |
| Input / Select | 36px, `--bg-2`, line-strong border. Errors show a red border plus text, `aria-invalid` |
| Segmented control | Range and bucket filters (`aria-pressed`) |
| Tabs | Underline, blue 2px indicator (`role=tab`, `aria-selected`) |
| Badge | 22px pill, sentence case, dot + text. Tones: neutral, gain, loss, warn, info, AI, PAPER |
| HeroMetric | 36px value, unit in secondary, return % and previous period below |
| Metric | 12px label (+ info tooltip), 22px value, 12px context line. No card; divided by 1px lines on xl |
| Table | 12px header in muted, 13px rows, 12px padding, numbers right-aligned and tabular, sortable headers with `aria-sort`, row hover |
| Tooltip | Every metric gets a plain-language explanation |
| Dialog | All write actions (close position, approve, reject, run) go through a confirmation that states "paper only" |
| Menu | Row actions |
| Toast | base-ui Toast. Result of an action; auto-closes after 4 s |
| Skeleton | One shimmer style |
| Empty / Error / Stale / Insufficient-sample | Fixed copy patterns (see preview) |
| StatusDot | Coloured dot + text, never colour alone |

## Motion
- 150ms colour and background transitions on hover. No pulsing, glow or floating.
- Popovers fade and scale in (base-ui data attributes).
- `prefers-reduced-motion` disables all of it.
- No Motion library in Stage 1 (see [DESIGN_RESOURCE_STACK.md](DESIGN_RESOURCE_STACK.md)).

## Accessibility baseline
- AA contrast for all text.
- Visible 2px blue focus ring.
- Every icon-only control has an `aria-label`.
- Charts have a caption plus a table or values on the page. Status is never shown by colour alone.
- `<html lang="vi">`.
