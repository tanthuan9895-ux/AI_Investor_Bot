// ---------------------------------------------------------------------------
// Replay API Types — Decision Replay feature
// ---------------------------------------------------------------------------

/** Item returned by GET /api/learning/replay */
export interface ReplaySignalListItem {
  signal_uid: string;
  symbol: string;
  direction: "LONG" | "SHORT";
  status: string;
  approval_status: string;
  score: number;
  created_at: string;
  has_trade: boolean;
  has_outcome: boolean;
}

export interface ReplaySignalListResponse {
  signals: ReplaySignalListItem[];
}

// ---- Detail sub-types ----

export interface ReplayScoreBreakdown {
  total: number;
  trend: number;
  pullback: number;
  momentum: number;
  volume: number;
  rr: number;
}

export interface ReplayTradePlan {
  entry_price: number;
  stop_loss: number | null;
  take_profit: number | null;
  position_size_usdt: number;
  position_size_qty: number;
  planned_rr: number;
  risk_usdt: number;
}

export interface ReplaySignalInfo {
  signal_uid: string;
  symbol: string;
  direction: "LONG" | "SHORT";
  status: string;
  created_at: string;
  strategy_version: number;
  score: ReplayScoreBreakdown;
  trade_plan: ReplayTradePlan;
  setup_description: string | null;
  trend_1d: string | null;
  trend_4h: string | null;
}

export interface ReplayDecision {
  approval_status: string;
  approved_by: string | null;
  approval_note: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
}

export interface ReplayTimeframeIndicators {
  close: number;
  ema_20: number;
  ema_50: number;
  ema_200?: number;
  rsi: number;
  atr: number;
  macd_hist?: number;
  volume_ratio?: number;
}

export interface ReplayFeatureSnapshot {
  snapshot_time: string;
  market_regime: string;
  d1: ReplayTimeframeIndicators;
  h4: ReplayTimeframeIndicators;
  h1: ReplayTimeframeIndicators;
}

export interface ReplayCandle {
  open_time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ReplayExecution {
  trade_uid: string;
  status: string;
  actual_entry: number;
  entry_slippage: number;
  entry_fee: number;
  entry_time: string;
  exit_price: number | null;
  exit_time: string | null;
  exit_reason: string | null;
  net_pnl: number | null;
  net_pnl_pct: number | null;
  realized_rr: number | null;
  total_fees: number | null;
  hold_duration_hours: number | null;
}

export interface ReplayOutcome {
  population: string;
  is_hypothetical: boolean;
  exit_price: number | null;
  exit_reason: string | null;
  net_pnl: number | null;
  r_multiple: number | null;
  market_regime: string | null;
  hold_duration_hours: number | null;
}

export interface ReplaySubsequentPrice {
  _note: string;
  candles: ReplayCandle[];
}

export interface ReplayStrategyConfig {
  version: number;
  name: string;
  risk_per_trade_pct: number;
  min_reward_risk_ratio: number;
  reject_below: number;
  watchlist_below: number;
  strong_above: number;
}

/** Full response from GET /api/learning/replay/{signal_uid} */
export interface ReplayDetail {
  signal: ReplaySignalInfo;
  decision: ReplayDecision;
  feature_snapshot: ReplayFeatureSnapshot | null;
  candles_at_signal_time: ReplayCandle[];
  execution: ReplayExecution | null;
  outcome: ReplayOutcome | null;
  subsequent_price_evolution: ReplaySubsequentPrice;
  strategy_config: ReplayStrategyConfig | null;
}
