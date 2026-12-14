"use client";

import { useState } from "react";
import { cn } from "cn";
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm Paper Trade</DialogTitle>
          <DialogDescription>
            Review and approve this signal for paper trading.
          </DialogDescription>
        </DialogHeader>

        {successMessage ? (
          <div className="rounded-lg bg-success/10 p-4 text-center text-sm font-medium text-success">
            {successMessage}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Paper trading warning */}
            <div className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2">
              <p className="text-xs font-semibold text-warning">
                PAPER TRADING ONLY
              </p>
              <p className="text-[0.6875rem] text-muted-foreground">
                This will execute a simulated trade. No real funds are at risk.
              </p>
            </div>

            {/* Summary */}
            <div className="space-y-2 rounded-lg border border-border/50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Symbol</span>
                <span className="font-medium">{signal.symbol}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Direction</span>
                <span
                  className={cn(
                    "font-semibold",
                    signal.direction === "LONG"
                      ? "text-success"
                      : "text-danger",
                  )}
                >
                  {signal.direction}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Entry</span>
                <span className="tabular-nums">
                  {formatPrice(signal.entry_price)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Risk</span>
                <span className="tabular-nums text-danger">
                  {formatCurrency(signal.risk_usdt)}
                </span>
              </div>
            </div>

            {/* Note textarea */}
            <div className="space-y-1.5">
              <label
                htmlFor="approval-note"
                className="text-xs font-medium text-muted-foreground"
              >
                Note (optional)
              </label>
              <textarea
                id="approval-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note about this approval..."
                rows={2}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              />
            </div>

            {approveMutation.isError && (
              <p className="text-xs text-danger">
                {approveMutation.error?.message ?? "Failed to approve signal"}
              </p>
            )}
          </div>
        )}

        {!successMessage && (
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={approveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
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
