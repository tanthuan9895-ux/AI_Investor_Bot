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
import { cn } from "@/lib/utils";

const DATA_SPLIT_COLORS: Record<string, string> = {
  IN_SAMPLE: "text-[var(--accent-violet)]",
  OUT_OF_SAMPLE: "text-[var(--profit)]",
  WALK_FORWARD: "text-[var(--caution)]",
};

function BacktestRow({ bt }: { bt: BacktestRun }) {
  const [expanded, setExpanded] = useState(false);
  const splitUpper = bt.data_split.toUpperCase();
  const splitColor = DATA_SPLIT_COLORS[splitUpper] ?? "text-[var(--text-muted)]";

  return (
    <>
      <tr
        className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--glass-highlight)] cursor-pointer transition-colors h-12"
        onClick={() => setExpanded(!expanded)}
      >
        <td className="px-3 py-0 text-[11px] text-[var(--text-muted)]">
          <span className="flex items-center gap-1">
            {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
            {bt.id}
          </span>
        </td>
        <td className="px-3 py-0 font-mono text-[13px] font-medium text-[var(--text-primary)]">{bt.symbol}</td>
        <td className="px-3 py-0">
          <span className={cn("font-mono text-[11px] font-medium uppercase", splitColor)}>
            {splitUpper.replace(/_/g, "-")}
          </span>
        </td>
        <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)]">
          {bt.start_date} - {bt.end_date}
        </td>
        <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{formatNumber(bt.total_trades)}</td>
        <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{bt.win_rate !== null ? formatPercent(bt.win_rate) : "--"}</td>
        <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{bt.profit_factor !== null ? bt.profit_factor.toFixed(2) : "--"}</td>
        <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{formatRR(bt.expectancy_r)}</td>
        <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{formatPnl(bt.net_pnl)}</td>
        <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">
          {bt.max_drawdown_pct !== null ? formatPercent(-Math.abs(bt.max_drawdown_pct)) : "--"}
        </td>
        <td className="px-3 py-0"><StatusBadge status={bt.status} size="sm" /></td>
        <td className="px-3 py-0 text-[11px] text-[var(--text-muted)]">{formatRelativeTime(bt.started_at)}</td>
      </tr>
      {expanded && (
        <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-deepest)]">
          <td colSpan={12} className="px-4 py-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1 text-[11px]">
              <div className="flex justify-between h-7 items-center">
                <span className="text-[var(--text-muted)]">Strategy Version</span>
                <span className="font-mono font-medium text-[var(--text-primary)]">v{bt.strategy_version}</span>
              </div>
              <div className="flex justify-between h-7 items-center">
                <span className="text-[var(--text-muted)]">Intrabar</span>
                <span className="font-mono font-medium text-[var(--text-primary)]">{bt.intrabar_assumption}</span>
              </div>
              <div className="flex justify-between h-7 items-center">
                <span className="text-[var(--text-muted)]">Completed</span>
                <span className="font-mono font-medium text-[var(--text-primary)]">{bt.completed_at ? formatRelativeTime(bt.completed_at) : "In progress"}</span>
              </div>
              <div className="flex justify-between h-7 items-center">
                <span className="text-[var(--text-muted)]">Status</span>
                <span className="font-mono font-medium text-[var(--text-primary)]">{bt.status}</span>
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
      <div className="glass-panel p-5">
        <span className="label-text">Backtest Results</span>
        <div className="mt-3 space-y-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="glass-panel p-5">
        <ErrorState title="Failed to load backtests" onRetry={() => refetch()} />
      </div>
    );
  }

  const backtests = data?.backtests ?? [];

  if (backtests.length === 0) {
    return (
      <div className="glass-panel p-5">
        <EmptyState
          icon={FlaskConical}
          title="No backtests yet"
          description="Run a backtest to see historical validation results here."
        />
      </div>
    );
  }

  return (
    <div className="glass-panel p-5">
      <span className="label-text">Backtest Results</span>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="bg-[var(--bg-elevated)]/50 h-11">
              {["ID", "Symbol", "Split", "Period", "Trades", "Win%", "PF", "Exp.", "PnL", "Max DD", "Status", "Started"].map((h, i) => (
                <th
                  key={h}
                  className={cn(
                    "px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]",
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
