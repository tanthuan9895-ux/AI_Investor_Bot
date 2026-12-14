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
