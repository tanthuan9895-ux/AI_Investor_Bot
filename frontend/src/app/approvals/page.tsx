"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "cn";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApprovalDialog } from "@/features/signals/components/approval-dialog";
import { RejectDialog } from "@/features/signals/components/reject-dialog";
import { usePendingSignals } from "@/features/signals/hooks/use-signals";
import {
  formatCurrency,
  formatPrice,
  formatRR,
  formatRelativeTime,
} from "@/lib/formatters";
import { CheckCircle2, XCircle, ShieldCheck } from "lucide-react";
import type { Signal } from "@/types";

function scoreColor(score: number): string {
  if (score >= 80) return "bg-success/15 text-success";
  if (score >= 60) return "bg-primary/15 text-primary";
  if (score >= 40) return "bg-warning/15 text-warning";
  return "bg-danger/15 text-danger";
}

export default function ApprovalsPage() {
  const { data, isLoading, isError, error, refetch } = usePendingSignals();
  const [selectedSignal, setSelectedSignal] = useState<Signal | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  // Filter to only actionable proposals
  const pendingProposals =
    data?.signals.filter(
      (s) =>
        s.approval_status === "PENDING" &&
        (s.status === "TRADE_PROPOSAL" || s.status === "STRONG_PROPOSAL"),
    ) ?? [];

  function handleApprove(signal: Signal) {
    setSelectedSignal(signal);
    setApproveOpen(true);
  }

  function handleReject(signal: Signal) {
    setSelectedSignal(signal);
    setRejectOpen(true);
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Approval Queue"
          subtitle="Pending trade proposals requiring review"
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Approval Queue"
        subtitle="Pending trade proposals requiring review"
      />

      {isError ? (
        <ErrorState
          message={error?.message ?? "Failed to load pending signals"}
          onRetry={() => refetch()}
        />
      ) : pendingProposals.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No pending approvals"
          description="All trade proposals have been reviewed. New proposals will appear here automatically."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pendingProposals.map((signal) => (
            <Card key={signal.signal_uid} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col gap-3">
                {/* Header */}
                <div className="flex items-center justify-between">
                  <Link
                    href={`/signals/${signal.signal_uid}`}
                    className="font-semibold text-foreground hover:underline"
                  >
                    {signal.symbol}
                  </Link>
                  <span
                    className={cn(
                      "font-semibold text-sm",
                      signal.direction === "LONG"
                        ? "text-success"
                        : "text-danger",
                    )}
                  >
                    {signal.direction}
                  </span>
                </div>

                {/* Score + Age */}
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                      scoreColor(signal.score_total),
                    )}
                  >
                    Score: {signal.score_total}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatRelativeTime(signal.created_at)}
                  </span>
                </div>

                {/* Key metrics */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Entry</p>
                    <p className="font-medium tabular-nums">
                      {formatPrice(signal.entry_price)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Risk</p>
                    <p className="font-medium tabular-nums text-danger">
                      {formatCurrency(signal.risk_usdt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">R:R</p>
                    <p className="font-medium tabular-nums">
                      {formatRR(signal.planned_rr)}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-auto flex gap-2 pt-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => handleApprove(signal)}
                  >
                    <CheckCircle2 className="size-3.5" />
                    Approve
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleReject(signal)}
                  >
                    <XCircle className="size-3.5" />
                    Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Dialogs */}
      {selectedSignal && (
        <>
          <ApprovalDialog
            signal={selectedSignal}
            open={approveOpen}
            onOpenChange={setApproveOpen}
            onSuccess={() => {
              setSelectedSignal(null);
              refetch();
            }}
          />
          <RejectDialog
            signal={selectedSignal}
            open={rejectOpen}
            onOpenChange={setRejectOpen}
            onSuccess={() => {
              setSelectedSignal(null);
              refetch();
            }}
          />
        </>
      )}
    </div>
  );
}
