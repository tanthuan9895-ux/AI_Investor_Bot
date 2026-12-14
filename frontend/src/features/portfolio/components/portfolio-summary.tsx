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
  formatPercent,
} from "@/lib/formatters";
import { usePortfolio, useTradingConfig } from "../hooks/use-portfolio";

export function PortfolioSummary() {
  const { data: portfolio, isLoading: portfolioLoading } = usePortfolio();
  const { data: config, isLoading: configLoading } = useTradingConfig();

  const loading = portfolioLoading || configLoading;
  const startingBalance = config?.paper_equity ?? 10_000;

  const realizedPnl = portfolio?.realized_pnl ?? null;
  const unrealizedPnl = portfolio?.unrealized_pnl ?? null;
  const drawdown = portfolio?.max_drawdown_pct ?? null;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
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
            portfolio && portfolio.equity >= startingBalance
              ? "success"
              : portfolio
                ? "danger"
                : "default"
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
          value={formatPercent(drawdown)}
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
      <p className="text-xs text-muted-foreground">
        Paper Trading — All values are simulated and do not represent real funds.
      </p>
    </div>
  );
}
