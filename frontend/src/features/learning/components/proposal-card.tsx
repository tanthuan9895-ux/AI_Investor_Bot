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
  FILTER: "text-primary",
  THRESHOLD: "text-caution",
  WEIGHT: "text-ai",
  PARAMETER: "text-positive",
  NEW_RULE: "text-positive",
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
      <div className="w-full max-w-sm rounded-lg bg-surface-1 p-5 border border-default shadow-lg">
        <h3 className="text-[14px] font-medium text-tp">Approve for Testing</h3>

        <div className="mt-3 flex items-start gap-2 rounded-md border border-caution/30 bg-caution-muted px-3 py-2">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-caution" />
          <p className="text-[12px] leading-relaxed text-caution">
            Approving starts shadow testing. It does <strong>NOT</strong> deploy
            to the active strategy.
          </p>
        </div>

        <div className="mt-3">
          <label htmlFor="approve-note" className="text-[11px] text-tm">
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
      <div className="w-full max-w-sm rounded-lg bg-surface-1 p-5 border border-default shadow-lg">
        <h3 className="text-[14px] font-medium text-tp">Reject Proposal</h3>
        <div className="mt-3">
          <label htmlFor="reject-note" className="text-[11px] text-tm">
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
  const changeTypeColor = CHANGE_TYPE_COLORS[proposal.change_type.toUpperCase()] ?? "text-tm";
  const statusUpper = proposal.status.toUpperCase();

  return (
    <>
      <div className="flex flex-col rounded-lg bg-surface-1 border-l-2 border-l-ai">
        <div className="flex flex-1 flex-col gap-2 p-4">
          {/* Status + change type badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn(
              "text-[11px] font-medium uppercase tracking-wider",
              statusUpper === "PENDING" ? "text-caution" :
              statusUpper === "TESTING" ? "text-primary" :
              statusUpper === "APPROVED" ? "text-positive" :
              statusUpper === "REJECTED" ? "text-negative" :
              statusUpper === "PROMOTED" ? "text-positive" :
              "text-tm"
            )}>
              {statusUpper}
            </span>
            <span className={cn("text-[11px] font-medium uppercase tracking-wider", changeTypeColor)}>
              {proposal.change_type.toUpperCase().replace(/_/g, " ")}
            </span>
          </div>

          {/* Title */}
          <h3 className="text-[14px] font-medium text-tp leading-snug">{proposal.title}</h3>

          {/* Description */}
          <p className="text-[13px] text-ts leading-relaxed">{proposal.description}</p>

          {/* Rationale */}
          <div className="rounded-md bg-surface-ground border border-subtle p-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Rationale</span>
            <p className="text-[13px] text-tt leading-relaxed mt-1">{proposal.rationale}</p>
          </div>

          {/* Proposed change */}
          {proposal.proposed_change && (
            <div>
              <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Proposed Change</span>
              <pre className="mt-1 max-h-28 overflow-auto rounded-md bg-surface-ground border border-subtle p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-tt">
                {proposal.proposed_change}
              </pre>
            </div>
          )}

          {/* Sample size */}
          <span className="font-mono text-[11px] text-tm">
            n={formatNumber(proposal.sample_size)}
          </span>

          {/* Review info */}
          {isReviewed && (
            <div className="rounded-md bg-surface-ground border border-subtle px-3 py-2 flex items-center gap-2 text-[11px] text-tm">
              {statusUpper === "APPROVED" || statusUpper === "TESTING" ? (
                <CheckCircle2 className="size-3 text-positive" />
              ) : (
                <XCircle className="size-3 text-negative" />
              )}
              <span>
                Reviewed by <strong className="text-tp">{proposal.reviewed_by}</strong>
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
          <div className="border-t border-subtle/50 px-4 py-3 flex flex-col gap-2">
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
            <p className="text-[11px] text-tm italic">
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
