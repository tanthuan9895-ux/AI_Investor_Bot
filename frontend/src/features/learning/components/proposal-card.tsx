"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  XCircle,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber, formatDateTime } from "@/lib/formatters";
import { useApproveProposal, useRejectProposal } from "../hooks/use-learning";
import type { StrategyProposal } from "@/types";

const CHANGE_TYPE_COLORS: Record<string, string> = {
  FILTER: "text-blue-400",
  THRESHOLD: "text-amber-400",
  WEIGHT: "text-purple-400",
  PARAMETER: "text-teal-400",
  NEW_RULE: "text-green-400",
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
      <div className="w-full max-w-sm rounded-md bg-popover p-4 ring-1 ring-foreground/10">
        <h3 className="text-body-sm font-medium">Approve for Testing</h3>

        <div className="mt-2 flex items-start gap-2 rounded-sm border border-warning/30 bg-warning/5 px-2 py-1.5">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <p className="text-metadata leading-relaxed text-warning">
            Approving starts shadow testing. It does <strong>NOT</strong> deploy
            to the active strategy.
          </p>
        </div>

        <div className="mt-2">
          <label htmlFor="approve-note" className="text-metadata text-muted-foreground">
            Note (optional)
          </label>
          <Input
            id="approve-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for approval..."
            className="mt-1 h-7 text-caption"
          />
        </div>

        <div className="mt-3 flex justify-end gap-2">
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
      <div className="w-full max-w-sm rounded-md bg-popover p-4 ring-1 ring-foreground/10">
        <h3 className="text-body-sm font-medium">Reject Proposal</h3>
        <div className="mt-2">
          <label htmlFor="reject-note" className="text-metadata text-muted-foreground">
            Note (optional)
          </label>
          <Input
            id="reject-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for rejection..."
            className="mt-1 h-7 text-caption"
          />
        </div>
        <div className="mt-3 flex justify-end gap-2">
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
  const changeTypeColor = CHANGE_TYPE_COLORS[proposal.change_type.toUpperCase()] ?? "text-muted-foreground";
  const statusUpper = proposal.status.toUpperCase();

  return (
    <>
      <div className="flex flex-col rounded-md border border-border bg-card border-l-2 border-l-ai">
        <div className="flex flex-1 flex-col gap-1.5 p-3">
          {/* Status + change type badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn(
              "text-metadata font-medium uppercase tracking-wider",
              statusUpper === "PENDING" ? "text-warning" :
              statusUpper === "TESTING" ? "text-primary" :
              statusUpper === "APPROVED" ? "text-success" :
              statusUpper === "REJECTED" ? "text-danger" :
              statusUpper === "PROMOTED" ? "text-green-400" :
              "text-muted-foreground"
            )}>
              {statusUpper}
            </span>
            <span className={cn("text-metadata font-medium uppercase tracking-wider", changeTypeColor)}>
              {proposal.change_type.toUpperCase().replace(/_/g, " ")}
            </span>
          </div>

          {/* Title */}
          <h3 className="text-body-sm font-medium leading-snug">{proposal.title}</h3>

          {/* Description */}
          <p className="text-caption text-muted-foreground leading-relaxed">{proposal.description}</p>

          {/* Rationale */}
          <div className="rounded-sm border border-border/50 bg-muted/20 px-2 py-1.5">
            <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Rationale</span>
            <p className="text-caption text-foreground/70 leading-relaxed mt-0.5">{proposal.rationale}</p>
          </div>

          {/* Proposed change */}
          {proposal.proposed_change && (
            <div>
              <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Proposed Change</span>
              <pre className="mt-0.5 max-h-28 overflow-auto rounded-sm border border-border/50 bg-muted/30 p-2 font-mono text-metadata leading-relaxed whitespace-pre-wrap text-foreground/80">
                {proposal.proposed_change}
              </pre>
            </div>
          )}

          {/* Sample size */}
          <span className="font-data text-metadata text-muted-foreground">
            n={formatNumber(proposal.sample_size)}
          </span>

          {/* Review info */}
          {isReviewed && (
            <div className="rounded-sm border border-border/50 bg-muted/20 px-2 py-1.5 flex items-center gap-2 text-metadata text-muted-foreground">
              {statusUpper === "APPROVED" || statusUpper === "TESTING" ? (
                <CheckCircle2 className="size-3 text-success" />
              ) : (
                <XCircle className="size-3 text-danger" />
              )}
              <span>
                Reviewed by <strong>{proposal.reviewed_by}</strong>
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
          <div className="border-t border-border/30 px-3 py-2 flex flex-col gap-1.5">
            <div className="flex gap-2">
              <Button size="sm" className="flex-1 h-7 text-caption" onClick={() => setShowApprove(true)}>
                <FlaskConical className="size-3" />
                Approve
              </Button>
              <Button variant="destructive" size="sm" className="flex-1 h-7 text-caption" onClick={() => setShowReject(true)}>
                <XCircle className="size-3" />
                Reject
              </Button>
            </div>
            <p className="text-metadata text-muted-foreground italic">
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
