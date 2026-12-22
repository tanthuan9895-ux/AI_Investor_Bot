export interface BacktestRun {
  id: number;
  strategy_version: number;
  symbol: string;
  status: string;
  data_split: string;
  start_date: string;
  end_date: string;
  total_trades: number;
  win_rate: number | null;
  profit_factor: number | null;
  expectancy_r: number | null;
  net_pnl: number | null;
  max_drawdown_pct: number | null;
  intrabar_assumption: string;
  started_at: string;
  completed_at: string | null;
}

export interface ForwardPaperSnapshot {
  date: string;
  /** Strategy version the snapshot was taken for. */
  strategy_version?: number;
  days_running: number;
  total_trades: number;
  win_rate: number | null;
  profit_factor: number | null;
  expectancy_r: number | null;
  net_pnl: number | null;
  max_drawdown_pct: number | null;
  equity: number | null;
  regimes: string[];
  current_regime: string | null;
  data_gaps: number;
  uptime_pct: number | null;
}

export interface QualityGateDetail {
  id: number;
  strategy_version: number;
  overall_status: "PASS" | "FAIL" | "INCONCLUSIVE";
  system_status: string;
  trading_status: string;
  system_checks: Array<{
    category: string;
    check_name: string;
    status: string;
    details: string | null;
  }>;
  trading_metrics: {
    closed_trades: number;
    profit_factor: number | null;
    max_drawdown_pct: number | null;
    expectancy_r: number | null;
    net_pnl: number | null;
    win_rate: number | null;
    forward_paper_days: number;
    regimes_covered: string | null;
    sample_sufficient: boolean;
  };
  review: {
    decision: string | null;
    reviewed_by: string | null;
    note: string | null;
    reviewed_at: string | null;
  };
  /** Per-criterion view of the report against the gate thresholds (display only). */
  criteria?: GateCriterion[];
  report_text: string | null;
  created_at: string;
}

/**
 * One Quality Gate criterion (GET /api/quality-gate/reports[/{id}]). Sample criteria decide
 * INCONCLUSIVE, performance criteria decide FAIL; `met` is null when the value is unknown.
 */
export interface GateCriterion {
  key: "closed_trades" | "regime_count" | "forward_paper_days" | "profit_factor" | "max_drawdown_pct" | "expectancy_r" | string;
  kind: "sample" | "performance";
  value: number | null;
  operator: ">=" | "<=" | ">" | "<" | string;
  threshold: number;
  met: boolean | null;
}

/** GET /api/trading/strategy-versions: every stored strategy version, newest first. */
export interface StrategyVersion {
  version: number;
  name: string;
  description: string | null;
  strategy_type: string | null;
  /** LIVE: owner versions; CANDIDATE: experiment-only (never trades). */
  role: string | null;
  parent_version: number | null;
  is_active: boolean;
  created_at: string | null;
  ledger_start: string | null;
  backtests: number;
  last_backtest_at: string | null;
  experiments_as_candidate: number;
  experiments_as_baseline: number;
}

export interface StrategyVersionsResponse {
  versions: StrategyVersion[];
}

/** `short_rules` of GET /api/trading/config: the RS-1 short book as the strategy code applies it. */
export interface ShortRules {
  module: string;
  regime_symbol: string;
  regime_sma_length: number;
  sma_length: number;
  slope_lag_days: number;
  touch_window_days: number;
  stop_window_days: number;
  min_stop_pct: number;
  target_r: number;
  max_days: number;
}
