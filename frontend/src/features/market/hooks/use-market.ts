"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchCandles,
  fetchIndicators,
  fetchSymbolFreshness,
  fetchDataStats,
  fetchSma,
} from "../api/market-api";

export function useSma(symbol: string, timeframe: string, length = 50, limit = 200) {
  return useQuery({
    queryKey: ["sma", symbol, timeframe, length, limit],
    queryFn: () => fetchSma(symbol, timeframe, length, limit),
    enabled: !!symbol && !!timeframe,
  });
}

export function useCandles(
  symbol: string,
  timeframe: string,
  limit: number = 200,
) {
  return useQuery({
    queryKey: ["candles", symbol, timeframe],
    queryFn: () => fetchCandles(symbol, timeframe, limit),
    enabled: !!symbol && !!timeframe,
  });
}

export function useIndicators(
  symbol: string,
  timeframe: string,
  limit: number = 50,
) {
  return useQuery({
    queryKey: ["indicators", symbol, timeframe],
    queryFn: () => fetchIndicators(symbol, timeframe, limit),
    enabled: !!symbol && !!timeframe,
  });
}

export function useSymbolFreshness(symbol: string, timeframe: string) {
  return useQuery({
    queryKey: ["freshness", symbol, timeframe],
    queryFn: () => fetchSymbolFreshness(symbol, timeframe),
    refetchInterval: 60_000,
    enabled: !!symbol && !!timeframe,
  });
}

export function useDataStats() {
  return useQuery({
    queryKey: ["data", "stats"],
    queryFn: fetchDataStats,
  });
}
