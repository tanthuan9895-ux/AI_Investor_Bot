# Assets and brand

## Logo
- **Mark:** a 32×32 rounded square (radius 9) in surface colour with a hairline border. Inside it, a rising step line in blue (#668CFF, 2.25px, round caps) ending in a violet dot (#9B87F5). It reads as growth drawn as a chart, and the violet point is the "AI" accent.
- **Main logo:** mark + "AI Investor" (14px/600) + "Giao dịch giả lập" (12px caption).
- **Compact:** mark only, for the collapsed sidebar and mobile header.
- **Favicon:** the mark, exported as SVG plus a 32px PNG in Stage 1 (`app/icon.svg`).
- **Implemented (Stage 1):**
  - `components/brand/logo.tsx`: `LogoMark` for the collapsed sidebar, `Logo` for the full lock-up.
  - `app/icon.svg`: the favicon, the same mark.
- No external image URLs and no raster assets in the app.
- **Not used:** gradients, robot or brain illustrations, glow.

## Brand tokens
- Blue #668CFF (brand, action).
- Violet #9B87F5 (AI, used sparingly).
- Neutrals from the background/surface scale.
- Amber #FBBF24 for PAPER.

## Status indicators (one system everywhere)
| State | Display |
|---|---|
| OK | green dot + "Ổn định" / "Dữ liệu mới" |
| Warning | amber dot + "Dữ liệu trễ" + age |
| Error | red dot + short reason |
| Off / paused | grey dot + "Tạm dừng" |
| PAPER | amber pill "PAPER", always visible in the header |

## AI identity
Violet appears only on AI-related elements:
- the "Trí tuệ AI" nav icon;
- the learning summary header icon;
- "Đang nghiên cứu" badges;
- the "Short giả định" label (hypothetical simulation).

Nothing else uses violet. That keeps "this is AI work" recognisable at a glance.

## Images
- No stock photos, illustrations or background images.
- Only SVG (logo), lucide icons and data visualisations.
- The ambient radial-gradient background is removed.
