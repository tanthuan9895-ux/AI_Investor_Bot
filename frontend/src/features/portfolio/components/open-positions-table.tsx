"use client";

import { useState } from "react";
import { cn } from "cn";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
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
      <Card>
        <CardHeader>
          <CardTitle>Open Positions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent>
          <ErrorState
            title="Failed to load positions"
            message="Could not fetch open positions from the API."
            onRetry={() => refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  const trades = data?.trades ?? [];

  if (trades.length === 0) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            title="No open positions"
            description="When the bot enters a paper trade, it will appear here."
          />
        </CardContent>
      </Card>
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
      <Card>
        <CardHeader>
          <CardTitle>Open Positions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Symbol</th>
                  <th className="pb-2 pr-4 font-medium">Direction</th>
                  <th className="pb-2 pr-4 font-medium text-right">Entry Price</th>
                  <th className="pb-2 pr-4 font-medium text-right">Stop Loss</th>
                  <th className="pb-2 pr-4 font-medium text-right">Take Profit</th>
                  <th className="pb-2 pr-4 font-medium text-right">Quantity</th>
                  <th className="pb-2 pr-4 font-medium text-right">Notional</th>
                  <th className="pb-2 pr-4 font-medium text-right">Entry Fee</th>
                  <th className="pb-2 pr-4 font-medium">Entry Time</th>
                  <th className="pb-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {trades.map((trade) => (
                  <tr key={trade.trade_uid} className="border-b last:border-0">
                    <td className="py-2 pr-4 font-medium">{trade.symbol}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={cn(
                          "font-semibold",
                          trade.direction === "LONG"
                            ? "text-success"
                            : "text-danger",
                        )}
                      >
                        {trade.direction}
                      </span>
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {formatPrice(trade.actual_entry)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-danger">
                      {formatPrice(trade.stop_loss)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-success">
                      {formatPrice(trade.take_profit)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {formatNumber(trade.quantity, 4)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {formatCurrency(trade.notional_usdt)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {formatCurrency(trade.entry_fee)}
                    </td>
                    <td className="py-2 pr-4 text-muted-foreground">
                      {formatDateTime(trade.entry_time)}
                    </td>
                    <td className="py-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmTrade(trade)}
                        disabled={closeTrade.isPending}
                      >
                        <X className="mr-1 size-3" />
                        Close
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Paper Trading — Simulated positions only.
          </p>
        </CardContent>
      </Card>

      <Dialog open={!!confirmTrade} onOpenChange={(open) => !open && setConfirmTrade(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close Position</DialogTitle>
            <DialogDescription>
              Are you sure you want to manually close the{" "}
              <strong>{confirmTrade?.symbol}</strong>{" "}
              {confirmTrade?.direction} position? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              variant="default"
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
