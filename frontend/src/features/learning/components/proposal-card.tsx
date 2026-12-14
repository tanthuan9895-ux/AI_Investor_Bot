"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Info,
  XCircle,
} from "lucide-react";
import { cn } from "cn";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/common/status-badge";
import { formatNumber, formatDateTime } from "@/lib/formatters";
import { useApproveProposal, useRejectProposal } from "../hooks/use-learning";
import type { StrategyProposal } from "@/types";

const CHANGE_TYPE_COLORS: Record<string, { bg: string; text: string }> = {
  FILTER: { bg: "bg-blue-500/10", text: "text-blue-500" },
  THRESHOLD: { bg: "bg-amber-500/10", text: "text-amber-500" },
  WEIGHT: { bg: "bg-purple-500/10", text: "text-purple-500" },
  PARAMETER: { bg: "bg-teal-500/10", text: "text-teal-500" },
  NEW_RULE: { bg: "bg-green-500/10", text: "text-green-500" },
};

const STATUS_STYLES: Record<string, { bg: string; text: string }> = {
  PENDING: { bg: "bg-warning/10", text: "text-warning" },
  TESTING: { bg: "bg-blue-500/10", text: "text-blue-500" },
  APPROVED: { bg: "bg-success/10", text: "text-success" },
  REJECTED: { bg: "bg-danger/10", text: "text-danger" },
  PROMOTED: { bg: "bg-green-600/10", text: "text-green-600" },
  DISCARDED: { bg: "bg-muted", text: "text-muted-foreground" },
};

function ChangeTypeBadge({ type }: { type: string }) {
  const upper = type.toUpperCase();
  const style = CHANGE_TYPE_COLORS[upper] ?? { bg: "bg-muted", text: "text-muted-foreground" };
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-medium",
        style.bg,
        style.text,
      )}
    >
      {upper.replace(/_/g, " ")}
    </span>
  );
}

function ProposalStatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const style = STATUS_STYLES[upper] ?? { bg: "bg-muted", text: "text-muted-foreground" };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        style.bg,
        style.text,
      )}
    >
      <span className={cn("size-2 rounded-full", style.text.replace("text-", "bg-"))} />
      {upper}
    </span>
  );
}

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
      <div className="w-full max-w-sm rounded-xl bg-popover p-4 ring-1 ring-foreground/10">
        <h3 className="text-base font-medium">Approve for Testing</h3>

        {/* Critical warning */}
        <div className="mt-3 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <p className="text-xs leading-relaxed text-warning">
            Approving a proposal starts shadow testing. It does <strong>NOT</strong> deploy
            to the active strategy. The proposal will be evaluated in a sandboxed
            environment before any promotion decision.
          </p>
        </div>

        <div className="mt-3">
          <label htmlFor="approve-note" className="text-xs text-muted-foreground">
            Note (optional)
          </label>
          <Input
            id="approve-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for approval..."
            className="mt-1"
          />
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={approveMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleApprove}
            disabled={approveMutation.isPending}
          >
            <FlaskConical className="size-3.5" />
            {approveMutation.isPending ? "Approving..." : "Approve for Testing"}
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
      <div className="w-full max-w-sm rounded-xl bg-popover p-4 ring-1 ring-foreground/10">
        <h3 className="text-base font-medium">Reject Proposal</h3>
        <div className="mt-3">
          <label htmlFor="reject-note" className="text-xs text-muted-foreground">
            Note (optional)
          </label>
          <Input
            id="reject-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for rejection..."
            className="mt-1"
          />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={rejectMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleReject}
            disabled={rejectMutation.isPending}
          >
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

  return (
    <>
      <Card className="flex flex-col">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <ProposalStatusBadge status={proposal.status} />
            <ChangeTypeBadge type={proposal.change_type} />
          </div>
          <CardTitle className="mt-1 text-sm leading-snug">
            {proposal.title}
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col gap-3">
          {/* Description -- the factual proposal */}
          <p className="text-sm leading-relaxed text-foreground/80">
            {proposal.description}
          </p>

          {/* Rationale -- this is a hypothesis, visually distinct */}
          <div className="rounded-md border border-border/50 bg-muted/30 px-3 py-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
              Rationale (Hypothesis)
            </p>
            <p className="text-sm leading-relaxed text-foreground/70">
              {proposal.rationale}
            </p>
          </div>

          {/* Proposed change */}
          {proposal.proposed_change && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                Proposed Change
              </p>
              <pre className="max-h-32 overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {proposal.proposed_change}
              </pre>
            </div>
          )}

          {/* Sample size */}
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Based on n={formatNumber(proposal.sample_size)} observations</span>
          </div>

          {/* Review info if already reviewed */}
          {isReviewed && (
            <div className="rounded-md border border-border/50 bg-muted/20 px-3 py-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {proposal.status.toUpperCase() === "APPROVED" ||
                proposal.status.toUpperCase() === "TESTING" ? (
                  <CheckCircle2 className="size-3.5 text-success" />
                ) : (
                  <XCircle className="size-3.5 text-danger" />
                )}
                <span>
                  Reviewed by <strong>{proposal.reviewed_by}</strong>
                </span>
                {proposal.reviewed_at && (
                  <span>on {formatDateTime(proposal.reviewed_at)}</span>
                )}
              </div>
              {proposal.review_note && (
                <p className="mt-1 text-xs text-muted-foreground">
                  &ldquo;{proposal.review_note}&rdquo;
                </p>
              )}
            </div>
          )}
        </CardContent>

        {/* Action buttons for PENDING proposals */}
        {isPending && (
          <CardFooter>
            <div className="flex w-full flex-col gap-2">
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => setShowApprove(true)}
                >
                  <FlaskConical className="size-3.5" />
                  Approve for Testing
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  className="flex-1"
                  onClick={() => setShowReject(true)}
                >
                  <XCircle className="size-3.5" />
                  Reject
                </Button>
              </div>
              <p className="flex items-start gap-1.5 text-[0.6875rem] leading-tight text-muted-foreground">
                <Info className="mt-0.5 size-3 shrink-0" />
                Approving starts shadow testing only. It does NOT deploy to the
                active strategy. No live trades will be affected.
              </p>
            </div>
          </CardFooter>
        )}
      </Card>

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
