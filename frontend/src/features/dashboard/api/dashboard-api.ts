import { apiGet } from "@/lib/api/client";
import type {
  DashboardData,
  DataFreshnessResponse,
  HealthCheckResponse,
  Signal,
  PaperTrade,
  LearningRun,
} from "@/types";

// ---------- Portfolio ----------
export function fetchPortfolio(): Promise<DashboardData> {
  return apiGet<DashboardData>("/api/trading/portfolio");
}

// ---------- Pending Signals ----------
export interface PendingSignalsResponse {
  signals: Signal[];
}

export function fetchPendingSignals(): Promise<PendingSignalsResponse> {
  return apiGet<PendingSignalsResponse>("/api/trading/signals/pending");
}

// ---------- Recent Trades ----------
export interface TradesResponse {
  count: number;
  trades: PaperTrade[];
}

export function fetchRecentTrades(
  status: string,
  limit: number,
): Promise<TradesResponse> {
  return apiGet<TradesResponse>("/api/trading/trades", {
    status,
    limit: String(limit),
  });
}

// ---------- Data Freshness ----------
export function fetchDataFreshness(): Promise<DataFreshnessResponse> {
  return apiGet<DataFreshnessResponse>("/api/data/freshness");
}

// ---------- Health Check ----------
export function fetchHealthCheck(): Promise<HealthCheckResponse> {
  return apiGet<HealthCheckResponse>("/health");
}

// ---------- Learning Runs ----------
export interface LearningRunsResponse {
  runs: LearningRun[];
}

export function fetchRecentLearningRuns(): Promise<LearningRunsResponse> {
  return apiGet<LearningRunsResponse>("/api/learning/runs", { limit: "3" });
}
