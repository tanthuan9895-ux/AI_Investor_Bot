/*
 * Analytics contracts (backend: src/app/api/analytics.py).
 * Conventions: UTC, half-open periods, closed trades only. Counts are numbers (0 = none);
 * money/ratio metrics are `null` when unavailable — never render null as 0.
 */

export type PeriodStatus = "COMPLETE" | "IN_PROGRESS" | "FUTURE";
export type TimeframeFilter = "1h" | "4h" | "1d";

export interface AnalyticsFilters {
  symbol?: string;
  strategyVersion?: number;
  timeframe?: TimeframeFilter;
}

export interface MonthlySummary {
  year: number;
  month: number;
  symbol_filter: string | null;
  strategy_version_filter: number | null;
  timeframe_filter: TimeframeFilter | null;
  timezone: string;
  period_start: string;
  period_end: string;
  period_status: PeriodStatus;
  signals_generated: number;
  signals_approved: number;
  signals_rejected: number;
  signals_watchlist: number;
  signals_expired: number;
  trades_opened: number;
  trades_closed: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number | null;
  net_pnl: number | null;
  gross_pnl: number | null;
  total_fees: number | null;
  spread_cost: number | null;
  slippage_cost: number | null;
  market_impact_estimate: number | null;
  total_costs: number | null;
  cost_per_trade: number | null;
  avg_slippage_bps: number | null;
  cost_breakdown_trades: number;
  profit_factor: number | null;
  net_return_pct: number | null;
  avg_r_multiple: number | null;
  expectancy_per_trade: number | null;
  expectancy_r: number | null;
  max_drawdown_pct: number | null;
  max_drawdown_basis: string;
  avg_hold_duration_hours: number | null;
  avg_risk_per_trade: number | null;
  trades_opened_per_week: number | null;
  open_positions: number;
}

export interface CoinPerformance {
  trades: number;
  closed_trades: number;
  win_rate: number | null;
  gross_pnl: number | null;
  net_pnl: number | null;
  total_costs: number | null;
  avg_slippage_bps: number | null;
  profit_factor: number | null;
  avg_r_multiple: number | null;
  max_drawdown_pct: number | null;
  expectancy: number | null;
  sample_size: number;
  insufficient_sample: boolean;
}

export interface CoinComparison {
  year: number;
  month: number;
  timezone: string;
  period_status: PeriodStatus;
  coins: Record<string, CoinPerformance>;
}

export interface MonthlyBreakdown {
  year: number;
  month: number;
  trades_opened: number;
  trades_closed: number;
  signals_generated: number;
  period_status: PeriodStatus;
  /** Trades opened ÷ signals of the month, %, from the API; null when there was no signal. */
  signal_to_execution_rate?: number | null;
}

export interface SymbolFrequency {
  total_trades: number;
  avg_per_month: number | null;
}

export interface TradingFrequency {
  months_analyzed: number;
  months_excluded_before_first_activity: number;
  first_activity_at: string | null;
  timezone: string;
  total_trades: number;
  avg_trades_per_month: number | null;
  months_with_zero_trades: number;
  signal_to_execution_rate: number | null;
  monthly_breakdown: MonthlyBreakdown[];
  frequency_by_symbol: Record<string, SymbolFrequency>;
  /** Stable code for `note` (e.g. LOW_FREQUENCY_BY_DESIGN); the UI shows Vietnamese text for it. */
  note_code?: string;
  note: string;
}

export interface AvailableMonth {
  year: number;
  month: number;
}

export interface AvailableMonthsResponse {
  months: AvailableMonth[];
  strategy_versions: number[];
  timeframes: TimeframeFilter[];
  timezone: string;
}

// ---------- Dashboard overview (GET /api/analytics/overview) ----------

export interface CostOverview {
  total_fees: number | null;
  spread_cost: number | null;
  slippage_cost: number | null;
  market_impact_estimate: number | null;
  total_costs: number | null;
  avg_cost_per_trade: number | null;
  avg_slippage_bps: number | null;
  costs_pct_of_gross: number | null;
  /** Trades priced by the cost engine (spread/slippage/impact known). */
  cost_breakdown_trades: number;
  /** Older trades that only recorded fees. */
  fees_only_trades: number;
}

export interface PerformanceOverview {
  closed_trades: number;
  wins: number;
  losses: number;
  win_rate_pct: number | null;
  gross_pnl: number | null;
  net_pnl: number | null;
  net_return_pct: number | null;
  starting_equity: number | null;
  profit_factor: number | null;
  profit_factor_undefined_reason: "NO_TRADES" | "NO_LOSING_TRADES" | null;
  expectancy_quote: number | null;
  expectancy_r: number | null;
  max_drawdown_pct: number | null;
  max_drawdown_basis: string;
}

export interface SymbolOverview {
  closed_trades: number;
  gross_pnl: number | null;
  net_pnl: number | null;
  total_costs: number | null;
  avg_slippage_bps: number | null;
  win_rate_pct: number | null;
  profit_factor: number | null;
}

export interface AnalyticsOverview {
  timezone: string;
  period: { start: string | null; end: string | null };
  filters: { symbol: string | null; strategy_version: number | null; timeframe: string | null };
  costs: CostOverview;
  performance: PerformanceOverview;
  by_symbol: Record<string, SymbolOverview>;
  open_positions_excluded: number;
  conventions: string;
}
