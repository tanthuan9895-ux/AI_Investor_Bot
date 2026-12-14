import { apiGet } from "@/lib/api/client";
import type {
  ReplaySignalListResponse,
  ReplayDetail,
} from "@/types/replay";

// ---------- Replayable Signals List ----------

export function fetchReplayableSignals(
  symbol?: string,
  limit?: number,
): Promise<ReplaySignalListResponse> {
  const query: Record<string, string> = {};
  if (symbol) query.symbol = symbol;
  if (limit) query.limit = String(limit);
  return apiGet<ReplaySignalListResponse>("/api/learning/replay", query);
}

// ---------- Replay Detail ----------

export function fetchReplayDetail(
  signalUid: string,
): Promise<ReplayDetail> {
  return apiGet<ReplayDetail>(`/api/learning/replay/${signalUid}`);
}
