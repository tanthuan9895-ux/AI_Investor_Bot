"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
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
            onClick={() => evaluateMutation.mutate(undefined)}
            disabled={evaluateMutation.isPending}
          >
            {evaluateMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Evaluating...
              </>
            ) : (
              <>
                <ShieldCheck className="size-4" />
                Run Quality Gate
              </>
            )}
          </Button>
        }
      />

      {evaluateMutation.isSuccess && (
        <div className="rounded-md border border-success/20 bg-success/5 px-3 py-2">
          <p className="text-xs text-success">
            Quality gate evaluation completed. Gate ID:{" "}
            {evaluateMutation.data.gate_id} — Status:{" "}
            {evaluateMutation.data.overall_status}
          </p>
        </div>
      )}

      {evaluateMutation.isError && (
        <div className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2">
          <p className="text-xs text-danger">
            Failed to run quality gate evaluation. Please try again.
          </p>
        </div>
      )}

      {/* Latest Report Panel */}
      <QualityGatePanel gateId={displayGateId} />

      {/* History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4" />
            Report History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          )}

          {isError && (
            <ErrorState
              title="Failed to load report history"
              onRetry={() => refetch()}
            />
          )}

          {!isLoading && !isError && reports.length === 0 && (
            <EmptyState
              icon={ShieldCheck}
              title="No reports yet"
              description="Run a quality gate evaluation to generate the first report."
            />
          )}

          {!isLoading && !isError && reports.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                      ID
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                      Version
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                      Overall
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                      System
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                      Trading
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                      Trades
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                      PF
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                      Max DD
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                      Decision
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                      Created
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr
                      key={r.id}
                      className={`border-b border-border/50 hover:bg-muted/30 cursor-pointer transition-colors ${
                        displayGateId === r.id ? "bg-muted/40" : ""
                      }`}
                      onClick={() => setSelectedGateId(r.id)}
                    >
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {r.id}
                      </td>
                      <td className="px-3 py-2 text-xs font-medium">
                        v{r.strategy_version}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge
                          status={r.overall_status}
                          size="sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge
                          status={r.system_status}
                          size="sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge
                          status={r.trading_status}
                          size="sm"
                        />
                      </td>
                      <td className="px-3 py-2 text-xs tabular-nums text-right">
                        {formatNumber(r.trading_metrics.closed_trades)}
                      </td>
                      <td className="px-3 py-2 text-xs tabular-nums text-right">
                        {r.trading_metrics.profit_factor !== null
                          ? r.trading_metrics.profit_factor.toFixed(2)
                          : "--"}
                      </td>
                      <td className="px-3 py-2 text-xs tabular-nums text-right">
                        {r.trading_metrics.max_drawdown_pct !== null
                          ? formatPercent(
                              -Math.abs(
                                r.trading_metrics.max_drawdown_pct,
                              ),
                            )
                          : "--"}
                      </td>
                      <td className="px-3 py-2">
                        {r.review?.decision ? (
                          <StatusBadge
                            status={r.review.decision}
                            size="sm"
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {formatRelativeTime(r.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
