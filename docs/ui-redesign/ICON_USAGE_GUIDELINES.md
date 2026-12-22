# Icon usage

- **Library:** lucide-react only. Outline style, `strokeWidth={1.75}`.
- **Sizes:** 18px in navigation, 16px in buttons and section headers, 14px inline (info hints, sort arrows), 20px in empty states.
- **Colour:** icons inherit the text colour (`currentColor`). Only the AI nav icon and the "Tiến độ học máy" header use violet.
- **When to use an icon:** navigation items, buttons whose action an icon makes clearer (Xuất CSV, Thử lại), info hints, sort, status dots in empty and error states. **Not** for decoration: no icon tiles beside every KPI, no gradient icons.
- **Icon-only controls** need an `aria-label`. Decorative icons get `aria-hidden`.
- **No emoji**, and no "✓ ✗" glyphs used as icons: replace them with `Check` / `X` in Stage 4.

## Mapping
| Place | Icon |
|---|---|
| Tổng quan | `LayoutDashboard` |
| Giao dịch | `ArrowLeftRight` |
| Trí tuệ AI | `BrainCircuit` (violet) |
| Hệ thống | `Activity` |
| Info hint | `Info` |
| Sort | `ArrowUpDown` |
| Menu open | `ChevronDown` |
| Error | `CircleAlert` |
| Warning | `TriangleAlert` |
| Empty | `Inbox` |
| Retry | `RefreshCw` |
| Export | `Download` |
| Close | `X` |

Sub-items in the sidebar have no icons. This removes today's duplicated `FlaskConical` and other near-random icons.
