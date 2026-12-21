"use client";

import {
  DollarSign,
  Wallet,
  TrendingUp,
  TrendingDown,
  BarChart3,
  ArrowDownRight,
} from "lucide-react";
import { StatCard } from "@/components/common/stat-card";
import {
  formatCurrency,
  formatPnl,
} from "@/lib/formatters";
import { usePortfolio, useTradingConfig } from "../hooks/use-portfolio";

export function PortfolioSummary() {
  const { data: portfolio, isLoading: portfolioLoading } = usePortfolio();
  const { data: config, isLoading: configLoading } = useTradingConfig();

  const loading = portfolioLoading || configLoading;
  const startingBalance = config?.paper_equity ?? null;

  const realizedPnl = portfolio?.realized_pnl ?? null;
  const unrealizedPnl = portfolio?.unrealized_pnl ?? null;
  // Largest drawdown seen across snapshots (the latest snapshot only holds the current one).
  const drawdown = portfolio?.historical_max_drawdown_pct ?? null;
  const equity = portfolio?.equity ?? null;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          title="Starting Balance"
          value={formatCurrency(startingBalance)}
          icon={DollarSign}
          subtitle="Paper Trading"
          loading={loading}
        />
        <StatCard
          title="Current Equity"
          value={formatCurrency(portfolio?.equity)}
          icon={Wallet}
          subtitle="Simulated"
          loading={loading}
          variant={
            equity === null || startingBalance === null
              ? "default"
              : equity >= startingBalance
                ? "success"
                : "danger"
          }
        />
        <StatCard
          title="Cash Available"
          value={formatCurrency(portfolio?.cash)}
          icon={DollarSign}
          subtitle="Simulated"
          loading={loading}
        />
        <StatCard
          title="Realized PnL"
          value={formatPnl(realizedPnl)}
          icon={realizedPnl !== null && realizedPnl >= 0 ? TrendingUp : TrendingDown}
          subtitle="Simulated"
          loading={loading}
          variant={
            realizedPnl === null
              ? "default"
              : realizedPnl >= 0
                ? "success"
                : "danger"
          }
        />
        <StatCard
          title="Unrealized PnL"
          value={formatPnl(unrealizedPnl)}
          icon={BarChart3}
          subtitle="Simulated"
          loading={loading}
          variant={
            unrealizedPnl === null
              ? "default"
              : unrealizedPnl >= 0
                ? "success"
                : "danger"
          }
        />
        <StatCard
          title="Max Drawdown"
          value={drawdown === null ? "--" : `${drawdown.toFixed(2)}%`}
          icon={ArrowDownRight}
          subtitle="Simulated"
          loading={loading}
          variant={
            drawdown === null
              ? "default"
              : drawdown > 5
                ? "danger"
                : drawdown > 2
                  ? "warning"
                  : "default"
          }
        />
      </div>
      <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
        PAPER TRADING -- SIMULATED
      </span>
    </div>
  );
}
