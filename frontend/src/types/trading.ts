export interface Signal {
  signal_uid: string;
  symbol: string;
  direction: "LONG" | "SHORT";
  status: string;
  approval_status: string;
  score_total: number;
  /** the history list returns the total score as `score` (detail returns score_total) */
  score?: number | null;
  score_trend: number;
  score_pullback: number;
  score_momentum: number;
  score_volume: number;
  score_rr: number;
  entry_price: number;
  stop_loss: number | null;
  take_profit: number | null;
  position_size_usdt: number;
  position_size_qty: number;
  planned_rr: number;
  risk_usdt: number;
  trend_1d: string | null;
  setup_description: string | null;
  created_at: string;
  expires_at: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  /** Stable reason code from the API (null when there is no reason). */
  rejection_code?: string | null;
}

export interface PaperTrade {
  trade_uid: string;
  signal_uid: string;
  symbol: string;
  direction: string;
  status: string;
  actual_entry: number;
  stop_loss: number | null;
  take_profit: number | null;
  quantity: number;
  notional_usdt: number;
  entry_fee: number;
  exit_price: number | null;
  exit_reason: string | null;
  net_pnl: number | null;
  net_pnl_pct: number | null;
  realized_rr: number | null;
  hold_duration_hours: number | null;
  entry_time: string;
  exit_time: string | null;
}

export interface StrategyConfig {
  version: number;
  name: string;
  paper_equity: number;
  risk_per_trade_pct: number;
  max_position_pct?: number | null;
  strategy_type?: "PULLBACK" | "SMA_TREND";
  sma_length?: number | null;
  vol_target_pct?: number | null;
  allow_short?: boolean;
  short_module?: string | null;
  regime_sma_length?: number | null;
  max_concurrent_positions: number;
  min_reward_risk_ratio: number;
  maker_fee_pct: number;
  taker_fee_pct: number;
  slippage_pct: number;
  score_thresholds: {
    reject_below: number;
    watchlist_below: number;
    strong_above: number;
  };
  score_weights: {
    trend: number;
    pullback: number;
    momentum: number;
    volume: number;
    rr: number;
  };
  is_active: boolean;
  created_at: string;
}

export interface PortfolioSnapshot {
  equity: number;
  realized_pnl: number;
  open_positions: number;
  max_drawdown_pct: number;
  snapshot_at: string;
}

export interface PortfolioHistoryResponse {
  snapshots: PortfolioSnapshot[];
}

export interface TradesResponse {
  count: number;
  /** All trades matching the filters (paging: offset / limit). */
  total?: number;
  offset?: number;
  limit?: number;
  trades: PaperTrade[];
}

export interface CloseTradeResponse {
  trade_uid: string;
  symbol: string;
  exit_reason: string;
  exit_price: number;
  net_pnl: number;
}
