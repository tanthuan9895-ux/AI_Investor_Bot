"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchMonthlySummary,
  fetchCoinComparison,
  fetchTradingFrequency,
  fetchAvailableMonths,
} from "../api/analytics-api";

// ---------- Monthly Summary ----------

export function useMonthlySummary(
  year: number,
  month: number,
  symbol?: string,
  strategyVersion?: number,
) {
  return useQuery({
    queryKey: ["analytics", "monthly", year, month, symbol, strategyVersion],
    queryFn: () => fetchMonthlySummary(year, month, symbol, strategyVersion),
    staleTime: 60_000,
  });
}

// ---------- Coin Comparison ----------

export function useCoinComparison(year: number, month: number) {
  return useQuery({
    queryKey: ["analytics", "coins", year, month],
    queryFn: () => fetchCoinComparison(year, month),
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
