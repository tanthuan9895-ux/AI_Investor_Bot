/** Types and pure helpers for the owner P&L dashboard (GET /api/analytics/pnl). */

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
}

export interface PnlBucket {
  bucket: string;
  all: PnlMetrics;
  by_symbol: Record<string, PnlMetrics>;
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

/** Fixed colour per coin (follows the coin, never its rank). Validated on the app surface. */
export const COIN_COLOR: Record<string, string> = {
  BTCUSDT: "#338ced",
  ETHUSDT: "#e76624",
  SOLUSDT: "#00a888",
  BNBUSDT: "#d28e05",
};

export const coinLabel = (s: string) => s.replace(/USDT$/, "");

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

/** Running total of net P&L per coin and for all coins, one point per bucket. */
export function cumulative(summary: PnlSummary, coins: readonly string[]) {
  const run: Record<string, number> = { ALL: 0 };
  coins.forEach((c) => (run[c] = 0));
  return summary.series.map((b) => {
    const point: Record<string, number | string> = {
      label: bucketLabel(b.bucket, summary.granularity),
    };
    run.ALL += b.all.net;
    point.ALL = round2(run.ALL);
    coins.forEach((c) => {
      run[c] += b.by_symbol[c]?.net ?? 0;
      point[c] = round2(run[c]);
    });
    return point;
  });
}

export function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

export function money(x: number | null | undefined, signed = false): string {
  if (x === null || x === undefined) return "—";
  const s = Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!signed) return `${x < 0 ? "-" : ""}${s}`;
  return `${x > 0 ? "+" : x < 0 ? "-" : ""}${s}`;
}
