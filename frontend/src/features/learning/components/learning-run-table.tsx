"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import { cn } from "cn";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNumber,
  formatPercent,
  formatRR,
  formatDateTime,
  formatRelativeTime,
} from "@/lib/formatters";
import { useLearningRuns, useLearningRunDetail } from "../hooks/use-learning";
import type { LearningRun } from "@/types";

const RUN_TYPE_COLORS: Record<string, string> = {
  DAILY: "bg-primary/10 text-primary",
  WEEKLY: "bg-warning/10 text-warning",
  MONTHLY: "bg-success/10 text-success",
};

function RunTypeBadge({ type }: { type: string }) {
  const upper = type.toUpperCase();
  const color = RUN_TYPE_COLORS[upper] ?? "bg-muted text-muted-foreground";
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-medium", color)}>
      {upper}
    </span>
  );
}

function RunDuration({ started_at, completed_at }: { started_at: string; completed_at: string | null }) {
  if (!completed_at) return <span className="text-muted-foreground">Running...</span>;
  const start = new Date(started_at).getTime();
  const end = new Date(completed_at).getTime();
  const diffMs = end - start;
  if (diffMs < 0) return <span className="text-muted-foreground">--</span>;
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return <span>{seconds}s</span>;
  const minutes = Math.floor(seconds / 60);
  const remainingSec = seconds % 60;
  return <span>{minutes}m {remainingSec}s</span>;
}

function ExpandedRunRow({ runId }: { runId: number }) {
  const { data, isLoading, isError } = useLearningRunDetail(runId);

  if (isLoading) {
    return (
      <tr>
        <td colSpan={11} className="px-4 py-3">
          <Skeleton className="h-24 w-full" />
        </td>
      </tr>
    );
  }

  if (isError || !data) {
    return (
      <tr>
        <td colSpan={11} className="px-4 py-3 text-sm text-muted-foreground">
          Failed to load run details.
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={11} className="bg-muted/30 px-4 py-3">
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Report Summary
          </h4>
          {data.report_summary ? (
            <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {data.report_summary}
            </pre>
          ) : (
            <p className="text-sm text-muted-foreground">No report summary available.</p>
          )}
          {data.error_message && (
            <>
              <h4 className="text-xs font-medium text-danger uppercase tracking-wide">
                Error
              </h4>
              <pre className="max-h-32 overflow-auto rounded-md bg-danger/5 p-3 font-mono text-xs text-danger whitespace-pre-wrap">
                {data.error_message}
              </pre>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

function RunRow({
  run,
  isExpanded,
  onToggle,
}: {
  run: LearningRun;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr
        className="cursor-pointer border-b border-border/50 transition-colors hover:bg-muted/30"
        onClick={onToggle}
      >
        <td className="px-3 py-2">
          {isExpanded ? (
            <ChevronDown className="size-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
        </td>
        <td className="px-3 py-2 text-xs font-mono text-muted-foreground">
          #{run.id}
        </td>
        <td className="px-3 py-2">
          <RunTypeBadge type={run.run_type} />
        </td>
        <td className="px-3 py-2">
          <StatusBadge status={run.status} size="sm" />
        </td>
        <td className="px-3 py-2 text-right font-mono">
          {formatNumber(run.total_trades)}
        </td>
        <td className="px-3 py-2 text-right font-mono">
          {formatPercent(run.win_rate)}
        </td>
        <td className="px-3 py-2 text-right font-mono">
          {formatNumber(run.profit_factor, 2)}
        </td>
        <td className="px-3 py-2 text-right font-mono">
          {formatRR(run.expectancy_r)}
        </td>
        <td className="px-3 py-2 text-center font-mono">
          {formatNumber(run.insights_generated)}
        </td>
        <td className="px-3 py-2 text-center font-mono">
          {formatNumber(run.proposals_generated)}
        </td>
        <td className="px-3 py-2 text-right text-xs text-muted-foreground">
          <div>{formatRelativeTime(run.started_at)}</div>
          <div>
            <RunDuration started_at={run.started_at} completed_at={run.completed_at} />
          </div>
        </td>
      </tr>
      {isExpanded && <ExpandedRunRow runId={run.id} />}
    </>
  );
}

export function LearningRunTable() {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const { data, isLoading, isError, refetch } = useLearningRuns();

  if (isError) {
    return <ErrorState message="Failed to load learning runs." onRetry={() => refetch()} />;
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="size-4 text-muted-foreground" />
            Learning Runs
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const runs = data?.runs ?? [];

  if (runs.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No learning runs yet"
        description="Trigger a run to begin analysis."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="size-4 text-muted-foreground" />
          Learning Runs
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="w-8 px-3 py-2" />
                <th className="px-3 py-2 font-medium">ID</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Trades</th>
                <th className="px-3 py-2 text-right font-medium">Win Rate</th>
                <th className="px-3 py-2 text-right font-medium">PF</th>
                <th className="px-3 py-2 text-right font-medium">Expect.</th>
                <th className="px-3 py-2 text-center font-medium">Insights</th>
                <th className="px-3 py-2 text-center font-medium">Proposals</th>
                <th className="px-3 py-2 text-right font-medium">Started</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <RunRow
                  key={run.id}
                  run={run}
                  isExpanded={expandedId === run.id}
                  onToggle={() =>
                    setExpandedId((prev) => (prev === run.id ? null : run.id))
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
