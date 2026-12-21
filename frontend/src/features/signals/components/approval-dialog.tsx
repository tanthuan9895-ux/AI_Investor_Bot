"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { z } from "zod/v4";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useApproveSignal } from "../hooks/use-signals";
import { formatCurrency, formatPrice } from "@/lib/formatters";
import type { Signal } from "@/types";

const approvalSchema = z.object({
  note: z.string().optional(),
});

interface ApprovalDialogProps {
  signal: Signal;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function ApprovalDialog({
  signal,
  open,
  onOpenChange,
  onSuccess,
}: ApprovalDialogProps) {
  const [note, setNote] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [outcomeError, setOutcomeError] = useState<string | null>(null);
  const approveMutation = useApproveSignal();

  function handleSubmit() {
    const parsed = approvalSchema.safeParse({ note: note || undefined });
    if (!parsed.success) return;

    approveMutation.mutate(
      {
        signalUid: signal.signal_uid,
        body: {
          approved_by: "user",
          note: parsed.data.note,
        },
      },
      {
        onSuccess: (data) => {
          if (data.status !== "APPROVED_AND_EXECUTED") {
            // e.g. risk check rejected the trade — not a success
            setOutcomeError(
              data.status === "REJECTED"
                ? `Rejected by risk check: ${data.reason ?? "limit exceeded"}`
                : `Not executed (${data.status})`,
            );
            onSuccess?.();
            return;
          }
          setSuccessMessage("Paper trade approved successfully");
          setNote("");
          setTimeout(() => {
            setSuccessMessage(null);
            onOpenChange(false);
            onSuccess?.();
          }, 1500);
        },
      },
    );
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setNote("");
      setSuccessMessage(null);
      setOutcomeError(null);
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm gap-3 rounded-xl bg-[var(--glass-bg-strong)] backdrop-blur-xl border border-[var(--glass-border)]">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-body-sm font-medium text-[var(--text-primary)]">
            Confirm Paper Trade
          </DialogTitle>
          <DialogDescription className="text-caption text-[var(--text-secondary)]">
            Review and approve this signal for paper trading.
          </DialogDescription>
        </DialogHeader>

        {successMessage ? (
          <div className="rounded-lg border border-[var(--profit)]/20 bg-[var(--profit-muted)] px-3 py-2 text-center text-[12px] font-medium text-[var(--profit)]">
            {successMessage}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Paper trading warning */}
            <div className="rounded-lg border border-[var(--caution)]/20 bg-[var(--caution-muted)] p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--caution)]">
                Paper Trading
              </span>
              <span className="ml-2 text-[12px] text-[var(--text-secondary)]">
                Simulated trade. No real funds at risk.
              </span>
            </div>

            {/* Dense key-value summary */}
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-[var(--text-tertiary)]">
                  Symbol
                </span>
                <span className="font-mono text-[13px] font-medium text-[var(--text-primary)]">
                  {signal.symbol}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-[var(--text-tertiary)]">
                  Direction
                </span>
                <span
                  className={cn(
                    "font-mono text-[13px] font-semibold",
                    signal.direction === "LONG"
                      ? "text-[var(--profit)]"
                      : "text-[var(--loss)]",
                  )}
                >
                  {signal.direction}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-[var(--text-tertiary)]">
                  Entry
                </span>
                <span className="font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                  {formatPrice(signal.entry_price)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-[var(--text-tertiary)]">
                  Risk
                </span>
                <span className="font-mono text-[13px] tabular-nums text-[var(--loss)]">
                  {formatCurrency(signal.risk_usdt)}
                </span>
              </div>
            </div>

            {/* Note textarea */}
            <div className="space-y-1.5">
              <label
                htmlFor="approval-note"
                className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]"
              >
                Note (optional)
              </label>
              <textarea
                id="approval-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note about this approval..."
                rows={2}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-2 font-mono text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus-visible:border-[var(--glass-border-hover)] focus-visible:ring-1 focus-visible:ring-[var(--accent-violet)]/50"
              />
            </div>

            {approveMutation.isError && (
              <p className="text-[11px] text-[var(--loss)]">
                {approveMutation.error?.message ?? "Failed to approve signal"}
              </p>
            )}
            {outcomeError && (
              <p role="alert" className="text-[11px] text-[var(--loss)]">
                {outcomeError}
              </p>
            )}
          </div>
        )}

        {!successMessage && (
          <DialogFooter className="gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={approveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={approveMutation.isPending}
            >
              {approveMutation.isPending
                ? "Approving..."
                : "Confirm Paper Trade"}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
