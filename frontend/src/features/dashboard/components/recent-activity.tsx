"use client";

import { cn } from "cn";
import { Card, CardContent } from "@/components/ui/card";
import { formatPnl, formatRelativeTime } from "@/lib/formatters";
import type { PaperTrade } from "@/types";

interface RecentActivityProps {
  trades: PaperTrade[] | undefined;
  loading: boolean;
}

export function RecentActivity({ trades, loading }: RecentActivityProps) {
  return (
    <Card size="sm">
      <CardContent className="pt-3 pb-2 px-0">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] px-3 block mb-2">
          RECENT TRADES
        </span>

        {loading ? (
          <div className="space-y-0.5 px-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-sm bg-surface-elevated"
              />
            ))}
          </div>
        ) : !trades || trades.length === 0 ? (
          <div className="flex h-20 items-center justify-center">
            <span className="text-metadata text-[var(--text-muted)]">
              No trades recorded yet
            </span>
          </div>
        ) : (
          <div>
            {/* Table header */}
            <div className="grid grid-cols-[1fr_1fr_56px_80px_1fr] gap-2 px-3 pb-1 border-b border-[var(--border)]">
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Time</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Symbol</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Dir</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] text-right">PnL</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] text-right">Exit</span>
            </div>

            {trades.map((trade) => (
              <div
                key={trade.trade_uid}
                className="grid grid-cols-[1fr_1fr_56px_80px_1fr] gap-2 items-center px-3 h-9 transition-colors hover:bg-surface-elevated/60"
              >
                <span className="font-mono text-metadata text-muted-foreground tabular-nums truncate">
                  {formatRelativeTime(trade.exit_time)}
                </span>
                <span className="text-caption font-medium text-foreground truncate">
                  {trade.symbol}
                </span>
                <span
                  className={cn(
                    "text-caption font-medium",
                    trade.direction === "LONG"
                      ? "text-success"
                      : "text-danger"
                  )}
                >
                  {trade.direction}
                </span>
                <span
                  className={cn(
                    "font-mono text-caption font-medium tabular-nums text-right",
                    trade.net_pnl !== null && trade.net_pnl >= 0
                      ? "text-success"
                      : "text-danger"
                  )}
                >
                  {formatPnl(trade.net_pnl)}
                </span>
                <span className="text-metadata text-[var(--text-muted)] text-right truncate">
                  {trade.exit_reason ?? "--"}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
