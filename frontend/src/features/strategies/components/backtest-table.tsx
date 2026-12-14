"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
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

function DataSplitBadge({ split }: { split: string }) {
  const upper = split.toUpperCase();
  if (upper === "IN_SAMPLE") {
    return (
      <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[0.6875rem] font-medium text-primary">
        In-Sample
      </span>
    );
  }
  if (upper === "OUT_OF_SAMPLE") {
    return (
      <span className="inline-flex items-center rounded-full bg-success/10 px-2 py-0.5 text-[0.6875rem] font-medium text-success">
        Out-of-Sample
      </span>
    );
  }
  if (upper === "WALK_FORWARD") {
    return (
      <span className="inline-flex items-center rounded-full bg-warning/10 px-2 py-0.5 text-[0.6875rem] font-medium text-warning">
        Walk-Forward
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">
      {split}
    </span>
  );
}

function BacktestRow({ bt }: { bt: BacktestRun }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <tr
        className="border-b border-border/50 hover:bg-muted/30 cursor-pointer transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <td className="px-3 py-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            {expanded ? (
              <ChevronDown className="size-3" />
            ) : (
              <ChevronRight className="size-3" />
            )}
            {bt.id}
          </span>
        </td>
        <td className="px-3 py-2 text-xs font-medium">{bt.symbol}</td>
        <td className="px-3 py-2">
          <DataSplitBadge split={bt.data_split} />
        </td>
        <td className="px-3 py-2 text-xs text-muted-foreground">
          {bt.start_date} - {bt.end_date}
        </td>
        <td className="px-3 py-2 text-xs tabular-nums text-right">
          {formatNumber(bt.total_trades)}
        </td>
        <td className="px-3 py-2 text-xs tabular-nums text-right">
          {bt.win_rate !== null ? formatPercent(bt.win_rate) : "--"}
        </td>
        <td className="px-3 py-2 text-xs tabular-nums text-right">
          {bt.profit_factor !== null ? bt.profit_factor.toFixed(2) : "--"}
        </td>
        <td className="px-3 py-2 text-xs tabular-nums text-right">
          {formatRR(bt.expectancy_r)}
        </td>
        <td className="px-3 py-2 text-xs tabular-nums text-right">
          {formatPnl(bt.net_pnl)}
        </td>
        <td className="px-3 py-2 text-xs tabular-nums text-right">
          {bt.max_drawdown_pct !== null
            ? formatPercent(-Math.abs(bt.max_drawdown_pct))
            : "--"}
        </td>
        <td className="px-3 py-2">
          <StatusBadge status={bt.status} size="sm" />
        </td>
        <td className="px-3 py-2 text-xs text-muted-foreground">
          {formatRelativeTime(bt.started_at)}
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-border/30 bg-muted/20">
          <td colSpan={12} className="px-6 py-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-muted-foreground">Strategy Version</span>
                <p className="font-medium">v{bt.strategy_version}</p>
              </div>
              <div>
                <span className="text-muted-foreground">
                  Intrabar Assumption
                </span>
                <p className="font-medium">{bt.intrabar_assumption}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Completed At</span>
                <p className="font-medium">
                  {bt.completed_at
                    ? formatRelativeTime(bt.completed_at)
                    : "In progress"}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Status</span>
                <p className="font-medium">{bt.status}</p>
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
  const { data, isLoading, isError, refetch } = useBacktests(
    strategyVersion,
    limit,
  );

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Backtest Results</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Backtest Results</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorState
            title="Failed to load backtests"
            onRetry={() => refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  const backtests = data?.backtests ?? [];

  if (backtests.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Backtest Results</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={FlaskConical}
            title="No backtests yet"
            description="Run a backtest to see historical validation results here."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Backtest Results</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="border-b border-border">
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                ID
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                Symbol
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                Data Split
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                Period
              </th>
              <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                Trades
              </th>
              <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                Win Rate
              </th>
              <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                PF
              </th>
              <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                Expectancy
              </th>
              <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                PnL
              </th>
              <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                Max DD
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                Status
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                Started
              </th>
            </tr>
          </thead>
          <tbody>
            {backtests.map((bt) => (
              <BacktestRow key={bt.id} bt={bt} />
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
