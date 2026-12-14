"use client";

import { useMemo } from "react";
import { cn } from "cn";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/common/empty-state";
import {
  formatCurrency,
  formatPnl,
  formatPercent,
} from "@/lib/formatters";
import { usePortfolio, useClosedTrades } from "../hooks/use-portfolio";

interface StatRowProps {
  label: string;
  value: string;
  className?: string;
}

function StatRow({ label, value, className }: StatRowProps) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn("text-sm font-medium font-mono", className)}>
        {value}
      </span>
    </div>
  );
}

export function PerformanceBreakdown() {
  const { data: portfolio, isLoading: portfolioLoading } = usePortfolio();
  const { data: tradesData, isLoading: tradesLoading } = useClosedTrades(200);

  const loading = portfolioLoading || tradesLoading;
  const trades = tradesData?.trades ?? [];

  const stats = useMemo(() => {
    if (!portfolio || trades.length === 0) return null;

    const wins = trades.filter((t) => t.net_pnl !== null && t.net_pnl > 0);
    const losses = trades.filter((t) => t.net_pnl !== null && t.net_pnl < 0);

    const totalWinAmount = wins.reduce((s, t) => s + (t.net_pnl ?? 0), 0);
    const totalLossAmount = Math.abs(
      losses.reduce((s, t) => s + (t.net_pnl ?? 0), 0),
    );

    const avgWin = wins.length > 0 ? totalWinAmount / wins.length : 0;
    const avgLoss = losses.length > 0 ? totalLossAmount / losses.length : 0;

    const profitFactor =
      totalLossAmount > 0 ? totalWinAmount / totalLossAmount : totalWinAmount > 0 ? Infinity : 0;

    const pnls = trades
      .filter((t) => t.net_pnl !== null)
      .map((t) => t.net_pnl as number);

    const bestTrade = pnls.length > 0 ? Math.max(...pnls) : null;
    const worstTrade = pnls.length > 0 ? Math.min(...pnls) : null;

    // Consecutive losses
    let maxConsecLosses = 0;
    let currentStreak = 0;
    for (const pnl of pnls) {
      if (pnl < 0) {
        currentStreak++;
        maxConsecLosses = Math.max(maxConsecLosses, currentStreak);
      } else {
        currentStreak = 0;
      }
    }

    return {
      winRate: portfolio.win_rate,
      winCount: portfolio.win_count,
      lossCount: portfolio.loss_count,
      totalTrades: portfolio.total_trades,
      profitFactor,
      avgWin,
      avgLoss,
      bestTrade,
      worstTrade,
      maxConsecLosses,
    };
  }, [portfolio, trades]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Performance Breakdown</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (!stats) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Performance Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="No performance data"
            description="Stats will populate once closed trades are recorded."
          />
        </CardContent>
      </Card>
    );
  }

  const winRatePct = stats.winRate * 100;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Performance Breakdown</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        {/* Win rate visual bar */}
        <div className="space-y-1 pb-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Win Rate</span>
            <span className="font-medium font-mono">
              {formatPercent(winRatePct, 1)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                winRatePct >= 50 ? "bg-success" : "bg-danger",
              )}
              style={{ width: `${Math.min(winRatePct, 100)}%` }}
            />
          </div>
        </div>

        <StatRow
          label="Profit Factor"
          value={
            stats.profitFactor === Infinity
              ? "Inf"
              : stats.profitFactor.toFixed(2)
          }
          className={stats.profitFactor >= 1 ? "text-success" : "text-danger"}
        />
        <StatRow
          label="Total Wins"
          value={String(stats.winCount)}
          className="text-success"
        />
        <StatRow
          label="Total Losses"
          value={String(stats.lossCount)}
          className="text-danger"
        />
        <StatRow
          label="Average Win"
          value={formatCurrency(stats.avgWin)}
          className="text-success"
        />
        <StatRow
          label="Average Loss"
          value={formatCurrency(stats.avgLoss)}
          className="text-danger"
        />
        {stats.bestTrade !== null && (
          <StatRow
            label="Best Trade"
            value={formatPnl(stats.bestTrade)}
            className="text-success"
          />
        )}
        {stats.worstTrade !== null && (
          <StatRow
            label="Worst Trade"
            value={formatPnl(stats.worstTrade)}
            className="text-danger"
          />
        )}
        <StatRow
          label="Max Consecutive Losses"
          value={String(stats.maxConsecLosses)}
          className={stats.maxConsecLosses >= 5 ? "text-danger" : undefined}
        />

        <p className="pt-2 text-xs text-muted-foreground">
          Paper Trading — Simulated performance metrics.
        </p>
      </CardContent>
    </Card>
  );
}
