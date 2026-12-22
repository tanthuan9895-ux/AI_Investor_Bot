/**
 * Display helpers for the portfolio and trade-history pages. Display only: no financial
 * metric is computed here (filters and labels only).
 */
import { money } from "@/lib/num";
import type { PaperTrade } from "@/types";

/** Below this many closed trades a ratio is not statistically meaningful. */
export const MIN_SAMPLE = 30;

/** Holding time in Vietnamese: "45 phút", "5,5 giờ", "2 ngày 3 giờ". Missing → "—". */
export function holdTime(hours: number | null | undefined): string {
  if (hours == null || !Number.isFinite(hours) || hours < 0) return "—";
  if (hours < 1) return `${Math.round(hours * 60)} phút`;
  if (hours < 24) return `${money(hours, { sign: false, d: hours % 1 ? 1 : 0 })} giờ`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  return rest ? `${days} ngày ${rest} giờ` : `${days} ngày`;
}

export type DirFilter = "all" | "LONG" | "SHORT";
export type ResultFilter = "all" | "win" | "loss";

export interface TradeFilters {
  coin: string; // "all" or a symbol such as "BTCUSDT"
  dir: DirFilter;
  result: ResultFilter;
}

/** Result of a closed trade by its net PnL sign; null when the PnL is missing or exactly 0. */
export function tradeResult(t: Pick<PaperTrade, "net_pnl">): "win" | "loss" | null {
  if (t.net_pnl == null || t.net_pnl === 0) return null;
  return t.net_pnl > 0 ? "win" : "loss";
}

export function filterTrades<T extends Pick<PaperTrade, "symbol" | "direction" | "net_pnl">>(
  list: T[],
  f: TradeFilters,
): T[] {
  return list.filter(
    (t) =>
      (f.coin === "all" || t.symbol === f.coin) &&
      (f.dir === "all" || t.direction?.toUpperCase() === f.dir) &&
      (f.result === "all" || tradeResult(t) === f.result),
  );
}

/** Distinct symbols in the list, sorted, for the coin filter. */
export function coinsOf(list: Pick<PaperTrade, "symbol">[]): string[] {
  return Array.from(new Set(list.map((t) => t.symbol))).sort();
}

/** Close time of a trade for sorting (falls back to entry time). */
export function closedAt(t: Pick<PaperTrade, "exit_time" | "entry_time">): number {
  return new Date(t.exit_time ?? t.entry_time).getTime();
}

/** Round axis ticks around [lo, hi] (not forced through zero: equity sits far from 0). */
export function rangeTicks(lo: number, hi: number, count = 4): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.01 || 1;
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 1e6; v += step) {
    out.push(Math.round(v * 100) / 100);
  }
  return out;
}
