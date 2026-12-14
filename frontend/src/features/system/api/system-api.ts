import { apiGet, apiPost } from "@/lib/api/client";
import type {
  HealthCheckResponse,
  DataFreshnessResponse,
  DataStats,
} from "@/types";

// ---------- Health Check ----------
export function fetchHealthCheck(): Promise<HealthCheckResponse> {
  return apiGet<HealthCheckResponse>("/health");
}

// ---------- Data Freshness ----------
export function fetchDataFreshness(): Promise<DataFreshnessResponse> {
  return apiGet<DataFreshnessResponse>("/api/data/freshness");
}

// ---------- Data Stats ----------
export function fetchDataStats(): Promise<DataStats> {
  return apiGet<DataStats>("/api/data/stats");
}

// ---------- Trigger Backfill ----------
export interface BackfillResponse {
  status: string;
  message: string;
}

export function triggerBackfill(): Promise<BackfillResponse> {
  return apiPost<BackfillResponse>("/api/data/backfill");
}

// ---------- Trigger Collect ----------
export interface CollectResponse {
  status: string;
  message: string;
}

export function triggerCollect(): Promise<CollectResponse> {
  return apiPost<CollectResponse>("/api/data/collect");
}

// ---------- Trigger Compute Indicators ----------
export interface ComputeIndicatorsResponse {
  status: string;
  message: string;
}

export function triggerComputeIndicators(): Promise<ComputeIndicatorsResponse> {
  return apiPost<ComputeIndicatorsResponse>("/api/data/compute-indicators");
}
