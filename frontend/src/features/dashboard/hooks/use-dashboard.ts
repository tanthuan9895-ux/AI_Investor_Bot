"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchPortfolio,
  fetchPendingSignals,
  fetchRecentTrades,
  fetchDataFreshness,
  fetchHealthCheck,
} from "../api/dashboard-api";

const REFETCH_INTERVAL = 30_000; // 30 seconds

export function useDashboardPortfolio() {
  return useQuery({
    queryKey: ["portfolio"],
    queryFn: fetchPortfolio,
    refetchInterval: REFETCH_INTERVAL,
  });
}

export function useDashboardPendingSignals() {
  return useQuery({
    queryKey: ["signals", "pending"],
    queryFn: fetchPendingSignals,
    refetchInterval: REFETCH_INTERVAL,
  });
}

export function useDashboardRecentTrades() {
  return useQuery({
    queryKey: ["trades", "recent"],
    queryFn: () =>
      Promise.all([
        fetchRecentTrades("OPEN", 5),
        fetchRecentTrades("CLOSED", 5),
      ]).then(([open, closed]) => ({ open, closed })),
    refetchInterval: REFETCH_INTERVAL,
  });
}

export function useDashboardFreshness() {
  return useQuery({
    queryKey: ["data", "freshness"],
    queryFn: fetchDataFreshness,
    refetchInterval: REFETCH_INTERVAL,
  });
}

export function useDashboardHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: fetchHealthCheck,
    refetchInterval: REFETCH_INTERVAL,
  });
}
