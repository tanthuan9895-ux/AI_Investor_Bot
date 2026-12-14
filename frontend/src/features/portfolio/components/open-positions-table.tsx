"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatCurrency,
  formatPrice,
  formatNumber,
  formatDateTime,
} from "@/lib/formatters";
import { useOpenPositions, useCloseTrade } from "../hooks/use-portfolio";
import type { PaperTrade } from "@/types";

export function OpenPositionsTable() {
  const { data, isLoading, isError, refetch } = useOpenPositions();
  const closeTrade = useCloseTrade();
  const [confirmTrade, setConfirmTrade] = useState<PaperTrade | null>(null);

  if (isLoading) {
    return (
      <div className="rounded-lg border border-subtle bg-surface-1 p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          Open Positions
        </span>
        <div className="space-y-px pt-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-subtle bg-surface-1 p-5">
        <ErrorState
          title="Failed to load positions"
          message="Could not fetch open positions from the API."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const trades = data?.trades ?? [];

  if (trades.length === 0) {
    return (
      <div className="rounded-lg border border-subtle bg-surface-1 p-5">
        <EmptyState
          title="No open positions"
          description="When the bot enters a paper trade, it will appear here."
        />
      </div>
    );
  }

  function handleClose() {
    if (!confirmTrade) return;
    closeTrade.mutate(
      { tradeUid: confirmTrade.trade_uid, reason: "MANUAL" },
      { onSettled: () => setConfirmTrade(null) },
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-subtle bg-surface-1 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-subtle">
          <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
            Open Positions
          </span>
          <span className="text-[10px] uppercase tracking-wide text-tm">
            Paper Trading -- Simulated
          </span>
        </div>
        <table className="w-full">
          <thead>
            <tr className="bg-surface-2/50">
              <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
                Symbol
              </th>
              <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
                Dir
              </th>
              <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                Entry
              </th>
              <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                Stop Loss
              </th>
              <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                Take Profit
              </th>
              <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                Qty
              </th>
              <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                Notional
              </th>
              <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
                Fee
              </th>
              <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
                Entry Time
              </th>
              <th className="h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-tt" />
            </tr>
          </thead>
          <tbody>
            {trades.map((trade) => (
              <tr
                key={trade.trade_uid}
                className="h-11 border-b border-subtle last:border-0 transition-colors hover:bg-surface-2/30"
              >
                <td className="px-4 font-mono text-[13px] font-medium text-tp">
                  {trade.symbol}
                </td>
                <td className="px-4">
                  <span
                    className={cn(
                      "font-mono text-[13px] font-semibold",
                      trade.direction === "LONG"
                        ? "text-positive"
                        : "text-negative",
                    )}
                  >
                    {trade.direction}
                  </span>
                </td>
                <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                  {formatPrice(trade.actual_entry)}
                </td>
                <td className="px-4 text-right font-mono text-[13px] tabular-nums text-negative">
                  {formatPrice(trade.stop_loss)}
                </td>
                <td className="px-4 text-right font-mono text-[13px] tabular-nums text-positive">
                  {formatPrice(trade.take_profit)}
                </td>
                <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                  {formatNumber(trade.quantity, 4)}
                </td>
                <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                  {formatCurrency(trade.notional_usdt)}
                </td>
                <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                  {formatCurrency(trade.entry_fee)}
                </td>
                <td className="px-4 font-mono text-[12px] text-tt">
                  {formatDateTime(trade.entry_time)}
                </td>
                <td className="px-4">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-[11px]"
                    onClick={() => setConfirmTrade(trade)}
                    disabled={closeTrade.isPending}
                  >
                    <X className="mr-0.5 size-2.5" />
                    Close
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!confirmTrade} onOpenChange={(open) => !open && setConfirmTrade(null)}>
        <DialogContent className="sm:max-w-sm gap-3">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-body-sm font-medium text-tp">
              Close Position
            </DialogTitle>
            <DialogDescription className="text-caption text-ts">
              Are you sure you want to manually close the{" "}
              <strong>{confirmTrade?.symbol}</strong>{" "}
              {confirmTrade?.direction} position? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-1.5">
            <DialogClose render={<Button variant="outline" size="sm" />}>
              Cancel
            </DialogClose>
            <Button
              size="sm"
              onClick={handleClose}
              disabled={closeTrade.isPending}
            >
              {closeTrade.isPending ? "Closing..." : "Confirm Close"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
