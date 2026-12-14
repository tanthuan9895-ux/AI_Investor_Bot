"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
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
  WEEKLY: "text-caution",
  MONTHLY: "text-positive",
};

function RunTypeBadge({ type }: { type: string }) {
  const upper = type.toUpperCase();
  const color = RUN_TYPE_COLORS[upper] ?? "text-tm";
  return (
    <span className={cn("font-mono text-[11px] font-medium uppercase tracking-wide", color)}>
      {upper}
    </span>
  );
}

function RunDuration({ started_at, completed_at }: { started_at: string; completed_at: string | null }) {
  if (!completed_at) return <span className="text-tm">Running...</span>;
  const start = new Date(started_at).getTime();
  const end = new Date(completed_at).getTime();
  const diffMs = end - start;
  if (diffMs < 0) return <span className="text-tm">--</span>;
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
        <td colSpan={11} className="px-3 py-2 text-[13px] text-ts">
          Failed to load run details.
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={11} className="bg-surface-ground px-4 py-3">
        <div className="space-y-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-tm">
            Report Summary
          </span>
          {data.report_summary ? (
            <pre className="max-h-56 overflow-auto rounded-md border border-subtle bg-surface-ground p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-tt">
              {data.report_summary}
            </pre>
          ) : (
            <p className="text-[13px] text-ts">No report summary available.</p>
          )}
          {data.error_message && (
            <>
              <span className="text-[11px] font-medium uppercase tracking-wider text-negative">
                Error
              </span>
              <pre className="max-h-28 overflow-auto rounded-md border border-negative/20 bg-negative-muted p-3 font-mono text-[12px] text-negative whitespace-pre-wrap">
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
        className="cursor-pointer border-b border-subtle/50 transition-colors hover:bg-surface-2/30 h-11"
        onClick={onToggle}
      >
        <td className="px-2 py-0 w-6">
          {isExpanded ? (
            <ChevronDown className="size-3.5 text-tt" />
          ) : (
            <ChevronRight className="size-3.5 text-tt" />
          )}
        </td>
        <td className="px-2 py-0 font-mono text-[11px] text-tm">
          #{run.id}
        </td>
        <td className="px-2 py-0">
          <RunTypeBadge type={run.run_type} />
        </td>
        <td className="px-2 py-0">
          <StatusBadge status={run.status} size="sm" />
        </td>
        <td className="px-2 py-0 text-right font-mono text-[13px] text-tp">
          {formatNumber(run.total_trades)}
        </td>
        <td className="px-2 py-0 text-right font-mono text-[13px] text-tp">
          {formatPercent(run.win_rate)}
        </td>
        <td className="px-2 py-0 text-right font-mono text-[13px] text-tp">
          {formatNumber(run.profit_factor, 2)}
        </td>
        <td className="px-2 py-0 text-right font-mono text-[13px] text-tp">
          {formatRR(run.expectancy_r)}
        </td>
        <td className="px-2 py-0 text-center font-mono text-[13px] text-tp">
          {formatNumber(run.insights_generated)}
        </td>
        <td className="px-2 py-0 text-center font-mono text-[13px] text-tp">
          {formatNumber(run.proposals_generated)}
        </td>
        <td className="px-2 py-0 text-right text-[11px] text-tm">
          <div>{formatRelativeTime(run.started_at)}</div>
          <div className="font-mono">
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
      <div className="rounded-lg bg-surface-1 p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="size-3.5 text-tm" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Learning Runs</span>
        </div>
        <div className="space-y-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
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
    <div className="rounded-lg bg-surface-1 p-4">
      <div className="flex items-center gap-2 mb-3">
        <FileText className="size-3.5 text-tm" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Learning Runs</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-subtle bg-surface-2/50">
              <th className="w-6 px-2 py-2" />
              <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">ID</th>
              <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">Type</th>
              <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">Status</th>
              <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">Trades</th>
              <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">Win%</th>
              <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">PF</th>
              <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">Exp.</th>
              <th className="px-2 py-2 text-center text-[11px] font-medium uppercase tracking-wider text-tm">Ins.</th>
              <th className="px-2 py-2 text-center text-[11px] font-medium uppercase tracking-wider text-tm">Prop.</th>
              <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">Started</th>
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
