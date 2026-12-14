"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/common/error-state";
import { StatusBadge } from "@/components/common/status-badge";
import { Card, CardContent } from "@/components/ui/card";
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
      <div className="flex flex-col gap-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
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
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${signal.symbol} ${signal.direction}`}
        subtitle={signal.signal_uid}
        actions={<StatusBadge status={signal.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left column */}
        <div className="flex flex-col gap-6">
          <SignalScoreBreakdown
            score_total={signal.score_total}
            score_trend={signal.score_trend}
            score_pullback={signal.score_pullback}
            score_momentum={signal.score_momentum}
            score_volume={signal.score_volume}
            score_rr={signal.score_rr}
          />

          {signal.setup_description && (
            <Card>
              <CardContent className="space-y-2">
                <h3 className="text-sm font-semibold">Setup Description</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {signal.setup_description}
                </p>
              </CardContent>
            </Card>
          )}

          {signal.trend_1d && (
            <Card>
              <CardContent className="space-y-2">
                <h3 className="text-sm font-semibold">Trend Context (1D)</h3>
                <p className="text-sm text-muted-foreground">
                  {signal.trend_1d}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-6">
          <TradeRiskSummary signal={signal} />

          {/* Approval Actions */}
          {actionable && (
            <Card>
              <CardContent className="space-y-3">
                <h3 className="text-sm font-semibold">Actions</h3>
                <div className="flex gap-2">
                  <Button onClick={() => setApproveOpen(true)}>
                    <CheckCircle2 className="size-4" />
                    Approve
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => setRejectOpen(true)}
                  >
                    <XCircle className="size-4" />
                    Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Approved info */}
          {signal.approval_status === "APPROVED" && (
            <Card>
              <CardContent className="space-y-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success" />
                  <h3 className="text-sm font-semibold text-success">
                    Approved
                  </h3>
                </div>
                {signal.approved_at && (
                  <p className="text-xs text-muted-foreground">
                    Approved at {formatDateTime(signal.approved_at)}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Rejected info */}
          {signal.approval_status === "REJECTED" && (
            <Card>
              <CardContent className="space-y-2">
                <div className="flex items-center gap-2">
                  <XCircle className="size-4 text-danger" />
                  <h3 className="text-sm font-semibold text-danger">
                    Rejected
                  </h3>
                </div>
                {signal.rejection_reason && (
                  <p className="text-sm text-muted-foreground">
                    {signal.rejection_reason}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Timestamps */}
          <Card>
            <CardContent className="space-y-2">
              <h3 className="text-sm font-semibold">Timestamps</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-muted-foreground">Created</p>
                  <p className="font-medium">
                    {formatDateTime(signal.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Expires</p>
                  <p className="font-medium">
                    {formatDateTime(signal.expires_at)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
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
