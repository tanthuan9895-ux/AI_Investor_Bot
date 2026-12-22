/**
 * Plain-language (Vietnamese) reading of the latest technical indicators.
 * Only compares values the backend returned; no indicator is computed here.
 */

import { money, pct, price } from "@/lib/num";
import type { IndicatorData, SymbolId, TimeframeId } from "@/types";

export type Tone = "gain" | "loss" | "warn" | "neutral";

export interface Reading {
  key: string;
  /** short headline, e.g. "Xu hướng tăng" */
  title: string;
  /** one-sentence explanation */
  text: string;
  tone: Tone;
}

export const SYMBOLS: { id: SymbolId; base: string; name: string }[] = [
  { id: "BTCUSDT", base: "BTC", name: "Bitcoin" },
  { id: "ETHUSDT", base: "ETH", name: "Ethereum" },
  { id: "SOLUSDT", base: "SOL", name: "Solana" },
  { id: "BNBUSDT", base: "BNB", name: "BNB" },
];

export const TIMEFRAMES: { id: TimeframeId; label: string; candle: string }[] = [
  { id: "1h", label: "1 giờ", candle: "nến 1 giờ" },
  { id: "4h", label: "4 giờ", candle: "nến 4 giờ" },
  { id: "1d", label: "1 ngày", candle: "nến ngày" },
];

export function normalizeSymbol(raw: string | null | undefined): SymbolId {
  const up = (raw ?? "").toUpperCase();
  const withQuote = up.endsWith("USDT") ? up : `${up}USDT`;
  return SYMBOLS.find((s) => s.id === withQuote)?.id ?? "BTCUSDT";
}

/** Plain number in Vietnamese format; decimals follow the size of the value. */
export function num(v: number | null | undefined, d?: number): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const digits = d ?? (Math.abs(v) >= 100 ? 2 : Math.abs(v) >= 1 ? 2 : 4);
  return money(v, { sign: false, d: digits });
}

/** Signed small number (MACD): more decimals for small values. */
export function signedNum(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return money(v, { sign: true, d: Math.abs(v) >= 1 ? 2 : 4 });
}

const above = (a: number | null | undefined, b: number | null | undefined) =>
  a == null || b == null ? null : a > b ? true : a < b ? false : null;

export function trendReading(close: number | null, ind: IndicatorData): Reading {
  const up = above(close, ind.ema_50);
  if (up === null) return { key: "trend", title: "Chưa rõ xu hướng", text: "Chưa đủ dữ liệu để so giá với EMA50.", tone: "neutral" };
  return up
    ? { key: "trend", title: "Xu hướng tăng", text: `Giá (${price(close)}) trên EMA50 (${price(ind.ema_50)}) → xu hướng tăng.`, tone: "gain" }
    : { key: "trend", title: "Xu hướng giảm", text: `Giá (${price(close)}) dưới EMA50 (${price(ind.ema_50)}) → xu hướng giảm.`, tone: "loss" };
}

export function longTrendReading(close: number | null, ind: IndicatorData): Reading {
  const up = above(close, ind.ema_200);
  if (up === null) return { key: "long", title: "Xu hướng dài hạn chưa rõ", text: "Chưa có EMA200 (cần đủ 200 nến).", tone: "neutral" };
  return up
    ? { key: "long", title: "Dài hạn tăng", text: "Giá trên EMA200 → xu hướng dài hạn vẫn tăng.", tone: "gain" }
    : { key: "long", title: "Dài hạn giảm", text: "Giá dưới EMA200 → xu hướng dài hạn đang giảm.", tone: "loss" };
}

export function crossReading(ind: IndicatorData): Reading {
  const up = above(ind.ema_20, ind.ema_50);
  if (up === null) return { key: "cross", title: "Đà ngắn hạn chưa rõ", text: "Chưa đủ dữ liệu để so EMA20 với EMA50.", tone: "neutral" };
  return up
    ? { key: "cross", title: "Đà ngắn hạn mạnh", text: "EMA20 trên EMA50 → giá gần đây đi lên nhanh hơn mức trung bình.", tone: "gain" }
    : { key: "cross", title: "Đà ngắn hạn yếu", text: "EMA20 dưới EMA50 → giá gần đây đi xuống so với mức trung bình.", tone: "loss" };
}

