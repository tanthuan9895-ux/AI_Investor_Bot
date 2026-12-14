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
  report_text: string | null;
  created_at: string;
}
