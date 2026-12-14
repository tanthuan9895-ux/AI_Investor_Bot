"use client";

import { useState } from "react";
import { cn } from "cn";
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
      <div className="rounded border border-border/50 bg-surface p-3 space-y-px">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Open Positions
        </span>
        <div className="space-y-px pt-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded border border-border/50 bg-surface p-3">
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
      <div className="rounded border border-border/50 bg-surface p-3">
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
      <div className="overflow-x-auto rounded border border-border/50 bg-surface">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border/50">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Open Positions
          </span>
          <span className="text-[10px] text-[var(--text-muted)]">
            Paper Trading -- Simulated
          </span>
        </div>
        <table className="w-full">
          <thead>
            <tr className="border-b border-border/50 bg-surface-elevated">
              <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Symbol
              </th>
              <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Dir
              </th>
              <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Entry
              </th>
              <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Stop Loss
              </th>
              <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Take Profit
              </th>
              <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Qty
              </th>
              <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Notional
              </th>
              <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Fee
              </th>
              <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Entry Time
              </th>
              <th className="h-7 px-3 text-[10px] font-medium uppercase tracking-wide text-muted-foreground" />
            </tr>
          </thead>
          <tbody>
            {trades.map((trade) => (
              <tr
                key={trade.trade_uid}
                className="h-8 border-b border-border/30 last:border-0 transition-colors hover:bg-surface-elevated/60"
              >
                <td className="px-3 font-mono text-caption font-medium">
                  {trade.symbol}
                </td>
                <td className="px-3">
                  <span
                    className={cn(
                      "font-mono text-caption font-semibold",
                      trade.direction === "LONG"
                        ? "text-success"
                        : "text-danger",
                    )}
                  >
                    {trade.direction}
                  </span>
                </td>
                <td className="px-3 text-right font-mono text-caption tabular-nums">
                  {formatPrice(trade.actual_entry)}
                </td>
                <td className="px-3 text-right font-mono text-caption tabular-nums text-danger">
                  {formatPrice(trade.stop_loss)}
                </td>
                <td className="px-3 text-right font-mono text-caption tabular-nums text-success">
                  {formatPrice(trade.take_profit)}
                </td>
                <td className="px-3 text-right font-mono text-caption tabular-nums">
                  {formatNumber(trade.quantity, 4)}
                </td>
                <td className="px-3 text-right font-mono text-caption tabular-nums">
                  {formatCurrency(trade.notional_usdt)}
                </td>
                <td className="px-3 text-right font-mono text-caption tabular-nums">
                  {formatCurrency(trade.entry_fee)}
                </td>
                <td className="px-3 text-caption text-muted-foreground">
                  {formatDateTime(trade.entry_time)}
                </td>
                <td className="px-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 text-[10px]"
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
            <DialogTitle className="text-body-sm font-medium">
              Close Position
            </DialogTitle>
            <DialogDescription className="text-caption text-muted-foreground">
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