export function rsiReading(rsi: number | null): Reading {
  if (rsi == null) return { key: "rsi", title: "RSI chưa có", text: "Chưa đủ dữ liệu để tính RSI.", tone: "neutral" };
  const v = num(rsi, 1);
  if (rsi >= 70) return { key: "rsi", title: "Quá mua", text: `RSI ${v} ≥ 70 → giá đã tăng nóng, dễ điều chỉnh.`, tone: "warn" };
  if (rsi <= 30) return { key: "rsi", title: "Quá bán", text: `RSI ${v} ≤ 30 → giá đã giảm sâu, có thể hồi lại.`, tone: "warn" };
  if (rsi >= 50) return { key: "rsi", title: "Trung tính, nghiêng tăng", text: `RSI ${v} nằm giữa 50 và 70 → lực mua nhỉnh hơn.`, tone: "neutral" };
  return { key: "rsi", title: "Trung tính, nghiêng giảm", text: `RSI ${v} nằm giữa 30 và 50 → lực bán nhỉnh hơn.`, tone: "neutral" };
}

export function macdReading(hist: number | null): Reading {
  if (hist == null) return { key: "macd", title: "MACD chưa có", text: "Chưa đủ dữ liệu để tính MACD.", tone: "neutral" };
  if (hist > 0) return { key: "macd", title: "Động lượng tăng", text: "MACD trên đường tín hiệu → đà tăng đang chiếm ưu thế.", tone: "gain" };
  if (hist < 0) return { key: "macd", title: "Động lượng giảm", text: "MACD dưới đường tín hiệu → đà giảm đang chiếm ưu thế.", tone: "loss" };
  return { key: "macd", title: "Động lượng cân bằng", text: "MACD trùng đường tín hiệu.", tone: "neutral" };
}

export function atrReading(atr: number | null, atrPct: number | null, candle: string): Reading {
  if (atr == null && atrPct == null) return { key: "atr", title: "Biến động chưa có", text: "Chưa đủ dữ liệu để tính ATR.", tone: "neutral" };
  const size = atrPct == null ? price(atr) : pct(atrPct, { d: 2 });
  const high = atrPct != null && atrPct >= 5;
  return {
    key: "atr",
    title: high ? "Biến động mạnh" : "Mức biến động",
    text: `Mỗi ${candle} giá dao động trung bình khoảng ${size}${atrPct != null && atr != null ? ` (${price(atr)} USDT)` : ""}.`,
    tone: high ? "warn" : "neutral",
  };
}

export function volumeReading(ratio: number | null): Reading {
  if (ratio == null) return { key: "vol", title: "Khối lượng chưa có", text: "Chưa đủ dữ liệu khối lượng.", tone: "neutral" };
  const x = `${num(ratio, 2)} lần`;
  if (ratio >= 1.5) return { key: "vol", title: "Khối lượng cao", text: `Khối lượng gấp ${x} trung bình 20 nến → thị trường đang sôi động.`, tone: "gain" };
  if (ratio <= 0.5) return { key: "vol", title: "Khối lượng thấp", text: `Khối lượng chỉ bằng ${x} trung bình 20 nến → ít người giao dịch, tín hiệu kém tin cậy.`, tone: "warn" };
  return { key: "vol", title: "Khối lượng bình thường", text: `Khối lượng bằng ${x} trung bình 20 nến.`, tone: "neutral" };
}

export function readIndicators(ind: IndicatorData, close: number | null, candle: string): Reading[] {
  return [
    trendReading(close, ind),
    longTrendReading(close, ind),
    crossReading(ind),
    rsiReading(ind.rsi_14),
    macdReading(ind.macd_histogram),
    atrReading(ind.atr_14, ind.atr_percent, candle),
    volumeReading(ind.volume_ratio),
  ];
}

/** "3 phút", "2 giờ", "1 ngày" */
export function ageText(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const s = Math.max(0, seconds);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} phút`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ`;
  return `${Math.round(s / 86400)} ngày`;
}
