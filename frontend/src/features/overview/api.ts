/** Dashboard data: thin react-query hooks over existing read-only endpoints. No metric is computed here. */

import { useQueries, useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import type { Overview, PnlSeries, RangeKey } from "./model";

const LIVE = { refetchInterval: 60_000 } as const;

export const COIN_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"] as const;

export interface Portfolio {
  equity: number | null;
  cash: number | null;
  unrealized_pnl: number | null;
  open_positions: number;
  source: string | null;
}

export interface TradingConfig {
  version: number;
  name: string;
  paper_equity: number;
  max_concurrent_positions: number;
}

export interface CoinStats {
  closed_trades: number;
  net_pnl: number | null;
  win_rate_pct: number | null;
}

export type OverviewWithCoins = Overview & {
  by_symbol: Record<string, CoinStats>;
  costs: Overview["costs"] & { costs_pct_of_gross: number | null };
};

export interface Criterion {
  criterion?: string;
  pass?: boolean;
  value?: number;
  required?: string;
  hypothesis?: string;
}

export interface Experiment {
  id: number;
  description: string;
  status: string;
  verdict: string | null;
  baseline_version: number | null;
  candidate_version: number | null;
  reasons: Criterion[] | null;
}

export interface ExperimentsResponse {
  experiments_tried: number;
  experiments: Experiment[];
}

export interface SystemEvent {
  id: number;
  type: string;
  source: string;
  message: string;
  created_at: string;
}

export interface Candle {
  open_time: string;
  open: number;
  close: number;
}

export function usePortfolio() {
  return useQuery({ queryKey: ["trading", "portfolio"], queryFn: () => apiGet<Portfolio>("/api/trading/portfolio"), ...LIVE });
}

export function useTradingConfig() {
  return useQuery({ queryKey: ["trading", "config"], queryFn: () => apiGet<TradingConfig>("/api/trading/config") });
}

export function useSeries(range: RangeKey) {
  return useQuery({
    queryKey: ["overview", "series", range],
    queryFn: () => apiGet<PnlSeries>("/api/analytics/pnl-series", { range, scope: "current" }),
    ...LIVE,
  });
}

/** Closed-trade metrics and per-coin results for the active strategy; `start` = first UTC day, omitted = all. */
export function useOverview(key: string, start: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["overview", "kpis", key, start],
    enabled,
    queryFn: () =>
      apiGet<OverviewWithCoins>("/api/analytics/overview", { scope: "current", ...(start ? { start } : {}) }),
    ...LIVE,
  });
}

export function useExperiments() {
  return useQuery({
    queryKey: ["learning", "experiments", "summary"],
    queryFn: () => apiGet<ExperimentsResponse>("/api/learning/experiments", { limit: "20" }),
    refetchInterval: 300_000,
  });
}

export function useActivity(limit = 6) {
  return useQuery({
    queryKey: ["system", "events", "activity", limit],
    queryFn: () => apiGet<{ events: SystemEvent[] }>("/api/system/events", { limit: String(limit) }),
    ...LIVE,
  });
}

/** Last 25 hourly candles per coin (newest first): current price and the price 24 hours earlier. */
export function useMarket() {
  return useQueries({
    queries: COIN_SYMBOLS.map((s) => ({
      queryKey: ["market", "candles", s, "1h", 25],
      queryFn: () => apiGet<{ candles: Candle[] }>(`/api/data/candles/${s}/1h`, { limit: "25" }),
      ...LIVE,
    })),
  });
}
