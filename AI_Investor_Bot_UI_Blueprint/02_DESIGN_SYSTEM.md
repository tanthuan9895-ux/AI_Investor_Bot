# 02 — Design System

## 1. Visual direction

Modern AI fintech dashboard: calm, data-dense, polished, and readable. Use dark mode as the default. Avoid excessive gradients, glow effects, decorative animation, or visual noise.

## 2. Color tokens

Use CSS variables/design tokens rather than scattering literal colors through components.

| Token | Suggested value | Usage |
|---|---|---|
| `--background` | `#0B1020` | App canvas |
| `--sidebar` | `#111827` | Sidebar |
| `--surface` | `#151D2F` | Cards and panels |
| `--surface-elevated` | `#1B2740` | Dialogs, menus |
| `--border` | `#263247` | Dividers and outlines |
| `--primary` | `#3B82F6` | Main action and focus |
| `--ai-accent` | `#8B5CF6` | AI/learning identity |
| `--success` | `#10B981` | Positive result / pass |
| `--danger` | `#EF4444` | Negative result / fail |
| `--warning` | `#F59E0B` | Warning / pending |
| `--text-primary` | `#F8FAFC` | Main text |
| `--text-secondary` | `#94A3B8` | Secondary text |

Ensure contrast is sufficient for small text, chart labels, and disabled states. Do not rely on color alone to convey status; pair color with text or icon.

## 3. Typography

- Primary font: Inter, with a system sans-serif fallback.
- Page title: 24–30px desktop; 22–26px compact.
- Section title: 16–20px.
- Body: 14–16px.
- Metadata: 12–13px.
- Numeric financial values should use tabular numerals.
- Use consistent formatting for currency, percentages, prices, and timestamps.

## 4. Spacing and shape

- Base spacing scale: 4px.
- Common page padding: 24px desktop, 16px tablet, 12–16px mobile.
- Card padding: 16–20px.
- Card radius: 10–14px.
- Input/button radius: 8–10px.
- Prefer subtle borders over heavy shadows.
- Use consistent vertical rhythm and align card headings.

## 5. Icons

Use Lucide React. Icons should support labels, not replace critical labels. Use consistent 16–20px sizing for navigation and controls.

## 6. Data visualization

- Candlestick chart: TradingView Lightweight Charts.
- Equity curve and analytical charts: Recharts or an equivalent accessible chart library.
- Profit/loss colors: green/red, with explicit signed values.
- Show chart legend, axes, timeframe, and data freshness.
- Avoid 3D charts and decorative chart effects.
- Empty charts must explain why data is unavailable.

## 7. Status system

| Status | Meaning | Visual treatment |
|---|---|---|
| `HEALTHY` | Service operational | Green |
| `DEGRADED` | Service partly impaired | Amber |
| `ERROR` | Service failed | Red |
| `STALE` | Data older than freshness threshold | Amber |
| `WATCHLIST` | Signal tracked | Neutral/blue |
| `PROPOSAL` | Awaiting decision | Blue |
| `APPROVED` | Approved for paper execution | Green |
| `REJECTED` | Rejected by user/rule | Neutral |
| `PASS` | Quality criteria met | Green |
| `FAIL` | Quality criteria failed | Red |
| `INCONCLUSIVE` | Evidence insufficient | Amber |

## 8. Interaction style

- Buttons have default, hover, focus, active, disabled, and loading states.
- Destructive or consequential actions require confirmation.
- Do not use animation that delays access to financial information.
- Use skeletons for loading, not fake values.
- Toasts confirm completed actions; errors must explain what failed and what the user can do next.
