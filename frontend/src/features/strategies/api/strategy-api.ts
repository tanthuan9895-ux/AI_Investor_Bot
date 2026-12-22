import { apiGet, apiPost } from "@/lib/api/client";
import type { ShortRules, StrategyVersionsResponse } from "@/types/strategy";
import type {
  StrategyConfig,
  BacktestRun,
  ForwardPaperSnapshot,
  QualityGateDetail,
  QualityGateReport,
} from "@/types";

// ---------- Response Types ----------

/** /api/trading/config plus the read-only RS-1 short rules (null when the short book is off). */
export type StrategyConfigWithRules = StrategyConfig & { short_rules?: ShortRules | null };

/** BacktestRun plus the cost fields the API returns (cost engine); all computed by the backend. */
export type BacktestRunWithCosts = BacktestRun & {
  gross_pnl?: number | null;
  total_fees?: number | null;
  total_costs?: number | null;
  net_return_pct?: number | null;
  cost_scenario?: string | null;
};

export interface BacktestsResponse {
  backtests: BacktestRunWithCosts[];
}

/** GET /api/learning/edge-study: one horizon of one event type, in basis points. */
export interface EdgeHorizon {
  n: number;
  weeks: number;
  verdict: string;
  cost_bps: number | null;
  edge_bps: number | null;
  event_bps: number | null;
  ci_low_bps: number | null;
  ci_high_bps: number | null;
  control_bps: number | null;
}

export interface EdgeStudyResponse {
  study: {
    method?: string;
    results?: Record<string, Record<string, EdgeHorizon>>;
    period_start?: string;
    period_end?: string;
    strategy_version?: number;
    round_trip_cost_bps?: number | null;
  } | null;
  created_at?: string | null;
  summary?: string | null;
}

export interface ExperimentReason {
  hypothesis?: string;
  criterion?: string;
  pass?: boolean;
  value?: number | null;
  required?: string;
}

export interface StrategyExperiment {
  id: number;
  description: string | null;
  baseline_version: number | null;
  candidate_version: number | null;
  status: string;
  verdict: string | null;
  reasons: ExperimentReason[] | null;
  holdout_start?: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface StrategyExperimentsResponse {
  policy?: { holdout_start?: string; min_dev_trades?: number; scenario?: string } | null;
  experiments_tried?: number;
  experiments: StrategyExperiment[];
}

export interface BacktestResultResponse {
  backtest_id: number;
  status: string;
  total_trades: number;
  win_rate: number | null;
  profit_factor: number | null;
  expectancy_r: number | null;
  net_pnl: number | null;
  max_drawdown_pct: number | null;
}

export interface WalkForwardResultResponse {
  backtest_id: number;
  status: string;
  windows: number;
  total_test_trades: number;
  total_test_pnl: number | null;
  avg_test_profit_factor: number | null;
}

export interface EvaluateGateResponse {
  gate_id: number;
  strategy_version: number;
  overall_status: string;
  system_status: string;
  trading_status: string;
  system_checks: { total: number; passed: number; failed: number };
  trading_metrics: Record<string, unknown>;
  report: string | null;
}

export interface GateReportsResponse {
  reports: QualityGateReport[];
}

export interface ForwardPaperResponse {
  snapshots: ForwardPaperSnapshot[];
}

export interface ReviewGateBody {
  decision: string;
  reviewed_by: string;
  note?: string;
}

export interface RunBacktestBody {
  symbol: string;
  strategy_version: number;
  start_date: string;
  end_date: string;
  data_split: string;
}

export interface RunWalkForwardBody {
  symbol: string;
  strategy_version: number;
  start_date: string;
  end_date: string;
  train_months: number;
  test_months: number;
}

// ---------- Fetch Functions ----------

export function fetchEdgeStudy(): Promise<EdgeStudyResponse> {
  return apiGet<EdgeStudyResponse>("/api/learning/edge-study");
}

export function fetchStrategyExperiments(limit = 20): Promise<StrategyExperimentsResponse> {
  return apiGet<StrategyExperimentsResponse>("/api/learning/experiments", { limit: String(limit) });
}

export function fetchStrategyConfig(): Promise<StrategyConfigWithRules> {
  return apiGet<StrategyConfigWithRules>("/api/trading/config");
}

export function fetchStrategyVersions(): Promise<StrategyVersionsResponse> {
  return apiGet<StrategyVersionsResponse>("/api/trading/strategy-versions");
}

export function fetchBacktests(
  strategyVersion?: number,
  limit?: number,
): Promise<BacktestsResponse> {
  const params: Record<string, string> = {};
  if (strategyVersion !== undefined)
    params.strategy_version = String(strategyVersion);
  if (limit !== undefined) params.limit = String(limit);
  return apiGet<BacktestsResponse>("/api/quality-gate/backtests", params);
}

export function runBacktest(
  body: RunBacktestBody,
): Promise<BacktestResultResponse> {
  return apiPost<BacktestResultResponse>("/api/quality-gate/backtest", body);
}

export function runWalkForward(
  body: RunWalkForwardBody,
): Promise<WalkForwardResultResponse> {
  return apiPost<WalkForwardResultResponse>(
    "/api/quality-gate/walk-forward",
    body,
  );
}

export function evaluateQualityGate(
  strategyVersion?: number,
): Promise<EvaluateGateResponse> {
  const params: Record<string, string> = {};
  if (strategyVersion !== undefined)
    params.strategy_version = String(strategyVersion);
  return apiPost<EvaluateGateResponse>(
    `/api/quality-gate/evaluate${params.strategy_version ? `?strategy_version=${params.strategy_version}` : ""}`,
  );
}

export function fetchGateReports(
  limit?: number,
): Promise<GateReportsResponse> {
  const params: Record<string, string> = {};
  if (limit !== undefined) params.limit = String(limit);
  return apiGet<GateReportsResponse>("/api/quality-gate/reports", params);
}

export function fetchGateReportDetail(
  gateId: number,
): Promise<QualityGateDetail> {
  return apiGet<QualityGateDetail>(`/api/quality-gate/reports/${gateId}`);
}

export function reviewGateReport(
  gateId: number,
  body: ReviewGateBody,
): Promise<QualityGateDetail> {
  return apiPost<QualityGateDetail>(
    `/api/quality-gate/reports/${gateId}/review`,
    body,
  );
}

export function fetchForwardPaper(
  strategyVersion?: number,
  limit?: number,
): Promise<ForwardPaperResponse> {
  const params: Record<string, string> = {};
  if (strategyVersion !== undefined)
    params.strategy_version = String(strategyVersion);
  if (limit !== undefined) params.limit = String(limit);
  return apiGet<ForwardPaperResponse>(
    "/api/quality-gate/forward-paper",
    params,
  );
}
