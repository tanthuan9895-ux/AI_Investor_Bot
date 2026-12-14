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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatCard } from "@/components/common/stat-card";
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
      <div className="w-full max-w-sm rounded-xl bg-popover p-4 ring-1 ring-foreground/10">
        <h3 className="text-base font-medium">Trigger {runType} learning run?</h3>
        <p className="mt-2 text-sm text-muted-foreground">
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="size-4 text-muted-foreground" />
          Population Comparison
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Metric</th>
                  {populations.map((p) => (
                    <th key={p.label} className="pb-2 pr-4 font-medium">
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {metrics.map((m) => (
                  <tr key={m.key} className="border-b border-border/50">
                    <td className="py-2 pr-4 text-muted-foreground">{m.label}</td>
                    {populations.map((p) => {
                      const value = p.data?.[m.key] as number | null | undefined;
                      return (
                        <td key={p.label} className={cn("py-2 pr-4 font-mono", p.color)}>
                          {value !== undefined && value !== null ? m.format(value) : "--"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">
              Hypothetical outcomes (WATCHLIST, REJECTED) are modeled, not real trades.
              Comparison shows what would have happened, not guaranteed results.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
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
              <Button size="sm">
                <Play className="size-3.5" />
                Trigger Learning Run
                <ChevronDown className="size-3.5" />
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

      {/* KPI stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Runs"
          value={formatNumber(runs.length)}
          icon={Activity}
          loading={isLoading}
        />
        <StatCard
          title="Last Run Status"
          value={lastRun?.status ?? "--"}
          subtitle={lastRun?.run_type}
          icon={Target}
          variant={
            lastRun?.status === "COMPLETED"
              ? "success"
              : lastRun?.status === "FAILED"
                ? "danger"
                : "default"
          }
          loading={isLoading}
        />
        <StatCard
          title="Total Trades Analyzed"
          value={formatNumber(perf?.total_trades)}
          icon={TrendingUp}
          loading={isLoading}
        />
        <StatCard
          title="Insights Generated"
          value={formatNumber(totalInsights)}
          icon={Lightbulb}
          loading={isLoading}
        />
      </div>

      {/* Performance summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="size-4 text-muted-foreground" />
            Executed Performance Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : perf ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Win Rate</p>
                <p className={cn(
                  "text-xl font-semibold font-mono",
                  (perf.win_rate ?? 0) >= 50 ? "text-success" : "text-danger",
                )}>
                  {formatPercent(perf.win_rate)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatNumber(perf.win_count)}W / {formatNumber(perf.loss_count)}L
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Profit Factor</p>
                <p className={cn(
                  "text-xl font-semibold font-mono",
                  (perf.profit_factor ?? 0) >= 1 ? "text-success" : "text-danger",
                )}>
                  {formatNumber(perf.profit_factor, 2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Expectancy</p>
                <p className={cn(
                  "text-xl font-semibold font-mono",
                  (perf.expectancy_r ?? 0) >= 0 ? "text-success" : "text-danger",
                )}>
                  {formatRR(perf.expectancy_r)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Net PnL</p>
                <p className={cn(
                  "text-xl font-semibold font-mono",
                  (perf.total_net_pnl ?? 0) >= 0 ? "text-success" : "text-danger",
                )}>
                  {formatPnl(perf.total_net_pnl)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No performance data available yet.</p>
          )}
        </CardContent>
      </Card>

      {/* Population comparison */}
      <PopulationComparisonCard
        executed={comparisonQuery.data?.executed?.overall}
        watchlist={comparisonQuery.data?.watchlist?.overall}
        rejected={comparisonQuery.data?.rejected?.overall}
        isLoading={comparisonQuery.isLoading}
      />

      {/* Recent runs */}
      {runs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Runs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {runs.slice(0, 5).map((run) => (
                <div
                  key={run.id}
                  className="flex items-center justify-between rounded-md border border-border/50 px-3 py-2"
                >
                  <div className="flex items-center gap-3">
                    <StatusBadge status={run.status} size="sm" />
                    <span className="text-sm font-medium">{run.run_type}</span>
                    <span className="text-xs text-muted-foreground">
                      #{run.id}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span>{formatNumber(run.total_trades)} trades</span>
                    <span>{formatNumber(run.insights_generated)} insights</span>
                    <span>{formatNumber(run.proposals_generated)} proposals</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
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
