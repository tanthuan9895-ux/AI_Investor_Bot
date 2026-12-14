"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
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
    <div className="flex items-center justify-between h-8">
      <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
        {label}
      </span>
      <span className={cn("font-mono text-[13px] font-medium tabular-nums text-tp", className)}>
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
      <div className="rounded-lg border border-subtle bg-surface-1 p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          Performance Breakdown
        </span>
        <div className="space-y-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="rounded-lg border border-subtle bg-surface-1 p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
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
    <div className="rounded-lg border border-subtle bg-surface-1 p-5 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
        Performance Breakdown
      </span>

      {/* Win rate visual bar */}
      <div className="space-y-1.5 pb-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
            Win Rate
          </span>
          <span className="font-mono text-[13px] font-medium tabular-nums text-tp">
            {formatPercent(winRatePct, 1)}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              winRatePct >= 50 ? "bg-positive" : "bg-negative",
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
          className={stats.profitFactor >= 1 ? "text-positive" : "text-negative"}
        />
        <StatRow
          label="Total Trades"
          value={String(stats.totalTrades)}
        />
        <StatRow
          label="Wins"
          value={String(stats.winCount)}
          className="text-positive"
        />
        <StatRow
          label="Losses"
          value={String(stats.lossCount)}
          className="text-negative"
        />
        <StatRow
          label="Avg Win"
          value={formatCurrency(stats.avgWin)}
          className="text-positive"
        />
        <StatRow
          label="Avg Loss"
          value={formatCurrency(stats.avgLoss)}
          className="text-negative"
        />
        {stats.bestTrade !== null && (
          <StatRow
            label="Best Trade"
            value={formatPnl(stats.bestTrade)}
            className="text-positive"
          />
        )}
        {stats.worstTrade !== null && (
          <StatRow
            label="Worst Trade"
            value={formatPnl(stats.worstTrade)}
            className="text-negative"
          />
        )}
        <StatRow
          label="Max Consec. Losses"
          value={String(stats.maxConsecLosses)}
          className={stats.maxConsecLosses >= 5 ? "text-negative" : undefined}
        />
      </div>

      <span className="text-[10px] uppercase tracking-wide text-tm">
        Paper Trading -- Simulated performance metrics
      </span>
    </div>
  );
}
