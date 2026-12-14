"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNumber,
  formatPercent,
  formatPnl,
  formatRR,
  formatRelativeTime,
} from "@/lib/formatters";
import { useBacktests } from "../hooks/use-strategies";
import type { BacktestRun } from "@/types";
import { ChevronDown, ChevronRight, FlaskConical } from "lucide-react";
import { cn } from "cn";

const DATA_SPLIT_COLORS: Record<string, string> = {
  IN_SAMPLE: "text-primary",
  OUT_OF_SAMPLE: "text-success",
  WALK_FORWARD: "text-warning",
};

function BacktestRow({ bt }: { bt: BacktestRun }) {
  const [expanded, setExpanded] = useState(false);
  const splitUpper = bt.data_split.toUpperCase();
  const splitColor = DATA_SPLIT_COLORS[splitUpper] ?? "text-muted-foreground";

  return (
    <>
      <tr
        className="border-b border-border/30 last:border-0 hover:bg-muted/20 cursor-pointer transition-colors h-8"
        onClick={() => setExpanded(!expanded)}
      >
        <td className="px-2 py-0 text-metadata text-muted-foreground">
          <span className="flex items-center gap-1">
            {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
            {bt.id}
          </span>
        </td>
        <td className="px-2 py-0 font-data text-caption font-medium">{bt.symbol}</td>
        <td className="px-2 py-0">
          <span className={cn("font-data text-metadata font-medium uppercase", splitColor)}>
            {splitUpper.replace(/_/g, "-")}
          </span>
        </td>
        <td className="px-2 py-0 font-data text-metadata text-muted-foreground">
          {bt.start_date} - {bt.end_date}
        </td>
        <td className="px-2 py-0 font-data text-caption text-right">{formatNumber(bt.total_trades)}</td>
        <td className="px-2 py-0 font-data text-caption text-right">{bt.win_rate !== null ? formatPercent(bt.win_rate) : "--"}</td>
        <td className="px-2 py-0 font-data text-caption text-right">{bt.profit_factor !== null ? bt.profit_factor.toFixed(2) : "--"}</td>
        <td className="px-2 py-0 font-data text-caption text-right">{formatRR(bt.expectancy_r)}</td>
        <td className="px-2 py-0 font-data text-caption text-right">{formatPnl(bt.net_pnl)}</td>
        <td className="px-2 py-0 font-data text-caption text-right">
          {bt.max_drawdown_pct !== null ? formatPercent(-Math.abs(bt.max_drawdown_pct)) : "--"}
        </td>
        <td className="px-2 py-0"><StatusBadge status={bt.status} size="sm" /></td>
        <td className="px-2 py-0 text-metadata text-muted-foreground">{formatRelativeTime(bt.started_at)}</td>
      </tr>
      {expanded && (
        <tr className="border-b border-border/30 bg-muted/10">
          <td colSpan={12} className="px-4 py-2">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1 text-metadata">
              <div className="flex justify-between h-6 items-center">
                <span className="text-muted-foreground">Strategy Version</span>
                <span className="font-data font-medium">v{bt.strategy_version}</span>
              </div>
              <div className="flex justify-between h-6 items-center">
                <span className="text-muted-foreground">Intrabar</span>
                <span className="font-data font-medium">{bt.intrabar_assumption}</span>
              </div>
              <div className="flex justify-between h-6 items-center">
                <span className="text-muted-foreground">Completed</span>
                <span className="font-data font-medium">{bt.completed_at ? formatRelativeTime(bt.completed_at) : "In progress"}</span>
              </div>
              <div className="flex justify-between h-6 items-center">
                <span className="text-muted-foreground">Status</span>
                <span className="font-data font-medium">{bt.status}</span>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

interface BacktestTableProps {
  strategyVersion?: number;
  limit?: number;
}

export function BacktestTable({
  strategyVersion,
  limit = 20,
}: BacktestTableProps) {
  const { data, isLoading, isError, refetch } = useBacktests(strategyVersion, limit);

  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Backtest Results</span>
        <div className="mt-2 space-y-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <ErrorState title="Failed to load backtests" onRetry={() => refetch()} />
      </div>
    );
  }

  const backtests = data?.backtests ?? [];

  if (backtests.length === 0) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <EmptyState
          icon={FlaskConical}
          title="No backtests yet"
          description="Run a backtest to see historical validation results here."
        />
      </div>
    );
  }

  return (
    <div className="rounded-md border border-border bg-card p-3">
      <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Backtest Results</span>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="border-b border-border/50">
              {["ID", "Symbol", "Split", "Period", "Trades", "Win%", "PF", "Exp.", "PnL", "Max DD", "Status", "Started"].map((h, i) => (
                <th
                  key={h}
                  className={cn(
                    "px-2 py-1 text-metadata font-medium uppercase tracking-wider text-muted-foreground",
                    i >= 4 && i <= 9 ? "text-right" : "text-left",
                  )}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {backtests.map((bt) => (
              <BacktestRow key={bt.id} bt={bt} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
