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

export function fetchClosedTrades(limit: number = 50, offset: number = 0): Promise<TradesResponse> {
  return apiGet<TradesResponse>("/api/trading/trades", {
    status: "CLOSED",
    limit: String(limit),
    offset: String(offset),
  });
}

/**
 * GET /api/trading/positions?state=open — open positions marked to market by the backend.
 * unrealized_pnl is null when no fresh mark exists (never 0); it excludes exit costs.
 */
export interface OpenPositionMark {
  trade_uid: string;
  symbol: string;
  mark_price: number | null;
  mark_source: string | null;
  mark_as_of: string | null;
  unrealized_pnl: number | null;
  unrealized_excludes_exit_costs: boolean;
}

export interface OpenPositionMarksResponse {
  state: "open";
  count: number;
  positions: OpenPositionMark[];
}

export function fetchOpenPositionMarks(): Promise<OpenPositionMarksResponse> {
  return apiGet<OpenPositionMarksResponse>("/api/trading/positions", { state: "open" });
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
