# Reference image design analysis (Stage 0 v2)

The owner supplied a dark fintech dashboard shot (the "Flownex" concept) as the **primary visual benchmark** on 2026-12-22, after reviewing the Stage 1 shell. This file records what we take from it, what we deliberately do not, and how each element maps onto AI Investor Bot data.

We reproduce the *design language*: composition, proportions, surfaces, typography and chart treatment. We do **not** copy its name, logo, illustration, copy or brand assets. The AI card artwork is an original SVG (`features/prototype/orbit-art.tsx`), and coins are shown as neutral lettermarks, not brand logos.

## 1. What the reference does

| Area | Observation | Rule we adopt |
|---|---|---|
| Backdrop | The page outside the app is a blue-violet gradient, lighter at top and bottom. | The backdrop is two radial gradients over `#121633`, used only outside the frame. |
| Frame | The whole app sits in one near-black frame with ~32 px corners and a deep soft shadow. | Frame `#07080e`, radius 32, faint navy light in two corners. On mobile it is full-bleed with no radius. |
| Navigation | A rail of 48 px rounded-square icon buttons. The active button is **white with a dark icon**; the others are dark tiles. A utility button sits at the bottom. | Rail: 4 sections plus Settings at the bottom. Labels appear in hover/focus tooltips. Sections with child pages get a quiet text sub-navigation column (196 px) beside the rail. Mobile gets a floating bottom tab bar. |
| Header | Logo at left. Search, notifications and the user block are pills on the right. | Logo + "Giao dịch giả lập" at left. One status pill (PAPER, system, data, last analysis). A "user" block that shows the **active strategy** (v12) instead of a person. |
| Title | A very large page title in a light weight (~52 px, 400), tight tracking. A summary pill with two thin white progress bars sits on the right. | `fx-title` 52/400/−0.03em. The meter pill is reused for real ratios: capital in use, open positions / max positions. On the experiments page: candidates that beat the baseline, and inconclusive results. |
| Cards | Navy-black surfaces (~#0e111d) with radius 24, almost no border, faint light from the top-left, 24 px gutters. | `fx-card`: an inset 1 px line at 6 % white and a radial highlight at 10 %. Cards are never nested more than one level deep. |
| Hero number | `$2,467.00` with the decimals muted and a small label above. | The balance shows the integer part bright, `,18` muted, and the unit `USDT` small. Tabular numerals. |
| Accent card | One gradient card (indigo) with a 3D object holds the "AI" message. It is the only colourful surface. | The **AI card** is the single gradient surface on the dashboard. It holds the learning summary. Violet/indigo is reserved for AI, as before. |
| Chart | A single white smooth line, dotted grid both ways, a dark tooltip pill, a dashed vertical cursor and a white ring marker. The range toggle is a pill segmented control. | Recharts `monotone` line (monotone cubic does not overshoot). The dotted grid is `2 6`. Tooltip `fx-tip`. Cursor dashed at 55 % white. Ranges: 7 ngày / 30 ngày / 90 ngày / 1 năm / Toàn bộ, plus a second toggle "Tích lũy / Từng ngày" so cumulative and period PnL are never confused. |
| Table | Muted small column headers and hairline row dividers. Each row has a round icon, a status shown as icon + coloured word, and a pill filter. | `fx-table`, with round row icons (white for trades, dim for other events) and a status icon + word (never colour alone). On mobile the status moves under the row title. |
| Market list | A coin icon, ticker, name, price and red/green change. | Neutral lettermark, ticker, name, price and 24 h change, with a toggle "Giá 24h / Lời/lỗ bot" that answers "which coins perform well or badly". |
| Typography | One geometric-grotesque sans. Weights are mostly 400; medium is used sparingly. | Geist 1.10, which already has full Vietnamese coverage. Titles and numbers use 400; labels use 400. Medium (500) appears only in pills and table emphasis. No uppercase labels. |

## 2. Palette (validated)

Contrast is measured against the surfaces it sits on (WCAG ratio):

| Token | Hex | on frame | on card | on card-2 | Use |
|---|---|---|---|---|---|
| fg | #f3f4f8 | 18.2 | 17.1 | 15.7 | primary text, chart line, active rail |
| fg-2 | #a7acc0 | 8.9 | 8.3 | 7.7 | secondary text |
| fg-3 | #80869c | 5.5 | 5.2 | 4.8 | captions; **not allowed on card-3** (4.36) |
| gain | #34d399 | 10.4 | 9.8 | 9.0 | positive text |
| loss | #f87171 | 7.2 | 6.8 | 6.3 | negative text |
| warn | #fbbf24 | 12.0 | 11.3 | 10.4 | sample-size and data warnings |
| ai | #9aa2ff | 8.6 | 8.1 | 7.4 | AI accents only, never a data series |

The chart fills keep the validated pair #0fa57a / #f0605d (deutan ΔE 8.0). The candidate-vs-baseline chart uses **white solid vs grey dashed**, so it does not depend on hue.

## 3. Mapping to real data

| Prototype element | Real source | Status |
|---|---|---|
| Balance, initial capital, net PnL, % | `/api/trading/portfolio`, `/api/analytics/overview?scope=current` | available |
| Capital in use, open positions / max | `aggregate_risk_usdt` + positions, `max_concurrent_positions` (`/api/trading/config`) | available |
| Cumulative / daily PnL chart | `/api/analytics/pnl-series` | available |
| Closed trades, win rate, PF, max DD, costs | `/api/analytics/overview` | available |
| AI card (x/y beat baseline, latest verdict) | `/api/learning/experiments` | available |
| Recent activity | `/api/system/events` (activity_only) | available |
| Market price + 24 h change | `/api/data/candles/{symbol}/1h` (last close vs 24 h earlier) | available; needs a decision in Stage 2 on whether the backend or the frontend computes the change |
| Bot PnL per coin for the selected range | — | **gap**: `GET /api/analytics/coins-range` needs owner approval (already listed) |
| Experiments: criteria, verdict, reasons, policy | `/api/learning/experiments` (`reasons[]`, `policy`) | available |
| Experiments: cumulative R curve candidate vs baseline | `dev_results.*.entries` | raw per-trade entries exist; the cumulative series must come **from the backend** (frontend does not recompute financial metrics). This is a small gap to approve in Stage 4. |

## 4. What we deliberately do not take

- The brand name, logo, 3D artwork, and the search/notifications/user-profile features. The app has no search, no accounts and no notifications today; inventing them would be fake UI.
- Brand-coloured coin logos (rule: coins are never colour-coded).
- Decorative gradients on every card. Only the AI card gets one.
