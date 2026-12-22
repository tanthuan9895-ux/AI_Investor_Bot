/**
 * Chart colours as literal values (canvas charts cannot read CSS variables).
 * Mirrors the tokens in app/globals.css; see docs/ui-redesign/CHART_VISUALIZATION_GUIDELINES.md.
 */
export const CHART = {
  surface: "#151a23",
  bg: "#0b0d12",
  text: "#7e8696",
  grid: "rgba(161, 167, 179, 0.08)",
  border: "rgba(161, 167, 179, 0.12)",
  crosshair: "rgba(161, 167, 179, 0.35)",
  crosshairLabel: "#202938",
  line: "#668cff", // cumulative / price line, entry level
  sma: "#e8b04a", // moving-average overlay on candles
  gain: "#0fa57a", // validated fill pair (deutan dE 8.0)
  loss: "#f0605d",
  gainVolume: "rgba(15, 165, 122, 0.28)",
  lossVolume: "rgba(240, 96, 93, 0.28)",
  zero: "rgba(161, 167, 179, 0.3)",
  cursor: "rgba(161, 167, 179, 0.06)", // bar hover band
} as const;

/** Candlestick colours, shared by the market and replay charts. */
export const CANDLE = {
  upColor: CHART.gain,
  downColor: CHART.loss,
  borderUpColor: CHART.gain,
  borderDownColor: CHART.loss,
  wickUpColor: CHART.gain,
  wickDownColor: CHART.loss,
} as const;
