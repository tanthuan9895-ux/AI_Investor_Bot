"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import { cn } from "cn";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNumber,
  formatPercent,
  formatRR,
  formatRelativeTime,
} from "@/lib/formatters";
import { useLearningRuns, useLearningRunDetail } from "../hooks/use-learning";
import type { LearningRun } from "@/types";

const RUN_TYPE_COLORS: Record<string, string> = {
  DAILY: "text-primary",
  WEEKLY: "text-warning",
  MONTHLY: "text-success",
};

function RunTypeBadge({ type }: { type: string }) {
  const upper = type.toUpperCase();
  const color = RUN_TYPE_COLORS[upper] ?? "text-muted-foreground";
  return (
    <span className={cn("font-data text-metadata font-medium uppercase tracking-wide", color)}>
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
        <td colSpan={11} className="px-3 py-2">
          <Skeleton className="h-20 w-full" />
        </td>
      </tr>
    );
  }

  if (isError || !data) {
    return (
      <tr>
        <td colSpan={11} className="px-3 py-2 text-caption text-muted-foreground">
          Failed to load run details.
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={11} className="bg-muted/20 px-3 py-2">
        <div className="space-y-1.5">
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">
            Report Summary
          </span>
          {data.report_summary ? (
            <pre className="max-h-56 overflow-auto rounded-sm border border-border/50 bg-muted/30 p-2 font-mono text-metadata leading-relaxed whitespace-pre-wrap text-foreground/80">
              {data.report_summary}
            </pre>
          ) : (
            <p className="text-caption text-muted-foreground">No report summary available.</p>
          )}
          {data.error_message && (
            <>
              <span className="text-metadata font-medium uppercase tracking-wider text-danger">
                Error
              </span>
              <pre className="max-h-28 overflow-auto rounded-sm border border-danger/20 bg-danger/5 p-2 font-mono text-metadata text-danger whitespace-pre-wrap">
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
        className="cursor-pointer border-b border-border/30 transition-colors hover:bg-muted/20 h-8"
        onClick={onToggle}
      >
        <td className="px-2 py-0 w-6">
          {isExpanded ? (
            <ChevronDown className="size-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-3.5 text-muted-foreground" />
          )}
        </td>
        <td className="px-2 py-0 font-data text-metadata text-muted-foreground">
          #{run.id}
        </td>
        <td className="px-2 py-0">
          <RunTypeBadge type={run.run_type} />
        </td>
        <td className="px-2 py-0">
          <StatusBadge status={run.status} size="sm" />
        </td>
        <td className="px-2 py-0 text-right font-data text-caption">
          {formatNumber(run.total_trades)}
        </td>
        <td className="px-2 py-0 text-right font-data text-caption">
          {formatPercent(run.win_rate)}
        </td>
        <td className="px-2 py-0 text-right font-data text-caption">
          {formatNumber(run.profit_factor, 2)}
        </td>
        <td className="px-2 py-0 text-right font-data text-caption">
          {formatRR(run.expectancy_r)}
        </td>
        <td className="px-2 py-0 text-center font-data text-caption">
          {formatNumber(run.insights_generated)}
        </td>
        <td className="px-2 py-0 text-center font-data text-caption">
          {formatNumber(run.proposals_generated)}
        </td>
        <td className="px-2 py-0 text-right text-metadata text-muted-foreground">
          <div>{formatRelativeTime(run.started_at)}</div>
          <div className="font-data">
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
      <div className="rounded-md border border-border bg-card p-3">
        <div className="flex items-center gap-2 mb-2">
          <FileText className="size-3.5 text-muted-foreground" />
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Learning Runs</span>
        </div>
        <div className="space-y-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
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
    <div className="rounded-md border border-border bg-card p-3">
      <div className="flex items-center gap-2 mb-2">
        <FileText className="size-3.5 text-muted-foreground" />
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Learning Runs</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border/50">
              <th className="w-6 px-2 py-1" />
              <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">ID</th>
              <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Type</th>
              <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Status</th>
              <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Trades</th>
              <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Win%</th>
              <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">PF</th>
              <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Exp.</th>
              <th className="px-2 py-1 text-center text-metadata font-medium uppercase tracking-wider text-muted-foreground">Ins.</th>
              <th className="px-2 py-1 text-center text-metadata font-medium uppercase tracking-wider text-muted-foreground">Prop.</th>
              <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Started</th>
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
    </div>
  );
}
