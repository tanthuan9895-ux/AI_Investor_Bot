"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowUpDown } from "lucide-react";
import {
  formatPrice,
  formatPnl,
  formatPercent,
  formatRR,
  formatDateTime,
} from "@/lib/formatters";
import { useClosedTrades } from "../hooks/use-portfolio";

type SortField = "net_pnl" | "entry_time";
type SortDir = "asc" | "desc";

interface ClosedTradesTableProps {
  limit?: number;
  /** Optional external filter by symbol */
  filterSymbol?: string;
  /** Optional external filter by direction */
  filterDirection?: string;
}

function formatHoldTime(hours: number | null): string {
  if (hours === null || hours === undefined) return "--";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  const days = Math.floor(hours / 24);
  const remaining = hours % 24;
  return `${days}d ${remaining.toFixed(0)}h`;
}

export function ClosedTradesTable({
  limit,
  filterSymbol,
  filterDirection,
}: ClosedTradesTableProps) {
  const { data, isLoading, isError, refetch } = useClosedTrades(limit);
  const [sortField, setSortField] = useState<SortField>("entry_time");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const trades = useMemo(() => {
    let list = data?.trades ?? [];

    if (filterSymbol) {
      list = list.filter((t) =>
        t.symbol.toLowerCase().includes(filterSymbol.toLowerCase()),
      );
    }
    if (filterDirection) {
      list = list.filter(
        (t) => t.direction.toUpperCase() === filterDirection.toUpperCase(),
      );
    }

    return [...list].sort((a, b) => {
      let aVal: number;
      let bVal: number;

      if (sortField === "net_pnl") {
        aVal = a.net_pnl ?? 0;
        bVal = b.net_pnl ?? 0;
      } else {
        aVal = new Date(a.entry_time).getTime();
        bVal = new Date(b.entry_time).getTime();
      }

      return sortDir === "asc" ? aVal - bVal : bVal - aVal;
    });
  }, [data, sortField, sortDir, filterSymbol, filterDirection]);

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  }

  if (isLoading) {
    return (
      <div className="glass-panel p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Closed Trades
        </span>
        <div className="space-y-px">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="glass-panel p-5">
        <ErrorState
          title="Failed to load trades"
          message="Could not fetch closed trades from the API."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (trades.length === 0) {
    return (
      <div className="glass-panel p-5">
        <EmptyState
          title="No closed trades yet"
          description="Completed paper trades will appear here with full PnL details."
        />
      </div>
    );
  }

  function SortButton({
    field,
    children,
  }: {
    field: SortField;
    children: React.ReactNode;
  }) {
    return (
      <button
        type="button"
        className="inline-flex items-center gap-0.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
        onClick={() => toggleSort(field)}
      >
        {children}
        <ArrowUpDown className="size-2.5" />
      </button>
    );
  }

  return (
    <div className="glass-panel overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border-subtle)]">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Closed Trades
        </span>
        <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
          Paper Trading -- Simulated
        </span>
      </div>
      <table className="w-full">
        <thead>
          <tr className="bg-[var(--bg-elevated)]/50">
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Symbol
            </th>
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Dir
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Entry
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Exit
            </th>
            <th className="h-11 px-4 text-right">
              <SortButton field="net_pnl">Net PnL</SortButton>
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              PnL %
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              R:R
            </th>
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Exit Reason
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Hold Time
            </th>
            <th className="h-11 px-4 text-left">
              <SortButton field="entry_time">Entry Time</SortButton>
            </th>
          </tr>
        </thead>
        <tbody>
          {trades.map((trade) => (
            <tr
              key={trade.trade_uid}
              className="h-12 border-b border-[var(--border-subtle)] last:border-0 transition-colors hover:bg-[var(--glass-highlight)]"
            >
              <td className="px-4">
                <Link
                  href={`/signals/${trade.signal_uid}`}
                  className="font-mono text-[13px] font-medium text-[var(--accent-violet-bright)] underline-offset-2 hover:underline"
                >
                  {trade.symbol}
                </Link>
              </td>
              <td className="px-4">
                <span
                  className={cn(
                    "font-mono text-[13px] font-semibold",
                    trade.direction === "LONG"
                      ? "text-[var(--profit)]"
                      : "text-[var(--loss)]",
                  )}
                >
                  {trade.direction}
                </span>
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                {formatPrice(trade.actual_entry)}
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                {formatPrice(trade.exit_price)}
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums">
                <span
                  className={cn(
                    trade.net_pnl !== null && trade.net_pnl >= 0
                      ? "text-[var(--profit)]"
                      : "text-[var(--loss)]",
                  )}
                >
                  {formatPnl(trade.net_pnl)}
                </span>
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums">
                <span
                  className={cn(
                    trade.net_pnl_pct !== null && trade.net_pnl_pct >= 0
                      ? "text-[var(--profit)]"
                      : "text-[var(--loss)]",
                  )}
                >
                  {formatPercent(trade.net_pnl_pct)}
                </span>
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                {formatRR(trade.realized_rr)}
              </td>
              <td className="px-4">
                {trade.exit_reason ? (
                  <StatusBadge status={trade.exit_reason} size="sm" />
                ) : (
                  <span className="text-[13px] text-[var(--text-muted)]">--</span>
                )}
              </td>
              <td className="px-4 text-right font-mono text-[12px] tabular-nums text-[var(--text-tertiary)]">
                {formatHoldTime(trade.hold_duration_hours)}
              </td>
              <td className="px-4 font-mono text-[12px] text-[var(--text-tertiary)]">
                {formatDateTime(trade.entry_time)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
