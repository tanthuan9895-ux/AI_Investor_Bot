"use client";

import { useQuery } from "@tanstack/react-query";
import type { AnalyticsFilters } from "@/types";
import {
  fetchAnalyticsOverview,
  fetchMonthlySummary,
  fetchCoinComparison,
  fetchTradingFrequency,
  fetchAvailableMonths,
} from "../api/analytics-api";

// ---------- Dashboard overview ----------

export function useAnalyticsOverview(filters: AnalyticsFilters = {}) {
  return useQuery({
    queryKey: ["analytics", "overview", filters],
    queryFn: () => fetchAnalyticsOverview(filters),
    refetchInterval: 60_000,
  });
}

// ---------- Monthly Summary ----------

export function useMonthlySummary(
  year: number,
  month: number,
  filters: AnalyticsFilters = {},
) {
  return useQuery({
    queryKey: ["analytics", "monthly", year, month, filters],
    queryFn: () => fetchMonthlySummary(year, month, filters),
    staleTime: 60_000,
  });
}

// ---------- Coin Comparison ----------

export function useCoinComparison(
  year: number,
  month: number,
  filters: Omit<AnalyticsFilters, "symbol"> = {},
) {
  return useQuery({
    queryKey: ["analytics", "coins", year, month, filters],
    queryFn: () => fetchCoinComparison(year, month, filters),
    staleTime: 60_000,
  });
}

// ---------- Trading Frequency ----------

export function useTradingFrequency(monthsBack?: number) {
  return useQuery({
    queryKey: ["analytics", "frequency", monthsBack],
    queryFn: () => fetchTradingFrequency(monthsBack),
    staleTime: 5 * 60_000,
  });
}

// ---------- Available Months ----------

export function useAvailableMonths() {
  return useQuery({
    queryKey: ["analytics", "months-available"],
    queryFn: fetchAvailableMonths,
    staleTime: 5 * 60_000,
  });
}
