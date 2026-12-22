/**
 * GET /api/trading/portfolio. Without any portfolio snapshot the values are null
 * (source UNAVAILABLE), except for a brand-new account that provably still holds its
 * configured starting equity (source INITIAL_PAPER_EQUITY).
 */
export interface DashboardData {
  equity: number | null;
  cash: number | null;
  unrealized_pnl: number | null;
  realized_pnl: number | null;
  open_positions: number | null;
  total_trades: number | null;
  win_count: number | null;
  loss_count: number | null;
  /** Percent (0-100) of closed trades; null when there are none. */
  win_rate: number | null;
  /** Drawdown at the latest snapshot (peak-to-current). */
  max_drawdown_pct: number | null;
  /** Largest drawdown across all snapshots. */
  historical_max_drawdown_pct: number | null;
  peak_equity: number | null;
  aggregate_risk_usdt: number | null;
  /** Sum of the notional of open paper positions (USDT). */
  open_notional_usdt: number | null;
  /** open_notional_usdt as a percent of equity; null when equity is unknown. */
  exposure_pct: number | null;
  snapshot_at: string | null;
  source: "PORTFOLIO_SNAPSHOT" | "INITIAL_PAPER_EQUITY" | "UNAVAILABLE";
}

export interface DataFreshnessResponse {
  all_fresh: boolean;
  signal_generation_allowed: boolean;
  details: DataFreshnessItem[];
}

export interface DataFreshnessItem {
  symbol: string;
  timeframe: string;
  is_fresh: boolean;
  latest_open_time: string | null;
  staleness_seconds: number;
  max_staleness_seconds: number;
  message: string;
  candle_count?: number;
  gap_count?: number;
}

export interface HealthCheckResponse {
  status: string;
  api: string;
  database: string;
  timestamp: string;
}
