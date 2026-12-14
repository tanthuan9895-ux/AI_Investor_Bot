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
  if (score >= 80) return "text-success";
  if (score >= 60) return "text-primary";
  if (score >= 40) return "text-warning";
  return "text-danger";
}

function directionColor(direction: string): string {
  return direction === "LONG" ? "text-success" : "text-danger";
}

export function SignalTable({ signals, loading }: SignalTableProps) {
  if (loading) {
    return (
      <div className="space-y-px">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded border border-border/50 bg-surface">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border/50 bg-surface-elevated">
            <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Time
            </th>
            <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Symbol
            </th>
            <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Direction
            </th>
            <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Score
            </th>
            <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Status
            </th>
            <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Entry
            </th>
            <th className="h-7 px-3 text-right text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              R:R
            </th>
            <th className="h-7 px-3 text-left text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Approval
            </th>
          </tr>
        </thead>
        <tbody>
          {signals.map((signal) => (
            <tr
              key={signal.signal_uid}
              className="h-8 border-b border-border/30 transition-colors hover:bg-surface-elevated/60"
            >
              <td className="px-3 text-caption text-muted-foreground">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="hover:text-foreground"
                >
                  {formatRelativeTime(signal.created_at)}
                </Link>
              </td>
              <td className="px-3">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="font-mono text-caption font-medium text-foreground hover:underline"
                >
                  {signal.symbol}
                </Link>
              </td>
              <td className="px-3">
                <span
                  className={cn(
                    "font-mono text-caption font-semibold",
                    directionColor(signal.direction),
                  )}
                >
                  {signal.direction}
                </span>
              </td>
              <td className="px-3 text-right">
                <span
                  className={cn(
                    "font-mono text-caption font-medium tabular-nums",
                    scoreColor(signal.score_total),
                  )}
                >
                  {signal.score_total}
                </span>
              </td>
              <td className="px-3">
                <StatusBadge status={signal.status} size="sm" />
              </td>
              <td className="px-3 text-right font-mono text-caption tabular-nums">
                {formatPrice(signal.entry_price)}
              </td>
              <td className="px-3 text-right font-mono text-caption tabular-nums">
                {formatRR(signal.planned_rr)}
              </td>
              <td className="px-3">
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
