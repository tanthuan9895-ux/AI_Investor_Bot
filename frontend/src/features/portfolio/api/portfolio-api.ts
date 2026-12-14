import { apiGet, apiPost } from "@/lib/api/client";
import type {
  DashboardData,
  PortfolioHistoryResponse,
  TradesResponse,
  CloseTradeResponse,
  StrategyConfig,
} from "@/types";

export function fetchPortfolio(): Promise<DashboardData> {
  return apiGet<DashboardData>("/api/trading/portfolio");
}

export function fetchPortfolioHistory(
  limit: number = 100,
): Promise<PortfolioHistoryResponse> {
  return apiGet<PortfolioHistoryResponse>("/api/trading/portfolio/history", {
    limit: String(limit),
  });
}

export function fetchOpenPositions(): Promise<TradesResponse> {
  return apiGet<TradesResponse>("/api/trading/trades", {
    status: "OPEN",
    limit: "50",
  });
}

export function fetchClosedTrades(limit: number = 50): Promise<TradesResponse> {
  return apiGet<TradesResponse>("/api/trading/trades", {
    status: "CLOSED",
    limit: String(limit),
  });
}

export function closeTradeManually(
  tradeUid: string,
  reason: string = "MANUAL",
): Promise<CloseTradeResponse> {
  return apiPost<CloseTradeResponse>(
    `/api/trading/trades/${tradeUid}/close?reason=${encodeURIComponent(reason)}`,
  );
}

export function fetchTradingConfig(): Promise<StrategyConfig> {
  return apiGet<StrategyConfig>("/api/trading/config");
}
