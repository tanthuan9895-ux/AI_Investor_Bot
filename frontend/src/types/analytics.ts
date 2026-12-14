export interface MonthlySummary {
  year: number;
  month: number;
  symbol_filter: string | null;
  strategy_version_filter: number | null;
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
  net_pnl: number;
  gross_pnl: number;
  total_fees: number;
  avg_r_multiple: number | null;
  expectancy_per_trade: number | null;
  max_drawdown_pct: number | null;
  avg_hold_duration_hours: number | null;
  avg_risk_per_trade: number | null;
  open_positions: number;
}

export interface CoinPerformance {
  trades: number;
  win_rate: number | null;
  net_pnl: number;
  profit_factor: number | null;
  avg_r_multiple: number | null;
  max_drawdown_pct: number | null;
  expectancy: number | null;
  sample_size: number;
}

export interface CoinComparison {
  year: number;
  month: number;
  coins: Record<string, CoinPerformance>;
}

export interface MonthlyBreakdown {
  year: number;
  month: number;
  trades_opened: number;
  trades_closed: number;
  signals_generated: number;
}

export interface SymbolFrequency {
  total_trades: number;
  avg_per_month: number;
}

export interface TradingFrequency {
  months_analyzed: number;
  total_trades: number;
  avg_trades_per_month: number;
  months_with_zero_trades: number;
  signal_to_execution_rate: number | null;
  monthly_breakdown: MonthlyBreakdown[];
  frequency_by_symbol: Record<string, SymbolFrequency>;
  note: string;
}

export interface AvailableMonth {
  year: number;
  month: number;
}

export interface AvailableMonthsResponse {
  months: AvailableMonth[];
}
