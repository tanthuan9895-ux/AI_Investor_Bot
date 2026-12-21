import { apiGet } from "@/lib/api/client";
import type {
  MonthlySummary,
  CoinComparison,
  TradingFrequency,
  AvailableMonthsResponse,
  AnalyticsFilters,
  AnalyticsOverview,
} from "@/types";

function filterParams(filters: AnalyticsFilters = {}): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.symbol) params.symbol = filters.symbol;
  if (filters.strategyVersion !== undefined)
    params.strategy_version = String(filters.strategyVersion);
  if (filters.timeframe) params.timeframe = filters.timeframe;
  return params;
}

// ---------- Dashboard overview (closed trades, all time unless a period is given) ----------

export function fetchAnalyticsOverview(
  filters: AnalyticsFilters = {},
  period: { start?: string; end?: string } = {},
): Promise<AnalyticsOverview> {
  const params = filterParams(filters);
  if (period.start) params.start = period.start;
  if (period.end) params.end = period.end;
  return apiGet<AnalyticsOverview>("/api/analytics/overview", params);
}

// ---------- Monthly Summary ----------

export function fetchMonthlySummary(
  year: number,
  month: number,
  filters: AnalyticsFilters = {},
): Promise<MonthlySummary> {
  return apiGet<MonthlySummary>("/api/analytics/monthly", {
    year: String(year),
    month: String(month),
    ...filterParams(filters),
  });
}

// ---------- Coin Comparison ----------

export function fetchCoinComparison(
  year: number,
  month: number,
  filters: Omit<AnalyticsFilters, "symbol"> = {},
): Promise<CoinComparison> {
  return apiGet<CoinComparison>("/api/analytics/coins", {
    year: String(year),
    month: String(month),
    ...filterParams(filters),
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

// ---------- Available Months / filter options ----------

export function fetchAvailableMonths(): Promise<AvailableMonthsResponse> {
  return apiGet<AvailableMonthsResponse>("/api/analytics/months-available");
}
