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
        onSuccess: () => {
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
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm gap-3">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-body-sm font-medium text-tp">
            Confirm Paper Trade
          </DialogTitle>
          <DialogDescription className="text-caption text-ts">
            Review and approve this signal for paper trading.
          </DialogDescription>
        </DialogHeader>

        {successMessage ? (
          <div className="rounded-md border border-positive/20 bg-positive-muted px-3 py-2 text-center text-[12px] font-medium text-positive">
            {successMessage}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Paper trading warning */}
            <div className="rounded-md border border-caution/20 bg-caution-muted p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-caution">
                Paper Trading
              </span>
              <span className="ml-2 text-[12px] text-ts">
                Simulated trade. No real funds at risk.
              </span>
            </div>

            {/* Dense key-value summary */}
            <div className="rounded-md border border-subtle bg-surface-2 px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-tt">
                  Symbol
                </span>
                <span className="font-mono text-[13px] font-medium text-tp">
                  {signal.symbol}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-tt">
                  Direction
                </span>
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
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-tt">
                  Entry
                </span>
                <span className="font-mono text-[13px] tabular-nums text-tp">
                  {formatPrice(signal.entry_price)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-tt">
                  Risk
                </span>
                <span className="font-mono text-[13px] tabular-nums text-negative">
                  {formatCurrency(signal.risk_usdt)}
                </span>
              </div>
            </div>

            {/* Note textarea */}
            <div className="space-y-1.5">
              <label
                htmlFor="approval-note"
                className="text-[11px] font-medium uppercase tracking-wide text-tt"
              >
                Note (optional)
              </label>
              <textarea
                id="approval-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note about this approval..."
                rows={2}
                className="w-full rounded-md border border-subtle bg-surface-1 px-3 py-2 font-mono text-[13px] text-tp outline-none placeholder:text-tm focus-visible:border-border-focus focus-visible:ring-1 focus-visible:ring-primary/50"
              />
            </div>

            {approveMutation.isError && (
              <p className="text-[11px] text-negative">
                {approveMutation.error?.message ?? "Failed to approve signal"}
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
