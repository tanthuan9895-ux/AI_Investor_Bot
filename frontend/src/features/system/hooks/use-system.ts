"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchHealthCheck,
  fetchDataFreshness,
  fetchDataStats,
  fetchBackfillStatus,
  triggerBackfill,
  triggerCollect,
  triggerComputeIndicators,
} from "../api/system-api";
import { apiGet } from "@/lib/api/client";
import type { SystemStatus } from "@/features/overview/model";
import type { JobsResponse } from "../model";

// ---------- Queries ----------

/** Paper mode, scheduler, data freshness, last analysis, active strategy (header + dashboard). */
export function useSystemStatus() {
  return useQuery({
    queryKey: ["system", "status"],
    queryFn: () => apiGet<SystemStatus>("/api/system/status"),
    refetchInterval: 60_000,
  });
}

/** Scheduler jobs with their last success/failure (kept across API restarts) and next run. */
export function useSchedulerJobs() {
  return useQuery({
    queryKey: ["system", "jobs"],
    queryFn: () => apiGet<JobsResponse>("/api/system/jobs"),
    refetchInterval: 60_000,
  });
}

export function useHealthCheck() {
  return useQuery({
    // one key for /health app-wide (header + system pages share the cache)
    queryKey: ["health"],
    queryFn: fetchHealthCheck,
    refetchInterval: 30_000,
  });
}

export function useDataFreshness() {
  return useQuery({
    queryKey: ["system", "freshness"],
    queryFn: fetchDataFreshness,
    refetchInterval: 60_000,
  });
}

export function useDataStats() {
  return useQuery({
    queryKey: ["system", "stats"],
    queryFn: fetchDataStats,
  });
}

/** Polls every 3 s while a background backfill runs; refreshes the data cards when it ends. */
export function useBackfillStatus() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["system", "backfill"],
    queryFn: async () => {
      const prev = queryClient.getQueryData<{ status?: string }>(["system", "backfill"]);
      const next = await fetchBackfillStatus();
      if (prev?.status === "running" && next.status !== "running") {
        queryClient.invalidateQueries({ queryKey: ["system", "stats"] });
        queryClient.invalidateQueries({ queryKey: ["system", "freshness"] });
      }
      return next;
    },
    refetchInterval: (q) => (q.state.data?.status === "running" ? 3_000 : false),
  });
}

// ---------- Mutations ----------

export function useTriggerBackfill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: triggerBackfill,
    // runs in the background: the status query takes over (a 409 means one is already running)
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["system", "backfill"] }),
  });
}

export function useTriggerCollect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: triggerCollect,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system", "stats"] });
      queryClient.invalidateQueries({ queryKey: ["system", "freshness"] });
    },
  });
}

export function useTriggerComputeIndicators() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: triggerComputeIndicators,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system", "stats"] });
    },
  });
}
