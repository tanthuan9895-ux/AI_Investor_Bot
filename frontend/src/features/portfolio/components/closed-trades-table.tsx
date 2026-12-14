"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { cn } from "cn";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ArrowUpDown } from "lucide-react";
import {
  formatPrice,
  formatPnl,
  formatPercent,
  formatRR,
  formatDateTime,
} from "@/lib/formatters";
import { useClosedTrades } from "../hooks/use-portfolio";
import type { PaperTrade } from "@/types";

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
      <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Closed Trades
        </span>
        <div className="space-y-px">
          {Array.from({ length: 5 }).map((_, i) => (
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
          title="Failed to load trades"
          message="Could not fetch closed trades from the API."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (trades.length === 0) {
    return (
      <div className="rounded border border-border/50 bg-surface p-3">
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
        className="inline-flex items-center gap-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors"
        onClick={() => toggleSort(field)}
      >
        {children}
        <ArrowUpDown className="size-2.5" />
      </button>
    );
  }

  return (
    <div className="overflow-x-auto rounded border border-border/50 bg-surface">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border/50">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Closed Trades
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
              Exit
            </th>
            <th className="h-7 px-3 text-right">
              <SortButton field="net_pnl">Net PnL</SortButton>
            </th>
            <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              PnL %
            </th>
            <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              R:R
            </th>
            <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Exit Reason
            </th>
            <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Hold Time
            </th>
            <th className="h-7 px-3 text-left">
              <SortButton field="entry_time">Entry Time</SortButton>
            </th>
          </tr>
        </thead>
        <tbody>
          {trades.map((trade) => (
            <tr
              key={trade.trade_uid}
              className="h-8 border-b border-border/30 last:border-0 transition-colors hover:bg-surface-elevated/60"
            >
              <td className="px-3">
                <Link
                  href={`/signals/${trade.signal_uid}`}
                  className="font-mono text-caption font-medium underline-offset-2 hover:underline"
                >
                  {trade.symbol}
                </Link>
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
              <td className="px-3 text-right font-mono text-caption tabular-nums">
                {formatPrice(trade.exit_price)}
              </td>
              <td className="px-3 text-right font-mono text-caption tabular-nums">
                <span
                  className={cn(
                    trade.net_pnl !== null && trade.net_pnl >= 0
                      ? "text-success"
                      : "text-danger",
                  )}
                >
                  {formatPnl(trade.net_pnl)}
                </span>
              </td>
              <td className="px-3 text-right font-mono text-caption tabular-nums">
                <span
                  className={cn(
                    trade.net_pnl_pct !== null && trade.net_pnl_pct >= 0
                      ? "text-success"
                      : "text-danger",
                  )}
                >
                  {formatPercent(trade.net_pnl_pct)}
                </span>
              </td>
              <td className="px-3 text-right font-mono text-caption tabular-nums">
                {formatRR(trade.realized_rr)}
              </td>
              <td className="px-3">
                {trade.exit_reason ? (
                  <StatusBadge status={trade.exit_reason} size="sm" />
                ) : (
                  <span className="text-caption text-muted-foreground">--</span>
                )}
              </td>
              <td className="px-3 text-right font-mono text-caption tabular-nums text-muted-foreground">
                {formatHoldTime(trade.hold_duration_hours)}
              </td>
              <td className="px-3 text-caption text-muted-foreground">
                {formatDateTime(trade.entry_time)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
