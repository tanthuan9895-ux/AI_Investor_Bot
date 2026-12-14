# 10 — Responsive Behavior

## 1. Breakpoint guidance

Use the design system's Tailwind breakpoints consistently. Suggested behavior:
- Mobile: below 768px.
- Tablet: 768px to 1279px.
- Desktop: 1280px and above.

## 2. Desktop

- Expanded sidebar.
- Multi-column KPI grid.
- Wide charts and data tables.
- Signal detail can use a two-column layout.
- Learning and strategy comparison can show side-by-side panels.

## 3. Tablet

- Collapsible sidebar.
- KPI cards in two columns.
- Stack secondary panels below primary charts.
- Allow horizontal table scroll only when card conversion is not practical.
- Keep action buttons reachable.

## 4. Mobile

- Sidebar becomes drawer or bottom navigation.
- KPI cards use one or two columns depending on width.
- Tables convert to stacked cards where possible.
- Signal details prioritize status, risk, entry, stop, target, and decision actions.
- Charts have touch-friendly controls.
- Use full-width dialogs or bottom sheets where appropriate.
- Avoid tiny chart legends and dense multi-column layouts.

## 5. Responsive priorities by screen

| Screen | Mobile priority |
|---|---|
| Overview | Health, equity, pending approvals |
| Market | Symbol, price, regime, chart |
| Signal detail | Risk summary and decision |
| Portfolio | Equity and open positions |
| Learning | Insight summary and evidence |
| Strategy Lab | Gate status and key comparison |
| Replay | Event timeline and key snapshot |
| System | Health and critical warnings |

## 6. Mobile exclusions for MVP

Do not attempt to reproduce every desktop analytical control on mobile. Deep backtest analysis and multi-panel chart work can remain desktop-optimized, while mobile supports monitoring and essential review.
