import { apiGet, apiPost } from "@/lib/api/client";
import type { Signal, StrategyConfig } from "@/types";

// ---------- Pending Signals ----------
export interface PendingSignalsResponse {
  signals: Signal[];
}

export function fetchPendingSignals(): Promise<PendingSignalsResponse> {
  return apiGet<PendingSignalsResponse>("/api/trading/signals/pending");
}

// ---------- Signal History ----------
export interface SignalHistoryResponse {
  signals: Signal[];
}

export interface SignalHistoryParams {
  symbol?: string;
  limit?: number;
}

export function fetchSignalHistory(
  params?: SignalHistoryParams,
): Promise<SignalHistoryResponse> {
  const query: Record<string, string> = {};
  if (params?.symbol) query.symbol = params.symbol;
  if (params?.limit) query.limit = String(params.limit);
  return apiGet<SignalHistoryResponse>("/api/trading/signals/history", query);
}

// ---------- Signal Detail ----------
export function fetchSignalDetail(signalUid: string): Promise<Signal> {
  return apiGet<Signal>(`/api/trading/signals/${signalUid}`);
}

// ---------- Approve Signal ----------
export interface ApproveSignalBody {
  approved_by: string;
  note?: string;
}

/**
 * HTTP 200 does not always mean a trade was opened: a risk-check rejection is
 * returned as 200 with status "REJECTED" and a reason.
 */
export interface ApproveSignalResponse {
  status: "APPROVED_AND_EXECUTED" | "REJECTED" | string;
  signal_uid: string;
  trade_uid?: string;
  reason?: string;
}

export function approveSignal(
  signalUid: string,
  body: ApproveSignalBody,
): Promise<ApproveSignalResponse> {
  return apiPost<ApproveSignalResponse>(
    `/api/trading/signals/${signalUid}/approve`,
    body,
  );
}

// ---------- Reject Signal ----------
export interface RejectSignalBody {
  reason: string;
  rejected_by: string;
}

export interface RejectSignalResponse {
  status: string;
  signal_uid: string;
  reason: string;
}

export function rejectSignal(
  signalUid: string,
  body: RejectSignalBody,
): Promise<RejectSignalResponse> {
  return apiPost<RejectSignalResponse>(
    `/api/trading/signals/${signalUid}/reject`,
    body,
  );
}

// ---------- Strategy Config ----------
export function fetchStrategyConfig(): Promise<StrategyConfig> {
  return apiGet<StrategyConfig>("/api/trading/config");
}
