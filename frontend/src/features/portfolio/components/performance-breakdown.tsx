"use client";

import { useMemo } from "react";
import { cn } from "cn";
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
    <div className="flex items-center justify-between h-7">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className={cn("font-mono text-caption font-medium tabular-nums", className)}>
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
      <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Performance Breakdown
        </span>
        <div className="space-y-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Performance Breakdown
        </span>
        <EmptyState
          title="No performance data"
          description="Stats will populate once closed trades are recorded."
        />
      </div>
    );
  }

  const winRatePct = stats.winRate * 100;

  return (
    <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        Performance Breakdown
      </span>

      {/* Win rate visual bar */}
      <div className="space-y-1 pb-1">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Win Rate
          </span>
          <span className="font-mono text-caption font-medium tabular-nums">
            {formatPercent(winRatePct, 1)}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-sm bg-muted">
          <div
            className={cn(
              "h-full rounded-sm transition-all",
              winRatePct >= 50 ? "bg-success" : "bg-danger",
            )}
            style={{ width: `${Math.min(winRatePct, 100)}%` }}
          />
        </div>
      </div>

      {/* Stats in 2-column dense grid */}
      <div className="grid grid-cols-2 gap-x-6">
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
          label="Total Trades"
          value={String(stats.totalTrades)}
        />
        <StatRow
          label="Wins"
          value={String(stats.winCount)}
          className="text-success"
        />
        <StatRow
          label="Losses"
          value={String(stats.lossCount)}
          className="text-danger"
        />
        <StatRow
          label="Avg Win"
          value={formatCurrency(stats.avgWin)}
          className="text-success"
        />
        <StatRow
          label="Avg Loss"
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
          label="Max Consec. Losses"
          value={String(stats.maxConsecLosses)}
          className={stats.maxConsecLosses >= 5 ? "text-danger" : undefined}
        />
      </div>

      <span className="text-[10px] text-[var(--text-muted)]">
        Paper Trading -- Simulated performance metrics
      </span>
    </div>
  );
}
