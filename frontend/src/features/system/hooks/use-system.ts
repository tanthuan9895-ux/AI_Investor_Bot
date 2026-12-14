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

// ---------- Queries ----------

export function useHealthCheck() {
  return useQuery({
    queryKey: ["system", "health"],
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
