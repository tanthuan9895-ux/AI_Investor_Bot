"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { QualityGatePanel } from "@/features/strategies/components/quality-gate-panel";
import {
  useGateReports,
  useEvaluateQualityGate,
} from "@/features/strategies/hooks/use-strategies";
import { formatRelativeTime, formatPercent, formatNumber } from "@/lib/formatters";
import { ShieldCheck, Loader2, History } from "lucide-react";
import { cn } from "@/lib/utils";

export default function QualityGatePage() {
  const { data: reportsData, isLoading, isError, refetch } = useGateReports(10);
  const evaluateMutation = useEvaluateQualityGate();
  const [selectedGateId, setSelectedGateId] = useState<number | null>(null);

  const reports = reportsData?.reports ?? [];
  const latestReport = reports[0] ?? null;
  const displayGateId = selectedGateId ?? latestReport?.id ?? null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Quality Gate"
        subtitle="PASS / FAIL / INCONCLUSIVE strategy evaluation"
        actions={
          <Button
            size="sm"
            className="h-7 text-[13px]"
            onClick={() => evaluateMutation.mutate(undefined)}
            disabled={evaluateMutation.isPending}
          >
            {evaluateMutation.isPending ? (
              <><Loader2 className="size-3 animate-spin" /> Evaluating...</>
            ) : (
              <><ShieldCheck className="size-3" /> Run Quality Gate</>
            )}
          </Button>
        }
      />

      {evaluateMutation.isSuccess && (
        <div className="rounded-lg border border-[var(--profit)]/20 bg-[var(--profit-muted)] px-4 py-2.5">
          <p className="text-[11px] text-[var(--profit)]">
            Evaluation completed. Gate ID: {evaluateMutation.data.gate_id} &mdash; Status: {evaluateMutation.data.overall_status}
          </p>
        </div>
      )}

      {evaluateMutation.isError && (
        <div className="rounded-lg border border-[var(--loss)]/20 bg-[var(--loss-muted)] px-4 py-2.5">
          <p className="text-[11px] text-[var(--loss)]">Failed to run quality gate evaluation.</p>
        </div>
      )}

      <QualityGatePanel gateId={displayGateId} />

      {/* History Table */}
      <div className="glass-panel p-5">
        <div className="flex items-center gap-2 mb-4">
          <History className="size-3.5 text-[var(--text-muted)]" />
          <span className="label-text">Report History</span>
        </div>

        {isLoading && (
          <div className="space-y-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        )}

        {isError && <ErrorState title="Failed to load report history" onRetry={() => refetch()} />}

        {!isLoading && !isError && reports.length === 0 && (
          <EmptyState icon={ShieldCheck} title="No reports yet" description="Run a quality gate evaluation to generate the first report." />
        )}

        {!isLoading && !isError && reports.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="bg-[var(--bg-elevated)]/50 h-11">
                  {["ID", "Ver.", "Overall", "System", "Trading", "Trades", "PF", "Max DD", "Decision", "Created"].map((h, i) => (
                    <th
                      key={h}
                      className={cn(
                        "px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]",
                        i >= 5 && i <= 7 ? "text-right" : "text-left",
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr
                    key={r.id}
                    className={cn(
                      "border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--glass-highlight)] cursor-pointer transition-colors h-12",
                      displayGateId === r.id ? "bg-[var(--glass-highlight)]" : "",
                    )}
                    onClick={() => setSelectedGateId(r.id)}
                  >
                    <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)]">{r.id}</td>
                    <td className="px-3 py-0 font-mono text-[13px] font-medium text-[var(--text-primary)]">v{r.strategy_version}</td>
                    <td className="px-3 py-0"><StatusBadge status={r.overall_status} size="sm" /></td>
                    <td className="px-3 py-0"><StatusBadge status={r.system_status} size="sm" /></td>
                    <td className="px-3 py-0"><StatusBadge status={r.trading_status} size="sm" /></td>
                    <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{formatNumber(r.trading_metrics.closed_trades)}</td>
                    <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{r.trading_metrics.profit_factor !== null ? r.trading_metrics.profit_factor.toFixed(2) : "--"}</td>
                    <td className="px-3 py-0 font-mono text-[13px] text-[var(--text-primary)] text-right">{r.trading_metrics.max_drawdown_pct !== null ? formatPercent(-Math.abs(r.trading_metrics.max_drawdown_pct)) : "--"}</td>
                    <td className="px-3 py-0">
                      {r.review?.decision ? (
                        <StatusBadge status={r.review.decision} size="sm" />
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">Pending</span>
                      )}
                    </td>
                    <td className="px-3 py-0 text-[11px] text-[var(--text-muted)]">{formatRelativeTime(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
