"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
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
  if (score >= 80) return "text-positive";
  if (score >= 60) return "text-primary";
  if (score >= 40) return "text-caution";
  return "text-negative";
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
      <div className="flex flex-col gap-5">
        <PageHeader
          title="Approval Queue"
          subtitle="Pending trade proposals requiring review"
        />
        <div className="space-y-px">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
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
        <div className="overflow-x-auto rounded-lg border border-subtle bg-surface-1 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-surface-2/50">
                <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
                  Symbol
                </th>
                <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
                  Direction
                </th>
                <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                  Score
                </th>
                <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                  Entry
                </th>
                <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                  Risk
                </th>
                <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                  R:R
                </th>
                <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
                  Age
                </th>
                <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {pendingProposals.map((signal) => (
                <tr
                  key={signal.signal_uid}
                  className="h-11 border-b border-subtle last:border-0 transition-colors hover:bg-surface-2/30"
                >
                  <td className="px-4">
                    <Link
                      href={`/signals/${signal.signal_uid}`}
                      className="font-mono text-[13px] font-medium text-primary hover:underline"
                    >
                      {signal.symbol}
                    </Link>
                  </td>
                  <td className="px-4">
                    <span
                      className={cn(
                        "font-mono text-[13px] font-semibold",
                        signal.direction === "LONG"
                          ? "text-positive"
                          : "text-negative",
                      )}
                    >
                      {signal.direction}
                    </span>
                  </td>
                  <td className="px-4 text-right">
                    <span
                      className={cn(
                        "font-mono text-[13px] font-medium tabular-nums",
                        scoreColor(signal.score_total),
                      )}
                    >
                      {signal.score_total}
                    </span>
                  </td>
                  <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                    {formatPrice(signal.entry_price)}
                  </td>
                  <td className="px-4 text-right font-mono text-[13px] tabular-nums text-negative">
                    {formatCurrency(signal.risk_usdt)}
                  </td>
                  <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                    {formatRR(signal.planned_rr)}
                  </td>
                  <td className="px-4 font-mono text-[12px] text-tt">
                    {formatRelativeTime(signal.created_at)}
                  </td>
                  <td className="px-4 text-right">
                    <div className="inline-flex gap-1.5">
                      <Button
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => handleApprove(signal)}
                      >
                        <CheckCircle2 className="size-3" />
                        Approve
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => handleReject(signal)}
                      >
                        <XCircle className="size-3" />
                        Reject
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
