"use client";

import { useState } from "react";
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
import { useRejectSignal } from "../hooks/use-signals";
import type { Signal } from "@/types";

const rejectSchema = z.object({
  reason: z.string().min(1, "Reason is required"),
});

interface RejectDialogProps {
  signal: Signal;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function RejectDialog({
  signal,
  open,
  onOpenChange,
  onSuccess,
}: RejectDialogProps) {
  const [reason, setReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const rejectMutation = useRejectSignal();

  function handleSubmit() {
    const parsed = rejectSchema.safeParse({ reason });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }
    setValidationError(null);

    rejectMutation.mutate(
      {
        signalUid: signal.signal_uid,
        body: {
          reason: parsed.data.reason,
          rejected_by: "user",
        },
      },
      {
        onSuccess: () => {
          setReason("");
          onOpenChange(false);
          onSuccess?.();
        },
      },
    );
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setReason("");
      setValidationError(null);
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm gap-3 rounded-xl bg-[var(--glass-bg-strong)] backdrop-blur-xl border border-[var(--glass-border)]">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-body-sm font-medium text-[var(--text-primary)]">
            Reject Signal
          </DialogTitle>
          <DialogDescription className="text-caption text-[var(--text-secondary)]">
            Reject {signal.symbol} {signal.direction} signal. Provide a reason
            for rejection.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="reject-reason"
              className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]"
            >
              Reason <span className="text-[var(--loss)]">*</span>
            </label>
            <textarea
              id="reject-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Why is this signal being rejected?"
              rows={2}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-2 font-mono text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus-visible:border-[var(--glass-border-hover)] focus-visible:ring-1 focus-visible:ring-[var(--accent-violet)]/50"
            />
            {validationError && (
              <p className="text-[11px] text-[var(--loss)]">{validationError}</p>
            )}
          </div>

          {rejectMutation.isError && (
            <p className="text-[11px] text-[var(--loss)]">
              {rejectMutation.error?.message ?? "Failed to reject signal"}
            </p>
          )}
        </div>

        <DialogFooter className="gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
            disabled={rejectMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleSubmit}
            disabled={rejectMutation.isPending}
          >
            {rejectMutation.isPending ? "Rejecting..." : "Reject Signal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
