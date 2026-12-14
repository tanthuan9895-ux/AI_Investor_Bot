export interface LearningRun {
  id: number;
  run_type: string;
  status: string;
  total_trades: number;
  win_rate: number | null;
  profit_factor: number | null;
  expectancy_r: number | null;
  net_pnl: number | null;
  insights_generated: number;
  proposals_generated: number;
  started_at: string;
  completed_at: string | null;
}

export interface LearningInsight {
  id: number;
  run_id: number;
  category: string;
  title: string;
  description: string;
  evidence: string;
  symbol: string | null;
  market_regime: string | null;
  sample_size: number;
  confidence: string;
  metric_name: string | null;
  metric_value: number | null;
  created_at: string;
}

export interface StrategyProposal {
  id: number;
  run_id: number;
  title: string;
  description: string;
  rationale: string;
  change_type: string;
  proposed_change: string;
  sample_size: number;
  status: string;
  reviewed_by: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface QualityGateReport {
  id: number;
  strategy_version: number;
  overall_status: "PASS" | "FAIL" | "INCONCLUSIVE";
  system_status: string;
  trading_status: string;
  system_checks: {
    total: number;
    passed: number;
    failed: number;
  };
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
  review?: {
    decision: string | null;
    reviewed_by: string | null;
    note: string | null;
    reviewed_at: string | null;
  };
  report_text: string | null;
  created_at: string;
}
