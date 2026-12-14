import { apiGet, apiPost } from "@/lib/api/client";
import type { LearningRun, LearningInsight, StrategyProposal } from "@/types";

// ---------- Response Types ----------

export interface LearningRunsResponse {
  runs: LearningRun[];
}

export interface LearningRunDetailResponse extends LearningRun {
  report_summary: string | null;
  error_message: string | null;
}

export interface TriggerRunResponse {
  run_id: number;
  run_type: string;
  status: string;
  metrics: Record<string, unknown> | null;
  insights: unknown[];
  proposals: unknown[];
  report: string | null;
}

export interface PerformanceOverall {
  total_trades: number;
  win_count: number;
  loss_count: number;
  win_rate: number | null;
  profit_factor: number | null;
  expectancy_r: number | null;
  avg_win: number | null;
  avg_loss: number | null;
  total_net_pnl: number | null;
  total_fees: number | null;
  avg_hold_hours: number | null;
  max_consecutive_losses: number | null;
}

export interface PerformanceResponse {
  population: string;
  overall: PerformanceOverall;
  by_symbol: Record<string, PerformanceOverall>;
  by_regime: Record<string, PerformanceOverall>;
  by_exit_reason: Record<string, PerformanceOverall>;
  r_distribution: Record<string, number>;
}

export interface PerformanceComparisonResponse {
  executed: PerformanceResponse;
  watchlist: PerformanceResponse;
  rejected: PerformanceResponse;
}

export interface InsightsResponse {
  insights: LearningInsight[];
}

export interface TradeOutcome {
  signal_uid: string;
  trade_uid: string | null;
  symbol: string;
  population: string;
  direction: string;
  is_hypothetical: boolean;
  entry_price: number;
  exit_price: number | null;
  exit_reason: string | null;
  net_pnl: number | null;
  r_multiple: number | null;
  market_regime: string | null;
  hold_duration_hours: number | null;
  score_total: number | null;
  created_at: string;
}

export interface OutcomesResponse {
  outcomes: TradeOutcome[];
}

export interface ProposalsResponse {
  proposals: StrategyProposal[];
}

export interface ProposalActionResponse {
  status: string;
  proposal_id: number;
}

export interface ProposalReviewBody {
  reviewed_by: string;
  note?: string;
}

// ---------- Fetch Functions ----------

export function fetchLearningRuns(
  limit?: number,
): Promise<LearningRunsResponse> {
  const params: Record<string, string> = {};
  if (limit !== undefined) params.limit = String(limit);
  return apiGet<LearningRunsResponse>("/api/learning/runs", params);
}

export function fetchLearningRunDetail(
  runId: number,
): Promise<LearningRunDetailResponse> {
  return apiGet<LearningRunDetailResponse>(`/api/learning/runs/${runId}`);
}

export function triggerLearningRun(
  type: "daily" | "weekly" | "monthly",
): Promise<TriggerRunResponse> {
  return apiPost<TriggerRunResponse>(`/api/learning/run/${type}`);
}

export function fetchPerformance(
  population?: string,
  symbol?: string,
): Promise<PerformanceResponse> {
  const params: Record<string, string> = {};
  if (population) params.population = population;
  if (symbol) params.symbol = symbol;
  return apiGet<PerformanceResponse>("/api/learning/performance", params);
}

export function fetchPerformanceComparison(): Promise<PerformanceComparisonResponse> {
  return apiGet<PerformanceComparisonResponse>(
    "/api/learning/performance/compare",
  );
}

export function fetchInsights(params?: {
  run_id?: number;
  category?: string;
  limit?: number;
}): Promise<InsightsResponse> {
  const query: Record<string, string> = {};
  if (params?.run_id !== undefined) query.run_id = String(params.run_id);
  if (params?.category) query.category = params.category;
  if (params?.limit !== undefined) query.limit = String(params.limit);
  return apiGet<InsightsResponse>("/api/learning/insights", query);
}

export function fetchOutcomes(params?: {
  population?: string;
  symbol?: string;
  limit?: number;
}): Promise<OutcomesResponse> {
  const query: Record<string, string> = {};
  if (params?.population) query.population = params.population;
  if (params?.symbol) query.symbol = params.symbol;
  if (params?.limit !== undefined) query.limit = String(params.limit);
  return apiGet<OutcomesResponse>("/api/learning/outcomes", query);
}

export function fetchProposals(
  status?: string,
  limit?: number,
): Promise<ProposalsResponse> {
  const params: Record<string, string> = {};
  if (status) params.status = status;
  if (limit !== undefined) params.limit = String(limit);
  return apiGet<ProposalsResponse>("/api/learning/proposals", params);
}

export function approveProposal(
  id: number,
  body: ProposalReviewBody,
): Promise<ProposalActionResponse> {
  return apiPost<ProposalActionResponse>(
    `/api/learning/proposals/${id}/approve`,
    body,
  );
}

export function rejectProposal(
  id: number,
  body: ProposalReviewBody,
): Promise<ProposalActionResponse> {
  return apiPost<ProposalActionResponse>(
    `/api/learning/proposals/${id}/reject`,
    body,
  );
}
