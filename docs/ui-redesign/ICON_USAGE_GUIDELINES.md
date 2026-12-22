# Icon usage

- **Library:** lucide-react only. Outline style. No other icon set, no emoji, no glyphs such as ✓ ✗ ★ used as icons.
- **Convention in code:** `frontend/src/config/icons.ts`. Import icons through `ICONS` so that one meaning always maps to one icon.
- **Stroke:** `ICON_STROKE` = 1.75 everywhere.
- **Sizes (`ICON_SIZE`):**
  - `inline` 14: hints, sort, inline status
  - `button` 16: buttons, section headers
  - `nav` 18: sidebar sections
  - `empty` 20: empty states
- **Colour:** icons inherit `currentColor`. Only AI features use violet (`text-ai`).
- **Use an icon only when it helps** recognition or navigation. There are no decorative icon tiles beside KPIs, and no gradient or glowing icons.
- **Accessibility:**
  - Icon-only controls carry an `aria-label`.
  - Decorative icons carry `aria-hidden`.
  - A status icon is always paired with text.

## Categories (`ICONS`)
| Group | Meaning → icon |
|---|---|
| Navigation | Tổng quan `LayoutDashboard` · Giao dịch `ArrowLeftRight` · Trí tuệ AI `BrainCircuit` (violet) · Hệ thống `Activity`. Sub-items have no icons |
| Trading | tín hiệu `Zap` · vị thế `Wallet` · lịch sử `History` · Long `ArrowUpRight` · Short `ArrowDownRight` · không vào lệnh `Minus` · xem lại `Play` |
| AI intelligence | học máy `BrainCircuit` · thí nghiệm `FlaskConical` · nhận định `Lightbulb` · cổng chất lượng `ShieldCheck` · quy luật `Search` |
| System status | ổn định `CircleCheck` · cảnh báo `TriangleAlert` · lỗi `CircleAlert` · lịch chạy `Clock` · dữ liệu `Database` · nhật ký `ScrollText` |
| Financial metrics | only the `Info` hint next to a metric label (explains the metric in plain words) |
| User actions | thử lại `RefreshCw` · xuất `Download` · đóng `X` · xác nhận `Check` · mở menu `ChevronDown` · sắp xếp `ArrowUpDown` · cài đặt `Settings` · chạy `Play` |
| Empty state | `Inbox` |

## Done so far
- Stage 1: sidebar sections use the navigation icons. The duplicated `FlaskConical` and the per-item icons are gone.
- Addendum: "✓ ✗" glyphs on the Experiments page were replaced with `Check` / `X` plus `aria-label`.
- Stages 3–5 move the remaining page-level icons onto `ICONS` as each page is rebuilt.
