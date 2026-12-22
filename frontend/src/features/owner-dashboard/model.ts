/**
 * Types and pure display helpers for the P&L report (GET /api/analytics/pnl).
 * No financial metric is computed here: every number on the page comes from the API.
 */

export type Period = "day" | "month" | "year";

export interface CostBreakdown {
  fees: number;
  spread: number;
  slippage: number;
  impact: number;
  total: number;
}

export interface PnlMetrics {
  trades: number;
  wins: number;
  losses: number;
  win_rate_pct: number | null;
  profit: number;
  loss: number;
  net: number;
  gross: number;
  funding: number;
  costs: CostBreakdown;
  /** Total costs ÷ trades, from the API; null when there is no closed trade. */
  avg_cost_per_trade?: number | null;
}

export interface PnlBucket {
  bucket: string;
  all: PnlMetrics;
  by_symbol: Record<string, PnlMetrics>;
  /** Running net P&L of the period up to this bucket (API); null for buckets not started yet. */
  cumulative_net?: number | null;
}

export interface ClosedTradeRow {
  trade_uid: string;
  symbol: string;
  direction: string;
  entry_time: string;
  exit_time: string;
  exit_reason: string;
  notional: number;
  net: number;
  gross: number;
  costs: number;
  funding: number;
}

export interface OpenPositionRow {
  trade_uid: string;
  symbol: string;
  direction: string;
  market: string;
  entry_time: string;
  entry: number;
  notional: number;
  stop_loss: number | null;
  take_profit: number | null;
}

export type Scope = "current" | "all";

export interface StrategyLedger {
  version: number;
  name: string;
  ledger_start: string | null;
  initial_equity: number;
}

export interface PnlSummary {
  period: Period;
  granularity: "hour" | "day" | "month";
  symbol: string | null;
  scope?: Scope;
  strategy?: StrategyLedger | null;
  start: string;
  end: string;
  totals: PnlMetrics;
  by_symbol: Record<string, PnlMetrics>;
  series: PnlBucket[];
  opened_in_period: number;
  open_positions: OpenPositionRow[];
  trades: ClosedTradeRow[];
}

export const COINS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"] as const;

/** YYYY-MM-DD of a UTC date. */
export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Move the selected day by one period (UTC). */
export function shift(day: string, period: Period, step: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  if (period === "day") d.setUTCDate(d.getUTCDate() + step);
  if (period === "month") {
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + step);
  }
  if (period === "year") {
    d.setUTCMonth(0, 1);
    d.setUTCFullYear(d.getUTCFullYear() + step);
  }
  return isoDay(d);
}

export function periodLabel(day: string, period: Period): string {
  const [y, m, d] = day.split("-");
  if (period === "day") return `${d}/${m}/${y}`;
  if (period === "month") return `Tháng ${Number(m)}/${y}`;
  return `Năm ${y}`;
}

export function bucketLabel(iso: string, granularity: PnlSummary["granularity"]): string {
  const d = new Date(iso);
  if (granularity === "hour") return `${String(d.getUTCHours()).padStart(2, "0")}h`;
  if (granularity === "day") return String(d.getUTCDate());
  return `T${d.getUTCMonth() + 1}`;
}

/** Long bucket name for tooltips: "09:00", "9/12", "Tháng 11/2026". */
export function bucketTitle(iso: string, granularity: PnlSummary["granularity"]): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  if (granularity === "hour") return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} · ${p(d.getUTCHours())}:00`;
  if (granularity === "day") return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  return `Tháng ${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
}

/** Round axis ticks that always include zero (axis layout only). */
export function niceTicks(values: number[], count = 4): number[] {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const raw = (hi - lo || 1) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 1e6; v += step) {
    out.push(Math.round(v * 100) / 100);
  }
  return out;
}

/** Backend exit codes may carry a "CLOSED_" prefix ("CLOSED_TP" → "TP"). */
export const exitCode = (r: string) => r.replace(/^CLOSED_/, "");
