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
    <div className="glass-panel overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <span className="label-text">Recent Trades</span>
        <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
          {trades ? `${trades.length} closed` : ""}
        </span>
      </div>

      {loading ? (
        <div className="space-y-1 px-5 pb-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-11 rounded-md bg-[var(--bg-raised)] animate-pulse-soft"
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
          <div className="grid grid-cols-[1fr_1fr_80px_1fr] gap-2 px-5 pb-2 border-b border-[var(--border-subtle)]">
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Time
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Symbol
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] text-right">
              PnL
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] text-right">
              Exit Reason
            </span>
          </div>

          {/* Rows */}
          {trades.map((trade) => {
            const isProfit = trade.net_pnl !== null && trade.net_pnl >= 0;
            return (
              <div
                key={trade.trade_uid}
                className={cn(
                  "grid grid-cols-[1fr_1fr_80px_1fr] gap-2 items-center px-5 h-11",
                  "transition-all duration-200",
                  "hover:bg-[var(--glass-highlight)]",
                  "border-b border-[var(--border-subtle)] last:border-b-0"
                )}
              >
                <span className="font-mono text-[11px] text-[var(--text-tertiary)] tabular-nums truncate">
                  {formatRelativeTime(trade.exit_time)}
                </span>
                <span className="text-caption font-medium text-[var(--text-primary)] truncate">
                  {trade.symbol}
                </span>
                <span
                  className={cn(
                    "font-mono text-caption font-semibold tabular-nums text-right",
                    isProfit
                      ? "text-[var(--profit)]"
                      : "text-[var(--loss)]"
                  )}
                >
                  {formatPnl(trade.net_pnl)}
                </span>
                <span className="text-[11px] text-[var(--text-muted)] text-right truncate">
                  {trade.exit_reason ?? "--"}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
