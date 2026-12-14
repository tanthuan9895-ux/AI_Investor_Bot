"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { cn } from "cn";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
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
      <Card>
        <CardHeader>
          <CardTitle>Closed Trades</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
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
            title="Failed to load trades"
            message="Could not fetch closed trades from the API."
            onRetry={() => refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  if (trades.length === 0) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            title="No closed trades yet"
            description="Completed paper trades will appear here with full PnL details."
          />
        </CardContent>
      </Card>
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
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 h-auto p-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        onClick={() => toggleSort(field)}
      >
        {children}
        <ArrowUpDown className="ml-1 size-3" />
      </Button>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Closed Trades</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="pb-2 pr-4 font-medium">Symbol</th>
                <th className="pb-2 pr-4 font-medium">Direction</th>
                <th className="pb-2 pr-4 font-medium text-right">Entry</th>
                <th className="pb-2 pr-4 font-medium text-right">Exit</th>
                <th className="pb-2 pr-4 text-right">
                  <SortButton field="net_pnl">Net PnL</SortButton>
                </th>
                <th className="pb-2 pr-4 font-medium text-right">PnL %</th>
                <th className="pb-2 pr-4 font-medium text-right">R:R</th>
                <th className="pb-2 pr-4 font-medium">Exit Reason</th>
                <th className="pb-2 pr-4 font-medium text-right">Hold Time</th>
                <th className="pb-2 font-medium">
                  <SortButton field="entry_time">Entry Time</SortButton>
                </th>
              </tr>
            </thead>
            <tbody>
              {trades.map((trade) => (
                <tr key={trade.trade_uid} className="border-b last:border-0">
                  <td className="py-2 pr-4 font-medium">
                    <Link
                      href={`/signals/${trade.signal_uid}`}
                      className="underline-offset-2 hover:underline"
                    >
                      {trade.symbol}
                    </Link>
                  </td>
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
                  <td className="py-2 pr-4 text-right font-mono">
                    {formatPrice(trade.exit_price)}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono">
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
                  <td className="py-2 pr-4 text-right font-mono">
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
                  <td className="py-2 pr-4 text-right font-mono">
                    {formatRR(trade.realized_rr)}
                  </td>
                  <td className="py-2 pr-4">
                    {trade.exit_reason ? (
                      <StatusBadge status={trade.exit_reason} size="sm" />
                    ) : (
                      "--"
                    )}
                  </td>
                  <td className="py-2 pr-4 text-right text-muted-foreground">
                    {formatHoldTime(trade.hold_duration_hours)}
                  </td>
                  <td className="py-2 text-muted-foreground">
                    {formatDateTime(trade.entry_time)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Paper Trading — Simulated results only.
        </p>
      </CardContent>
    </Card>
  );
}
