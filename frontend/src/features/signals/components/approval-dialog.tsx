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
import { useApproveSignal } from "../hooks/use-signals";
import { money, price } from "@/lib/num";
import { directionLabel, pairLabel } from "@/lib/trading-labels";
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

/** Owner approves a proposal → the backend runs its risk checks and opens a PAPER trade (or refuses). */
export function ApprovalDialog({ signal, open, onOpenChange, onSuccess }: ApprovalDialogProps) {
  const [note, setNote] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [outcomeError, setOutcomeError] = useState<string | null>(null);
  const approveMutation = useApproveSignal();

  function handleSubmit() {
    const parsed = approvalSchema.safeParse({ note: note || undefined });
    if (!parsed.success) return;

    approveMutation.mutate(
      { signalUid: signal.signal_uid, body: { approved_by: "user", note: parsed.data.note } },
      {
        onSuccess: (data) => {
          if (data.status !== "APPROVED_AND_EXECUTED") {
            // HTTP 200 but the risk check refused the trade: not a success
            setOutcomeError(
              data.status === "REJECTED"
                ? `Quản lý rủi ro từ chối: ${data.reason ?? "vượt giới hạn"}`
                : `Chưa vào lệnh (${data.status})`,
            );
            onSuccess?.();
            return;
          }
          setSuccessMessage("Đã vào lệnh giả lập");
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

  const rows: [string, string, string?][] = [
    ["Coin", pairLabel(signal.symbol)],
    ["Hướng", directionLabel(signal.direction)],
    ["Giá vào dự kiến", price(signal.entry_price)],
    ["Dừng lỗ", price(signal.stop_loss)],
    ["Chốt lời", price(signal.take_profit)],
    ["Giá trị lệnh", `${money(signal.position_size_usdt, { sign: false })} USDT`],
    ["Rủi ro tối đa", `${money(signal.risk_usdt, { sign: false })} USDT`, "c-loss"],
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-4 sm:max-w-sm">
        <DialogHeader className="space-y-1">
          <DialogTitle>Duyệt vào lệnh giả lập</DialogTitle>
          <DialogDescription>Hệ thống sẽ kiểm tra rủi ro lần nữa trước khi mở lệnh.</DialogDescription>
        </DialogHeader>

        {successMessage ? (
          <div className="rounded-[12px] bg-gain-soft px-3 py-2 text-center text-[13px] text-gain" role="status">
            {successMessage}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-[12px] bg-warn-soft px-3 py-2 text-[12px] text-warn">
              PAPER · lệnh mô phỏng, không dùng tiền thật{signal.direction === "SHORT" && " · Short giả định"}
            </div>

            <div className="rounded-[14px] bg-surface-2 px-4 py-1">
              {rows.map(([k, v, cls]) => (
                <div key={k} className="fx-kv">
                  <span>{k}</span>
                  <span className={`num ${cls ?? ""}`}>{v}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="approval-note" className="text-[12px] text-fg-2">Ghi chú (không bắt buộc)</label>
              <textarea
                id="approval-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Lý do bạn duyệt lệnh này…"
                rows={2}
                className="w-full rounded-[12px] border border-line bg-surface px-3 py-2 text-[13px] text-fg outline-none placeholder:text-fg-3 focus-visible:border-line-strong"
              />
            </div>

            {approveMutation.isError && (
              <p className="text-[12px] text-loss" role="alert">{approveMutation.error?.message ?? "Không duyệt được tín hiệu"}</p>
            )}
            {outcomeError && <p role="alert" className="text-[12px] text-loss">{outcomeError}</p>}
          </div>
        )}

        {!successMessage && (
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => handleOpenChange(false)} disabled={approveMutation.isPending}>
              Huỷ
            </Button>
            <Button size="sm" onClick={handleSubmit} disabled={approveMutation.isPending || !!outcomeError}>
              {approveMutation.isPending ? "Đang duyệt…" : "Duyệt và vào lệnh"}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
