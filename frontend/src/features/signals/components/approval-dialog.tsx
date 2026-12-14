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
      <DialogContent className="sm:max-w-sm gap-3">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-body-sm font-medium">
            Confirm Paper Trade
          </DialogTitle>
          <DialogDescription className="text-caption text-muted-foreground">
            Review and approve this signal for paper trading.
          </DialogDescription>
        </DialogHeader>

        {successMessage ? (
          <div className="rounded border border-success/20 bg-success/8 px-3 py-2 text-center text-caption font-medium text-success">
            {successMessage}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Paper trading warning — compact amber banner */}
            <div className="rounded border border-warning/20 bg-warning/5 px-2.5 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-warning">
                Paper Trading
              </span>
              <span className="ml-2 text-[10px] text-muted-foreground">
                Simulated trade. No real funds at risk.
              </span>
            </div>

            {/* Dense key-value summary */}
            <div className="rounded border border-border/50 bg-surface-elevated px-2.5 py-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Symbol
                </span>
                <span className="font-mono text-caption font-medium">
                  {signal.symbol}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Direction
                </span>
                <span
                  className={cn(
                    "font-mono text-caption font-semibold",
                    signal.direction === "LONG"
                      ? "text-success"
                      : "text-danger",
                  )}
                >
                  {signal.direction}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Entry
                </span>
                <span className="font-mono text-caption tabular-nums">
                  {formatPrice(signal.entry_price)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Risk
                </span>
                <span className="font-mono text-caption tabular-nums text-danger">
                  {formatCurrency(signal.risk_usdt)}
                </span>
              </div>
            </div>

            {/* Note textarea */}
            <div className="space-y-1">
              <label
                htmlFor="approval-note"
                className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
              >
                Note (optional)
              </label>
              <textarea
                id="approval-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note about this approval..."
                rows={2}
                className="w-full rounded border border-input bg-transparent px-2 py-1.5 font-mono text-caption outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
              />
            </div>

            {approveMutation.isError && (
              <p className="text-[10px] text-danger">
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
