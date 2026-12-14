"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/common/error-state";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SignalScoreBreakdown } from "@/features/signals/components/signal-score-breakdown";
import { TradeRiskSummary } from "@/features/signals/components/trade-risk-summary";
import { ApprovalDialog } from "@/features/signals/components/approval-dialog";
import { RejectDialog } from "@/features/signals/components/reject-dialog";
import { useSignalDetail } from "@/features/signals/hooks/use-signals";
import { formatDateTime } from "@/lib/formatters";
import { CheckCircle2, XCircle } from "lucide-react";

function isActionable(signal: { approval_status: string; status: string }): boolean {
  return (
    signal.approval_status === "PENDING" &&
    (signal.status === "TRADE_PROPOSAL" || signal.status === "STRONG_PROPOSAL")
  );
}

export default function SignalDetailPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const { data: signal, isLoading, isError, error, refetch } = useSignalDetail(id);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (isError || !signal) {
    return (
      <ErrorState
        message={error?.message ?? "Failed to load signal details"}
        onRetry={() => refetch()}
      />
    );
  }

  const actionable = isActionable(signal);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`${signal.symbol} ${signal.direction}`}
        subtitle={signal.signal_uid}
        actions={<StatusBadge status={signal.status} />}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Left column */}
        <div className="flex flex-col gap-5">
          <SignalScoreBreakdown
            score_total={signal.score_total}
            score_trend={signal.score_trend}
            score_pullback={signal.score_pullback}
            score_momentum={signal.score_momentum}
            score_volume={signal.score_volume}
            score_rr={signal.score_rr}
          />

          {signal.setup_description && (
            <div className="glass-panel p-6 space-y-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Setup Description
              </span>
              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                {signal.setup_description}
              </p>
            </div>
          )}

          {signal.trend_1d && (
            <div className="glass-panel p-6 space-y-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Trend Context (1D)
              </span>
              <p className="text-[13px] text-[var(--text-secondary)]">
                {signal.trend_1d}
              </p>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-5">
          <TradeRiskSummary signal={signal} />

          {/* Approval Actions */}
          {actionable && (
            <div className="glass-panel p-6 space-y-3">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Actions
              </span>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setApproveOpen(true)}>
                  <CheckCircle2 className="size-3.5" />
                  Approve
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setRejectOpen(true)}
                >
                  <XCircle className="size-3.5" />
                  Reject
                </Button>
              </div>
            </div>
          )}

          {/* Approved info */}
          {signal.approval_status === "APPROVED" && (
            <div className="glass-panel border-[var(--profit)]/20 bg-[var(--profit-muted)] p-4 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-[var(--profit)]" />
                <span className="text-[13px] font-medium text-[var(--profit)]">
                  Approved
                </span>
              </div>
              {signal.approved_at && (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Approved at {formatDateTime(signal.approved_at)}
                </p>
              )}
            </div>
          )}

          {/* Rejected info */}
          {signal.approval_status === "REJECTED" && (
            <div className="glass-panel border-[var(--loss)]/20 bg-[var(--loss-muted)] p-4 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <XCircle className="size-3.5 text-[var(--loss)]" />
                <span className="text-[13px] font-medium text-[var(--loss)]">
                  Rejected
                </span>
              </div>
              {signal.rejection_reason && (
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {signal.rejection_reason}
                </p>
              )}
            </div>
          )}

          {/* Timestamps */}
          <div className="glass-panel p-6 space-y-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Timestamps
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] uppercase tracking-wide text-[var(--text-tertiary)]">
                  Created
                </span>
                <p className="font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                  {formatDateTime(signal.created_at)}
                </p>
              </div>
              <div>
                <span className="text-[11px] uppercase tracking-wide text-[var(--text-tertiary)]">
                  Expires
                </span>
                <p className="font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                  {formatDateTime(signal.expires_at)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <ApprovalDialog
        signal={signal}
        open={approveOpen}
        onOpenChange={setApproveOpen}
        onSuccess={() => refetch()}
      />
      <RejectDialog
        signal={signal}
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
