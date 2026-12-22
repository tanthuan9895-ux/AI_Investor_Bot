import { apiGet } from "@/lib/api/client";
import type {
  CandleResponse,
  IndicatorResponse,
  SymbolFreshness,
  DataStats,
} from "@/types";

export function fetchCandles(
  symbol: string,
  timeframe: string,
  limit: number = 200,
): Promise<CandleResponse> {
  return apiGet<CandleResponse>(
    `/api/data/candles/${symbol}/${timeframe}`,
    { limit: String(limit) },
  );
}

export function fetchIndicators(
  symbol: string,
  timeframe: string,
  limit: number = 50,
): Promise<IndicatorResponse> {
  return apiGet<IndicatorResponse>(
    `/api/data/indicators/${symbol}/${timeframe}`,
    { limit: String(limit) },
  );
}

/** SMA of closed candles (GET /api/data/sma), the same average the SMA trend strategy uses. */
export interface SmaResponse {
  symbol: string;
  timeframe: string;
  length: number;
  count: number;
  points: { open_time: string; sma: number }[];
}

export function fetchSma(symbol: string, timeframe: string, length = 50, limit = 200): Promise<SmaResponse> {
  return apiGet<SmaResponse>(`/api/data/sma/${symbol}/${timeframe}`, {
    length: String(length),
    limit: String(limit),
  });
}

export function fetchSymbolFreshness(
  symbol: string,
  timeframe: string,
): Promise<SymbolFreshness> {
  return apiGet<SymbolFreshness>(
    `/api/data/freshness/${symbol}/${timeframe}`,
  );
}

export function fetchDataStats(): Promise<DataStats> {
  return apiGet<DataStats>("/api/data/stats");
}
