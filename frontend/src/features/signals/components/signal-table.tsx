"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/common/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime, formatPrice, formatRR } from "@/lib/formatters";
import type { Signal } from "@/types";

interface SignalTableProps {
  signals: Signal[];
  loading: boolean;
}

function scoreColor(score: number): string {
  if (score >= 80) return "text-positive";
  if (score >= 60) return "text-primary";
  if (score >= 40) return "text-caution";
  return "text-negative";
}

export function SignalTable({ signals, loading }: SignalTableProps) {
  if (loading) {
    return (
      <div className="space-y-px">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-subtle bg-surface-1 overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="bg-surface-2/50">
            <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
              Time
            </th>
            <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
              Symbol
            </th>
            <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
              Direction
            </th>
            <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
              Score
            </th>
            <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
              Status
            </th>
            <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
              Entry
            </th>
            <th className="h-10 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-tt">
              R:R
            </th>
            <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-tt">
              Approval
            </th>
          </tr>
        </thead>
        <tbody>
          {signals.map((signal) => (
            <tr
              key={signal.signal_uid}
              className="h-11 border-b border-subtle last:border-0 transition-colors hover:bg-surface-2/30"
            >
              <td className="px-4 font-mono text-[12px] text-tt">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="hover:text-tp transition-colors"
                >
                  {formatRelativeTime(signal.created_at)}
                </Link>
              </td>
              <td className="px-4">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="font-mono text-[13px] font-medium text-primary hover:underline"
                >
                  {signal.symbol}
                </Link>
              </td>
              <td className="px-4">
                <span
                  className={cn(
                    "font-mono text-[13px] font-semibold",
                    signal.direction === "LONG"
                      ? "text-positive"
                      : "text-negative",
                  )}
                >
                  {signal.direction}
                </span>
              </td>
              <td className="px-4 text-right">
                <span
                  className={cn(
                    "font-mono text-[13px] font-medium tabular-nums",
                    scoreColor(signal.score_total),
                  )}
                >
                  {signal.score_total}
                </span>
              </td>
              <td className="px-4">
                <StatusBadge status={signal.status} size="sm" />
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                {formatPrice(signal.entry_price)}
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums text-tp">
                {formatRR(signal.planned_rr)}
              </td>
              <td className="px-4">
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
