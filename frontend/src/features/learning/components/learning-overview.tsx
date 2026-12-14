"use client";

import { useState } from "react";
import {
  Activity,
  BarChart3,
  Brain,
  ChevronDown,
  Lightbulb,
  Play,
  Target,
  TrendingUp,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNumber,
  formatPercent,
  formatPnl,
  formatRR,
} from "@/lib/formatters";
import {
  useLearningRuns,
  usePerformance,
  usePerformanceComparison,
  useTriggerLearning,
} from "../hooks/use-learning";
import type { PerformanceOverall } from "../api/learning-api";

function ConfirmRunDialog({
  runType,
  onConfirm,
  onCancel,
  isPending,
}: {
  runType: string;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-sm rounded-md bg-popover p-4 ring-1 ring-foreground/10">
        <h3 className="text-body-sm font-medium">Trigger {runType} learning run?</h3>
        <p className="mt-2 text-caption text-muted-foreground">
          This will analyze recent trade data and generate insights and proposals.
          It may take a few minutes to complete.
        </p>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
          <Button size="sm" onClick={onConfirm} disabled={isPending}>
            {isPending ? "Running..." : "Confirm"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PopulationComparisonCard({
  executed,
  watchlist,
  rejected,
  isLoading,
}: {
  executed: PerformanceOverall | undefined;
  watchlist: PerformanceOverall | undefined;
  rejected: PerformanceOverall | undefined;
  isLoading: boolean;
}) {
  const populations = [
    { label: "EXECUTED", data: executed, color: "text-success" },
    { label: "WATCHLIST", data: watchlist, color: "text-warning" },
    { label: "REJECTED", data: rejected, color: "text-danger" },
  ];

  const metrics: { key: keyof PerformanceOverall; label: string; format: (v: number | null) => string }[] = [
    { key: "total_trades", label: "Trades", format: (v) => formatNumber(v) },
    { key: "win_rate", label: "Win Rate", format: (v) => formatPercent(v) },
    { key: "profit_factor", label: "Profit Factor", format: (v) => formatNumber(v, 2) },
    { key: "expectancy_r", label: "Expectancy", format: (v) => formatRR(v) },
    { key: "total_net_pnl", label: "Net PnL", format: (v) => formatPnl(v) },
  ];

  return (
    <div className="rounded-md border border-border bg-card p-3">
      <div className="flex items-center gap-2 mb-2">
        <BarChart3 className="size-3.5 text-muted-foreground" />
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Population Comparison</span>
      </div>
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/50">
                <th className="pb-1.5 pr-4 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Metric</th>
                {populations.map((p) => (
                  <th key={p.label} className="pb-1.5 pr-4 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.map((m) => (
                <tr key={m.key} className="border-b border-border/30 last:border-0">
                  <td className="py-1 pr-4 text-caption text-muted-foreground">{m.label}</td>
                  {populations.map((p) => {
                    const value = p.data?.[m.key] as number | null | undefined;
                    return (
                      <td key={p.label} className={cn("py-1 pr-4 text-right font-data text-caption", p.color)}>
                        {value !== undefined && value !== null ? m.format(value) : "--"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-metadata text-muted-foreground">
            Hypothetical outcomes (WATCHLIST, REJECTED) are modeled, not real trades.
          </p>
        </div>
      )}
    </div>
  );
}

export function LearningOverview() {
  const [confirmRun, setConfirmRun] = useState<"daily" | "weekly" | "monthly" | null>(null);

  const runsQuery = useLearningRuns(20);
  const performanceQuery = usePerformance("EXECUTED");
  const comparisonQuery = usePerformanceComparison();
  const triggerMutation = useTriggerLearning();

  const runs = runsQuery.data?.runs ?? [];
  const lastRun = runs.length > 0 ? runs[0] : null;
  const perf = performanceQuery.data?.overall;

  const totalInsights = runs.reduce((sum, r) => sum + r.insights_generated, 0);

  const isLoading = runsQuery.isLoading || performanceQuery.isLoading;
  const isError = runsQuery.isError || performanceQuery.isError;

  function handleTriggerConfirm() {
    if (!confirmRun) return;
    triggerMutation.mutate(confirmRun, {
      onSettled: () => setConfirmRun(null),
    });
  }

  if (isError) {
    return (
      <ErrorState
        message="Failed to load learning data. Check that the backend is running."
        onRetry={() => {
          runsQuery.refetch();
          performanceQuery.refetch();
        }}
      />
    );
  }

  if (!isLoading && runs.length === 0) {
    return (
      <EmptyState
        icon={Brain}
        title="No learning runs yet"
        description="Trigger a learning run to begin analyzing your trade data and generating insights."
        action={{
          label: "Run Daily Analysis",
          onClick: () => setConfirmRun("daily"),
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Action bar */}
      <div className="flex items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button size="sm" variant="outline" className="h-7 text-caption">
                <Play className="size-3" />
                Trigger Run
                <ChevronDown className="size-3" />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setConfirmRun("daily")}>
              Daily Analysis
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setConfirmRun("weekly")}>
              Weekly Review
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setConfirmRun("monthly")}>
              Monthly Deep Dive
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* KPI stat grid — dense */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          { label: "TOTAL RUNS", value: formatNumber(runs.length), icon: Activity },
          {
            label: "LAST RUN",
            value: lastRun?.status ?? "--",
            icon: Target,
            color:
              lastRun?.status === "COMPLETED"
                ? "text-success"
                : lastRun?.status === "FAILED"
                  ? "text-danger"
                  : "",
            sub: lastRun?.run_type,
          },
          { label: "TRADES ANALYZED", value: formatNumber(perf?.total_trades), icon: TrendingUp },
          { label: "INSIGHTS GENERATED", value: formatNumber(totalInsights), icon: Lightbulb },
        ].map((stat) =>
          isLoading ? (
            <Skeleton key={stat.label} className="h-14" />
          ) : (
            <div key={stat.label} className="rounded-md border border-border bg-card px-3 py-2">
              <div className="flex items-center gap-1.5">
                <stat.icon className="size-3 text-muted-foreground" />
                <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">{stat.label}</span>
              </div>
              <p className={cn("font-data text-body-sm font-semibold mt-0.5", stat.color)}>
                {stat.value}
              </p>
              {stat.sub && <span className="text-metadata text-muted-foreground">{stat.sub}</span>}
            </div>
          ),
        )}
      </div>

      {/* Performance summary — dense inline grid */}
      <div className="rounded-md border border-border bg-card p-3">
        <div className="flex items-center gap-2 mb-2">
          <TrendingUp className="size-3.5 text-muted-foreground" />
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Executed Performance Summary</span>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : perf ? (
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
            <div>
              <span className="text-metadata text-muted-foreground">Win Rate</span>
              <p className={cn("font-data text-body-sm font-semibold", (perf.win_rate ?? 0) >= 50 ? "text-success" : "text-danger")}>
                {formatPercent(perf.win_rate)}
              </p>
              <span className="font-data text-metadata text-muted-foreground">
                {formatNumber(perf.win_count)}W / {formatNumber(perf.loss_count)}L
              </span>
            </div>
            <div>
              <span className="text-metadata text-muted-foreground">Profit Factor</span>
              <p className={cn("font-data text-body-sm font-semibold", (perf.profit_factor ?? 0) >= 1 ? "text-success" : "text-danger")}>
                {formatNumber(perf.profit_factor, 2)}
              </p>
            </div>
            <div>
              <span className="text-metadata text-muted-foreground">Expectancy</span>
              <p className={cn("font-data text-body-sm font-semibold", (perf.expectancy_r ?? 0) >= 0 ? "text-success" : "text-danger")}>
                {formatRR(perf.expectancy_r)}
              </p>
            </div>
            <div>
              <span className="text-metadata text-muted-foreground">Net PnL</span>
              <p className={cn("font-data text-body-sm font-semibold", (perf.total_net_pnl ?? 0) >= 0 ? "text-success" : "text-danger")}>
                {formatPnl(perf.total_net_pnl)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-caption text-muted-foreground">No performance data available yet.</p>
        )}
      </div>

      {/* Population comparison */}
      <PopulationComparisonCard
        executed={comparisonQuery.data?.executed?.overall}
        watchlist={comparisonQuery.data?.watchlist?.overall}
        rejected={comparisonQuery.data?.rejected?.overall}
        isLoading={comparisonQuery.isLoading}
      />

      {/* Recent runs — compact table */}
      {runs.length > 0 && (
        <div className="rounded-md border border-border bg-card p-3">
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Recent Runs</span>
          <div className="mt-2 space-y-0">
            {runs.slice(0, 5).map((run) => (
              <div
                key={run.id}
                className="flex items-center justify-between border-b border-border/30 last:border-0 py-1.5"
              >
                <div className="flex items-center gap-2">
                  <StatusBadge status={run.status} size="sm" />
                  <span className="text-caption font-medium">{run.run_type}</span>
                  <span className="font-data text-metadata text-muted-foreground">
                    #{run.id}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-data text-metadata text-muted-foreground">
                  <span>{formatNumber(run.total_trades)} trades</span>
                  <span>{formatNumber(run.insights_generated)} insights</span>
                  <span>{formatNumber(run.proposals_generated)} proposals</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confirmation dialog */}
      {confirmRun && (
        <ConfirmRunDialog
          runType={confirmRun}
          onConfirm={handleTriggerConfirm}
          onCancel={() => setConfirmRun(null)}
          isPending={triggerMutation.isPending}
        />
      )}
    </div>
  );
}
