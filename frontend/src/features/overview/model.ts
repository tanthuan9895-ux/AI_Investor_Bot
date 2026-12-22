/** Executive Overview: API shapes and small display rules. All numbers come from the API;
 *  nothing here invents or completes a metric. */

export type RangeKey = "7d" | "30d" | "90d" | "1y" | "all";

export const RANGES: { value: RangeKey; label: string }[] = [
  { value: "7d", label: "7 ngày" },
  { value: "30d", label: "30 ngày" },
  { value: "90d", label: "90 ngày" },
  { value: "1y", label: "1 năm" },
  { value: "all", label: "Toàn bộ" },
];

/** Below this many closed trades a win rate / profit factor is shown with a warning. */
export const MIN_SAMPLE = 30;

export interface SeriesBucket {
  bucket: string;
  end: string;
  complete: boolean;
  net: number | null;
  trades: number;
  wins: number;
  losses: number;
  cumulative: number;
}

export interface PeriodTotals {
  net: number | null;
  trades: number;
  wins: number;
  losses: number;
}

export interface PnlSeries {
  range: RangeKey;
  bucket: "day" | "week" | "month";
  timezone: string;
  start: string;
  end: string;
  ledger_start: string | null;
  totals: PeriodTotals;
  series: SeriesBucket[];
  previous: (PeriodTotals & { start: string; end: string }) | null;
  previous_unavailable_reason: string | null;
}

export interface OverviewPerformance {
  closed_trades: number;
  wins: number;
  losses: number;
  win_rate_pct: number | null;
  net_pnl: number | null;
  gross_pnl: number | null;
  net_return_pct: number | null;
  starting_equity: number | null;
  profit_factor: number | null;
  profit_factor_undefined_reason: string | null;
  max_drawdown_pct: number | null;
}

export interface OverviewCosts {
  total_fees: number | null;
  spread_cost: number | null;
  slippage_cost: number | null;
  market_impact_estimate: number | null;
  total_costs: number | null;
  avg_cost_per_trade: number | null;
}

export interface Overview {
  performance: OverviewPerformance;
  costs: OverviewCosts;
  open_positions_excluded: number;
  ledger_start: string | null;
}

export interface SystemStatus {
  mode: string;
  checked_at: string;
  scheduler_running: boolean;
  data: { series: number; stale: string[]; all_fresh: boolean };
  last_success: Record<string, string>;
  last_analysis: string | null;
  strategy: { version: number; name: string; strategy_type: string | null; ledger_start: string | null } | null;
}

/* ── formatting ─────────────────────────────────────────── */

export function usdt(x: number | null | undefined, signed = false): string {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  const s = Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!signed) return `${x < 0 ? "-" : ""}${s}`;
  return `${x > 0 ? "+" : x < 0 ? "-" : ""}${s}`;
}

export function pct(x: number | null | undefined, digits = 1, signed = false): string {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  const v = x.toFixed(digits);
  return `${signed && x > 0 ? "+" : ""}${v}%`;
}

export function shortDay(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function bucketText(iso: string, bucket: PnlSeries["bucket"]): string {
  const d = new Date(iso);
  if (bucket === "month") return `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
  if (bucket === "week") return `Tuần từ ${shortDay(iso)}`;
  return `${shortDay(iso)}/${d.getUTCFullYear()}`;
}

export function hhmm(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

/** Sample-size note for ratio metrics; null when the sample is large enough. */
export function sampleNote(closed: number): string | null {
  if (closed === 0) return "Chưa có lệnh nào đóng";
  if (closed < MIN_SAMPLE) return `Chưa đủ mẫu (${closed}/${MIN_SAMPLE} lệnh)`;
  return null;
}

/** Profit factor text: unavailable (with reason) is never shown as 0. */
export function profitFactorText(p: OverviewPerformance): { value: string; note: string | null } {
  if (p.profit_factor !== null) return { value: p.profit_factor.toFixed(2), note: null };
  if (p.profit_factor_undefined_reason === "NO_LOSING_TRADES")
    return { value: "—", note: "Chưa có lệnh thua, chưa tính được" };
  return { value: "—", note: "Chưa có lệnh đóng" };
}

export function signClass(x: number | null | undefined): string {
  if (x === null || x === undefined || x === 0) return "text-[var(--text-primary)]";
  return x > 0 ? "text-[var(--profit)]" : "text-[var(--loss)]";
}
