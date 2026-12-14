"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchReplayableSignals,
  fetchReplayDetail,
} from "../api/replay-api";

export function useReplayableSignals(symbol?: string, limit?: number) {
  return useQuery({
    queryKey: ["replay", "signals", symbol, limit],
    queryFn: () => fetchReplayableSignals(symbol, limit),
  });
}

export function useReplayDetail(signalUid: string) {
  return useQuery({
    queryKey: ["replay", "detail", signalUid],
    queryFn: () => fetchReplayDetail(signalUid),
    enabled: !!signalUid,
  });
}
