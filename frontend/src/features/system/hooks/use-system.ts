"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchHealthCheck,
  fetchDataFreshness,
  fetchDataStats,
  triggerBackfill,
  triggerCollect,
  triggerComputeIndicators,
} from "../api/system-api";
import { apiGet } from "@/lib/api/client";
import type { SystemStatus } from "@/features/overview/model";

// ---------- Queries ----------

/** Paper mode, scheduler, data freshness, last analysis, active strategy (header + dashboard). */
export function useSystemStatus() {
  return useQuery({
    queryKey: ["system", "status"],
    queryFn: () => apiGet<SystemStatus>("/api/system/status"),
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

// ---------- Mutations ----------

export function useTriggerBackfill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: triggerBackfill,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system", "stats"] });
      queryClient.invalidateQueries({ queryKey: ["system", "freshness"] });
    },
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
