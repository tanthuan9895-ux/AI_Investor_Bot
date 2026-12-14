"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber, formatDateTime } from "@/lib/formatters";
import { useApproveProposal, useRejectProposal } from "../hooks/use-learning";
import type { StrategyProposal } from "@/types";

const CHANGE_TYPE_COLORS: Record<string, string> = {
  FILTER: "text-[var(--accent-blue)]",
  THRESHOLD: "text-[var(--caution)]",
  WEIGHT: "text-[var(--accent-violet)]",
  PARAMETER: "text-[var(--profit)]",
  NEW_RULE: "text-[var(--profit)]",
};

function ApproveDialog({
  proposalId,
  onClose,
}: {
  proposalId: number;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const approveMutation = useApproveProposal();

  function handleApprove() {
    approveMutation.mutate(
      {
        id: proposalId,
        body: { reviewed_by: "user", note: note || undefined },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="glass-panel-strong w-full max-w-sm p-5">
        <h3 className="text-[14px] font-medium text-[var(--text-primary)]">Approve for Testing</h3>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--caution)]/30 bg-[var(--caution-muted)] px-3 py-2">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[var(--caution)]" />
          <p className="text-[12px] leading-relaxed text-[var(--caution)]">
            Approving starts shadow testing. It does <strong>NOT</strong> deploy
            to the active strategy.
          </p>
        </div>

        <div className="mt-3">
          <label htmlFor="approve-note" className="label-text">
            Note (optional)
          </label>
          <Input
            id="approve-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for approval..."
            className="mt-1 h-7 text-[13px]"
          />
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={approveMutation.isPending}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleApprove} disabled={approveMutation.isPending}>
            <FlaskConical className="size-3" />
            {approveMutation.isPending ? "Approving..." : "Approve"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RejectDialog({
  proposalId,
  onClose,
}: {
  proposalId: number;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const rejectMutation = useRejectProposal();

  function handleReject() {
    rejectMutation.mutate(
      {
        id: proposalId,
        body: { reviewed_by: "user", note: note || undefined },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="glass-panel-strong w-full max-w-sm p-5">
        <h3 className="text-[14px] font-medium text-[var(--text-primary)]">Reject Proposal</h3>
        <div className="mt-3">
          <label htmlFor="reject-note" className="label-text">
            Note (optional)
          </label>
          <Input
            id="reject-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for rejection..."
            className="mt-1 h-7 text-[13px]"
          />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={rejectMutation.isPending}>
            Cancel
          </Button>
          <Button variant="destructive" size="sm" onClick={handleReject} disabled={rejectMutation.isPending}>
            {rejectMutation.isPending ? "Rejecting..." : "Reject"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ProposalCard({ proposal }: { proposal: StrategyProposal }) {
  const [showApprove, setShowApprove] = useState(false);
  const [showReject, setShowReject] = useState(false);

  const isPending = proposal.status.toUpperCase() === "PENDING";
  const isReviewed = proposal.reviewed_by !== null;
  const changeTypeColor = CHANGE_TYPE_COLORS[proposal.change_type.toUpperCase()] ?? "text-[var(--text-muted)]";
  const statusUpper = proposal.status.toUpperCase();

  return (
    <>
      <div className="glass-panel flex flex-col border-l-2 border-l-[var(--accent-violet)]">
        <div className="flex flex-1 flex-col gap-2.5 p-5">
          {/* Status + change type badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn(
              "text-[11px] font-medium uppercase tracking-wider",
              statusUpper === "PENDING" ? "text-[var(--caution)]" :
              statusUpper === "TESTING" ? "text-[var(--accent-violet)]" :
              statusUpper === "APPROVED" ? "text-[var(--profit)]" :
              statusUpper === "REJECTED" ? "text-[var(--loss)]" :
              statusUpper === "PROMOTED" ? "text-[var(--profit)]" :
              "text-[var(--text-muted)]"
            )}>
              {statusUpper}
            </span>
            <span className={cn("text-[11px] font-medium uppercase tracking-wider", changeTypeColor)}>
              {proposal.change_type.toUpperCase().replace(/_/g, " ")}
            </span>
          </div>

          {/* Title */}
          <h3 className="text-[14px] font-medium text-[var(--text-primary)] leading-snug">{proposal.title}</h3>

          {/* Description */}
          <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{proposal.description}</p>

          {/* Rationale */}
          <div className="rounded-lg bg-[var(--bg-deepest)] border border-[var(--border-subtle)] p-4">
            <span className="label-text">Rationale</span>
            <p className="text-[13px] text-[var(--text-tertiary)] leading-relaxed mt-1">{proposal.rationale}</p>
          </div>

          {/* Proposed change */}
          {proposal.proposed_change && (
            <div>
              <span className="label-text">Proposed Change</span>
              <pre className="mt-1.5 max-h-28 overflow-auto rounded-lg bg-[var(--bg-deepest)] border border-[var(--border-subtle)] p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[var(--text-tertiary)]">
                {proposal.proposed_change}
              </pre>
            </div>
          )}

          {/* Sample size */}
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            n={formatNumber(proposal.sample_size)}
          </span>

          {/* Review info */}
          {isReviewed && (
            <div className="rounded-lg bg-[var(--bg-deepest)] border border-[var(--border-subtle)] px-4 py-2.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              {statusUpper === "APPROVED" || statusUpper === "TESTING" ? (
                <CheckCircle2 className="size-3 text-[var(--profit)]" />
              ) : (
                <XCircle className="size-3 text-[var(--loss)]" />
              )}
              <span>
                Reviewed by <strong className="text-[var(--text-primary)]">{proposal.reviewed_by}</strong>
              </span>
              {proposal.reviewed_at && (
                <span>on {formatDateTime(proposal.reviewed_at)}</span>
              )}
              {proposal.review_note && (
                <span className="italic">&mdash; &ldquo;{proposal.review_note}&rdquo;</span>
              )}
            </div>
          )}
        </div>

        {/* Actions for PENDING */}
        {isPending && (
          <div className="border-t border-[var(--border-subtle)] px-5 py-3 flex flex-col gap-2">
            <div className="flex gap-2">
              <Button size="sm" className="flex-1 h-7 text-[13px]" onClick={() => setShowApprove(true)}>
                <FlaskConical className="size-3" />
                Approve
              </Button>
              <Button variant="destructive" size="sm" className="flex-1 h-7 text-[13px]" onClick={() => setShowReject(true)}>
                <XCircle className="size-3" />
                Reject
              </Button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] italic">
              Approve ≠ Deploy. Shadow testing only. No live trades affected.
            </p>
          </div>
        )}
      </div>

      {showApprove && (
        <ApproveDialog
          proposalId={proposal.id}
          onClose={() => setShowApprove(false)}
        />
      )}
      {showReject && (
        <RejectDialog
          proposalId={proposal.id}
          onClose={() => setShowReject(false)}
        />
      )}
    </>
  );
}
