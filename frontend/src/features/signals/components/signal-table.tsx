"use client";

import Link from "next/link";
import { cn } from "cn";
import { StatusBadge } from "@/components/common/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime, formatPrice, formatRR } from "@/lib/formatters";
import type { Signal } from "@/types";

interface SignalTableProps {
  signals: Signal[];
  loading: boolean;
}

function scoreColor(score: number): string {
  if (score >= 80) return "bg-success/15 text-success";
  if (score >= 60) return "bg-primary/15 text-primary";
  if (score >= 40) return "bg-warning/15 text-warning";
  return "bg-danger/15 text-danger";
}

function directionColor(direction: string): string {
  return direction === "LONG" ? "text-success" : "text-danger";
}

export function SignalTable({ signals, loading }: SignalTableProps) {
  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="pb-3 pr-4 font-medium">Time</th>
            <th className="pb-3 pr-4 font-medium">Symbol</th>
            <th className="pb-3 pr-4 font-medium">Direction</th>
            <th className="pb-3 pr-4 font-medium">Score</th>
            <th className="pb-3 pr-4 font-medium">Status</th>
            <th className="pb-3 pr-4 font-medium text-right">Entry</th>
            <th className="pb-3 pr-4 font-medium text-right">R:R</th>
            <th className="pb-3 font-medium">Approval</th>
          </tr>
        </thead>
        <tbody>
          {signals.map((signal) => (
            <tr
              key={signal.signal_uid}
              className="border-b border-border/50 transition-colors hover:bg-muted/50"
            >
              <td className="py-3 pr-4">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {formatRelativeTime(signal.created_at)}
                </Link>
              </td>
              <td className="py-3 pr-4">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="font-medium text-foreground hover:underline"
                >
                  {signal.symbol}
                </Link>
              </td>
              <td className="py-3 pr-4">
                <span
                  className={cn(
                    "font-semibold",
                    directionColor(signal.direction),
                  )}
                >
                  {signal.direction}
                </span>
              </td>
              <td className="py-3 pr-4">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                    scoreColor(signal.score_total),
                  )}
                >
                  {signal.score_total}
                </span>
              </td>
              <td className="py-3 pr-4">
                <StatusBadge status={signal.status} size="sm" />
              </td>
              <td className="py-3 pr-4 text-right tabular-nums">
                {formatPrice(signal.entry_price)}
              </td>
              <td className="py-3 pr-4 text-right tabular-nums">
                {formatRR(signal.planned_rr)}
              </td>
              <td className="py-3">
                <StatusBadge
                  status={signal.approval_status}
                  size="sm"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
