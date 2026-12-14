import { apiGet } from "@/lib/api/client";
import type {
  MonthlySummary,
  CoinComparison,
  TradingFrequency,
  AvailableMonthsResponse,
} from "@/types";

// ---------- Monthly Summary ----------

export function fetchMonthlySummary(
  year: number,
  month: number,
  symbol?: string,
  strategyVersion?: number,
): Promise<MonthlySummary> {
  const params: Record<string, string> = {
    year: String(year),
    month: String(month),
  };
  if (symbol) params.symbol = symbol;
  if (strategyVersion !== undefined)
    params.strategy_version = String(strategyVersion);
  return apiGet<MonthlySummary>("/api/analytics/monthly", params);
}

// ---------- Coin Comparison ----------

export function fetchCoinComparison(
  year: number,
  month: number,
): Promise<CoinComparison> {
  return apiGet<CoinComparison>("/api/analytics/coins", {
    year: String(year),
    month: String(month),
  });
}

// ---------- Trading Frequency ----------

export function fetchTradingFrequency(
  monthsBack?: number,
): Promise<TradingFrequency> {
  const params: Record<string, string> = {};
  if (monthsBack !== undefined) params.months_back = String(monthsBack);
  return apiGet<TradingFrequency>("/api/analytics/frequency", params);
}

// ---------- Available Months ----------

export function fetchAvailableMonths(): Promise<AvailableMonthsResponse> {
  return apiGet<AvailableMonthsResponse>("/api/analytics/months-available");
}
