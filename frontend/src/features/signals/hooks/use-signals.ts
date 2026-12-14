"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchPendingSignals,
  fetchSignalHistory,
  fetchSignalDetail,
  approveSignal,
  rejectSignal,
  fetchStrategyConfig,
} from "../api/signals-api";
import type { ApproveSignalBody, RejectSignalBody } from "../api/signals-api";

const SIGNAL_REFETCH_INTERVAL = 15_000;

export function usePendingSignals() {
  return useQuery({
    queryKey: ["signals", "pending"],
    queryFn: fetchPendingSignals,
    refetchInterval: SIGNAL_REFETCH_INTERVAL,
  });
}

export function useSignalHistory(symbol?: string, limit?: number) {
  return useQuery({
    queryKey: ["signals", "history", symbol, limit],
    queryFn: () => fetchSignalHistory({ symbol, limit }),
  });
}

export function useSignalDetail(signalUid: string) {
  return useQuery({
    queryKey: ["signals", "detail", signalUid],
    queryFn: () => fetchSignalDetail(signalUid),
    enabled: !!signalUid,
  });
}

export function useApproveSignal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      signalUid,
      body,
    }: {
      signalUid: string;
      body: ApproveSignalBody;
    }) => approveSignal(signalUid, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["signals"] });
    },
  });
}

export function useRejectSignal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      signalUid,
      body,
    }: {
      signalUid: string;
      body: RejectSignalBody;
    }) => rejectSignal(signalUid, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["signals"] });
    },
  });
}

export function useStrategyConfig() {
  return useQuery({
    queryKey: ["strategy", "config"],
    queryFn: fetchStrategyConfig,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
