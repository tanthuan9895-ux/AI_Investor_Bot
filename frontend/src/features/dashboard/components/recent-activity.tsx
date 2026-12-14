"use client";

import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/common/empty-state";
import { formatPnl, formatRelativeTime } from "@/lib/formatters";
import { Receipt } from "lucide-react";
import type { PaperTrade } from "@/types";

interface RecentActivityProps {
  trades: PaperTrade[] | undefined;
  loading: boolean;
}

export function RecentActivity({ trades, loading }: RecentActivityProps) {
  return (
    <div className="bg-surface-1 border border-subtle rounded-lg">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          RECENT TRADES
        </span>
      </div>

      {loading ? (
        <div className="space-y-0.5 px-4 pb-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-10 rounded-sm bg-surface-2/50",
                "bg-[length:200%_100%] animate-shimmer",
                "bg-gradient-to-r from-surface-2/50 via-surface-3/50 to-surface-2/50"
              )}
            />
          ))}
        </div>
      ) : !trades || trades.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No trades recorded yet"
          description="Closed trades will appear here once positions are exited."
          className="py-8"
        />
      ) : (
        <div>
          {/* Table header */}
          <div className="grid grid-cols-[1fr_1fr_80px_1fr] gap-2 px-4 pb-2 border-b border-subtle">
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm">
              Time
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm">
              Symbol
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm text-right">
              PnL
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm text-right">
              Exit Reason
            </span>
          </div>

          {/* Rows */}
          {trades.map((trade) => (
            <div
              key={trade.trade_uid}
              className="grid grid-cols-[1fr_1fr_80px_1fr] gap-2 items-center px-4 h-10 transition-colors duration-fast hover:bg-surface-2/50"
            >
              <span className="font-mono text-[11px] text-tt tabular-nums truncate">
                {formatRelativeTime(trade.exit_time)}
              </span>
              <span className="text-caption font-medium text-tp truncate">
                {trade.symbol}
              </span>
              <span
                className={cn(
                  "font-mono text-caption font-medium tabular-nums text-right",
                  trade.net_pnl !== null && trade.net_pnl >= 0
                    ? "text-positive"
                    : "text-negative"
                )}
              >
                {formatPnl(trade.net_pnl)}
              </span>
              <span className="text-[11px] text-tm text-right truncate">
                {trade.exit_reason ?? "--"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
