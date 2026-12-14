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
import { cn } from "@/lib/utils";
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
      <div className="glass-panel-strong w-full max-w-sm p-5">
        <h3 className="text-[14px] font-medium text-[var(--text-primary)]">
          Trigger {runType} learning run?
        </h3>
        <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
          This will analyze recent trade data and generate insights and proposals.
          It may take a few minutes to complete.
        </p>
        <div className="mt-4 flex justify-end gap-2">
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
    { label: "EXECUTED", data: executed, color: "text-[var(--profit)]" },
    { label: "WATCHLIST", data: watchlist, color: "text-[var(--caution)]" },
    { label: "REJECTED", data: rejected, color: "text-[var(--loss)]" },
  ];

  const metrics: { key: keyof PerformanceOverall; label: string; format: (v: number | null) => string }[] = [
    { key: "total_trades", label: "Trades", format: (v) => formatNumber(v) },
    { key: "win_rate", label: "Win Rate", format: (v) => formatPercent(v) },
    { key: "profit_factor", label: "Profit Factor", format: (v) => formatNumber(v, 2) },
    { key: "expectancy_r", label: "Expectancy", format: (v) => formatRR(v) },
    { key: "total_net_pnl", label: "Net PnL", format: (v) => formatPnl(v) },
  ];

  return (
    <div className="glass-panel p-5">
      <div className="flex items-center gap-2 mb-4">
        <BarChart3 className="size-3.5 text-[var(--text-muted)]" />
        <span className="label-text">Population Comparison</span>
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
              <tr className="bg-[var(--bg-elevated)]/50 h-11">
                <th className="px-3 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Metric</th>
                {populations.map((p) => (
                  <th key={p.label} className="px-3 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.map((m) => (
                <tr key={m.key} className="h-12 border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--glass-highlight)]">
                  <td className="px-3 text-[13px] text-[var(--text-secondary)]">{m.label}</td>
                  {populations.map((p) => {
                    const value = p.data?.[m.key] as number | null | undefined;
                    return (
                      <td key={p.label} className={cn("px-3 text-right font-mono text-[13px]", p.color)}>
                        {value !== undefined && value !== null ? m.format(value) : "--"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[11px] text-[var(--text-muted)]">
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
    <div className="flex flex-col gap-6">
      {/* Action bar */}
      <div className="flex items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button size="sm" variant="outline" className="h-7 text-[13px]">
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

      {/* KPI stat grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "TOTAL RUNS", value: formatNumber(runs.length), icon: Activity },
          {
            label: "LAST RUN",
            value: lastRun?.status ?? "--",
            icon: Target,
            color:
              lastRun?.status === "COMPLETED"
                ? "text-[var(--profit)]"
                : lastRun?.status === "FAILED"
                  ? "text-[var(--loss)]"
                  : "",
            sub: lastRun?.run_type,
          },
          { label: "TRADES ANALYZED", value: formatNumber(perf?.total_trades), icon: TrendingUp },
          { label: "INSIGHTS GENERATED", value: formatNumber(totalInsights), icon: Lightbulb },
        ].map((stat) =>
          isLoading ? (
            <Skeleton key={stat.label} className="h-20" />
          ) : (
            <div key={stat.label} className="glass-kpi">
              <div className="flex items-center gap-1.5">
                <stat.icon className="size-3 text-[var(--text-muted)]" />
                <span className="label-text">{stat.label}</span>
              </div>
              <p className={cn("data-value text-[16px] font-semibold mt-1", stat.color || "text-[var(--text-primary)]")}>
                {stat.value}
              </p>
              {stat.sub && <span className="text-[11px] text-[var(--text-muted)]">{stat.sub}</span>}
            </div>
          ),
        )}
      </div>

      {/* Performance summary */}
      <div className="glass-panel p-5">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="size-3.5 text-[var(--text-muted)]" />
          <span className="label-text">Executed Performance Summary</span>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : perf ? (
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            <div>
              <span className="label-text">Win Rate</span>
              <p className={cn("data-value text-[16px] font-semibold mt-0.5", (perf.win_rate ?? 0) >= 50 ? "text-[var(--profit)]" : "text-[var(--loss)]")}>
                {formatPercent(perf.win_rate)}
              </p>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {formatNumber(perf.win_count)}W / {formatNumber(perf.loss_count)}L
              </span>
            </div>
            <div>
              <span className="label-text">Profit Factor</span>
              <p className={cn("data-value text-[16px] font-semibold mt-0.5", (perf.profit_factor ?? 0) >= 1 ? "text-[var(--profit)]" : "text-[var(--loss)]")}>
                {formatNumber(perf.profit_factor, 2)}
              </p>
            </div>
            <div>
              <span className="label-text">Expectancy</span>
              <p className={cn("data-value text-[16px] font-semibold mt-0.5", (perf.expectancy_r ?? 0) >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]")}>
                {formatRR(perf.expectancy_r)}
              </p>
            </div>
            <div>
              <span className="label-text">Net PnL</span>
              <p className={cn("data-value text-[16px] font-semibold mt-0.5", (perf.total_net_pnl ?? 0) >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]")}>
                {formatPnl(perf.total_net_pnl)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-[var(--text-secondary)]">No performance data available yet.</p>
        )}
      </div>

      {/* Population comparison */}
      <PopulationComparisonCard
        executed={comparisonQuery.data?.executed?.overall}
        watchlist={comparisonQuery.data?.watchlist?.overall}
        rejected={comparisonQuery.data?.rejected?.overall}
        isLoading={comparisonQuery.isLoading}
      />

      {/* Recent runs */}
      {runs.length > 0 && (
        <div className="glass-panel p-5">
          <span className="label-text">Recent Runs</span>
          <div className="mt-3 space-y-0">
            {runs.slice(0, 5).map((run) => (
              <div
                key={run.id}
                className="flex items-center justify-between border-b border-[var(--border-subtle)] last:border-0 h-12 hover:bg-[var(--glass-highlight)] transition-colors"
              >
                <div className="flex items-center gap-2">
                  <StatusBadge status={run.status} size="sm" />
                  <span className="text-[13px] font-medium text-[var(--text-primary)]">{run.run_type}</span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    #{run.id}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--text-muted)]">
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
