export interface DashboardData {
  equity: number;
  cash: number;
  unrealized_pnl: number;
  realized_pnl: number;
  open_positions: number;
  total_trades: number;
  win_count: number;
  loss_count: number;
  win_rate: number;
  max_drawdown_pct: number;
  peak_equity: number;
  aggregate_risk_usdt: number;
  snapshot_at: string;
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
