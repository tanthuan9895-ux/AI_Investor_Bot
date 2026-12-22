# Chart and visualization guidelines

Libraries: **Recharts** for analytics (P&L, equity, drawdown, distributions, comparisons) and
**TradingView Lightweight Charts** for market price (candles, volume, indicators). Never two
libraries for the same purpose. Colours come from `frontend/src/lib/chart-theme.ts` (`CHART`,
`CANDLE`), which mirrors the CSS tokens. Canvas charts cannot read CSS variables, so no chart
file hardcodes a colour: the market and replay charts were moved onto it (21 old values removed).

Every chart answers one question, written as its title.

## Form per question
| Question | Form | Library |
|---|---|---|
| How has total P&L moved? | Line, cumulative net (blue #668CFF, 2px) | Recharts |
| Did each day/week/month gain or lose? | Bars around a zero line (gain #0FA57A, loss #F0605D); incomplete period at 45% opacity and labelled | Recharts |
| Which coin makes or loses money? | Table row + diverging bar from a centre line (no per-coin colours) | HTML/CSS |
| How deep did equity fall? | Area below 0 (loss colour, 14% fill) | Recharts |
| How many wins vs losses? | Donut with the win rate in the centre, plus a legend with counts and a sample-size note | Recharts |
| Candidate vs baseline (AI) | Paired bars or a dot plot per metric, baseline grey and candidate blue | Recharts |
| Price, volume, indicators | Candles + volume | lightweight-charts |

Cumulative and per-period P&L are **two separate charts** sharing the x axis, never on one chart with two y-axes. No chart uses a dual axis. Today's forward-paper chart has one and will be split.

## Marks and chrome
- Lines 2px, no dots. Active dot 4px with a 2px surface ring.
- Bars: max width 18px, 3px radius, 2px gap.
- Grid: horizontal only, `rgba(161,167,179,.08)`. A zero reference line at .3 alpha.
- Axis text 12px `#7E8696`, no axis lines or tick lines.
- Recharts `isAnimationActive={false}`: numbers should not dance on every refetch.

## Colour rules (validated)
- Gain/loss fills #0FA57A / #F0605D. Deutan ΔE 8.0, so they **always** carry a second cue: the sign and the side of the zero line.
- Violet is never a series. Blue and violet cannot be told apart by protan readers (ΔE 1.3).
- Colour follows the entity, never its rank. A filter does not repaint the remaining series.
- Market charts read their colours from the same tokens (no hardcoded hex).

## Interaction
- Every chart has a hover tooltip: UTC date, value with sign and unit, and "chưa hết kỳ" for the current period.
- Filters (range, coin, bucket) sit in one row above the chart they control.
- Charts sit in a `surface` with a title (the question) and a caption (unit, "chỉ lệnh đã đóng", UTC).

## Honesty
- Empty: "Chưa có lệnh nào đóng trong khoảng này". No zero line pretending to be data.
- Small sample (< 30 closed trades): show a note next to win rate and PF, and on the donut.
- Stale data: amber notice above the chart. The chart keeps showing the last data, labelled with its time.
- Values come from the backend as-is. The frontend never recalculates financial metrics.
