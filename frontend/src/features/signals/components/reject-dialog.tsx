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
import { directionLabel, pairLabel } from "@/lib/trading-labels";
import type { Signal } from "@/types";

const rejectSchema = z.object({
  reason: z.string().min(1, "Cần nhập lý do"),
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
      setValidationError(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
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
      <DialogContent className="gap-4 sm:max-w-sm">
        <DialogHeader className="space-y-1">
          <DialogTitle>Bỏ qua tín hiệu</DialogTitle>
          <DialogDescription>
            {pairLabel(signal.symbol)} · {directionLabel(signal.direction)}. Tín hiệu này sẽ không được vào lệnh.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="reject-reason"
              className="text-[12px] text-fg-2"
            >
              Lý do <span className="text-loss">*</span>
            </label>
            <textarea
              id="reject-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Vì sao bạn bỏ qua tín hiệu này?"
              rows={2}
              className="w-full rounded-[12px] border border-line bg-surface px-3 py-2 text-[13px] text-fg outline-none placeholder:text-fg-3 focus-visible:border-line-strong"
            />
            {validationError && (
              <p className="text-[12px] text-loss" role="alert">{validationError}</p>
            )}
          </div>

          {rejectMutation.isError && (
            <p className="text-[12px] text-loss" role="alert">
              {rejectMutation.error?.message ?? "Không bỏ qua được tín hiệu"}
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
            Huỷ
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleSubmit}
            disabled={rejectMutation.isPending}
          >
            {rejectMutation.isPending ? "Đang xử lý…" : "Bỏ qua tín hiệu"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
