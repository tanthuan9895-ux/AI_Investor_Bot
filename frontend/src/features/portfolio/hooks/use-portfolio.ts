"use client";

import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchPortfolio,
  fetchPortfolioHistory,
  fetchOpenPositions,
  fetchOpenPositionMarks,
  fetchClosedTrades,
  closeTradeManually,
  fetchTradingConfig,
} from "../api/portfolio-api";

export function usePortfolio() {
  return useQuery({
    queryKey: ["portfolio"],
    queryFn: fetchPortfolio,
    refetchInterval: 30_000,
  });
}

export function usePortfolioHistory(limit?: number) {
  return useQuery({
    queryKey: ["portfolio", "history", limit],
    queryFn: () => fetchPortfolioHistory(limit),
  });
}

export function useOpenPositions() {
  return useQuery({
    queryKey: ["trades", "open"],
    queryFn: fetchOpenPositions,
    refetchInterval: 15_000,
  });
}

/** Per-position mark price and unrealized PnL (joined to open trades by trade_uid). */
export function useOpenPositionMarks() {
  return useQuery({
    queryKey: ["trades", "open", "marks"],
    queryFn: fetchOpenPositionMarks,
    refetchInterval: 15_000,
  });
}

/** Closed trades, newest first, loaded `pageSize` at a time (fetchNextPage loads older ones). */
export function useClosedTrades(pageSize = 200) {
  return useInfiniteQuery({
    queryKey: ["trades", "closed", pageSize],
    queryFn: ({ pageParam }) => fetchClosedTrades(pageSize, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = (last.offset ?? 0) + last.trades.length;
      return last.total != null && next < last.total && last.trades.length > 0 ? next : undefined;
    },
  });
}

export function useTradingConfig() {
  return useQuery({
    queryKey: ["trading", "config"],
    queryFn: fetchTradingConfig,
    staleTime: 5 * 60_000,
  });
}

export function useCloseTrade() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      tradeUid,
      reason,
    }: {
      tradeUid: string;
      reason?: string;
    }) => closeTradeManually(tradeUid, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trades"] });
      queryClient.invalidateQueries({ queryKey: ["portfolio"] });
    },
  });
}
