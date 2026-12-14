"use client";

import { cn } from "cn";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { formatPnl, formatRelativeTime } from "@/lib/formatters";
import type { PaperTrade } from "@/types";

interface RecentActivityProps {
  trades: PaperTrade[] | undefined;
  loading: boolean;
}

export function RecentActivity({ trades, loading }: RecentActivityProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded-md bg-muted"
              />
            ))}
          </div>
        ) : !trades || trades.length === 0 ? (
          <div className="flex h-32 items-center justify-center">
            <span className="text-sm text-muted-foreground">
              No trades recorded yet
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {trades.map((trade) => (
              <div
                key={trade.trade_uid}
                className="flex items-center justify-between rounded-lg px-3 py-2"
              >
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium">{trade.symbol}</span>
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      trade.direction === "LONG"
                        ? "text-success"
                        : "text-danger"
                    )}
                  >
                    {trade.direction}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      trade.net_pnl !== null && trade.net_pnl >= 0
                        ? "text-success"
                        : "text-danger"
                    )}
                  >
                    {formatPnl(trade.net_pnl)}
                  </span>
                  {trade.exit_reason && (
                    <span className="text-xs text-muted-foreground">
                      {trade.exit_reason}
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {formatRelativeTime(trade.exit_time)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
