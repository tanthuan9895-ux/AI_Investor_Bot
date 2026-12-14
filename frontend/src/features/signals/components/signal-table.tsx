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
  if (score >= 80) return "text-[var(--profit)]";
  if (score >= 60) return "text-[var(--accent-violet-bright)]";
  if (score >= 40) return "text-[var(--caution)]";
  return "text-[var(--loss)]";
}

export function SignalTable({ signals, loading }: SignalTableProps) {
  if (loading) {
    return (
      <div className="glass-panel p-4 space-y-px">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-md" />
        ))}
      </div>
    );
  }

  return (
    <div className="glass-panel overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="bg-[var(--bg-elevated)]/50">
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Time
            </th>
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Symbol
            </th>
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Direction
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Score
            </th>
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Status
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Entry
            </th>
            <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              R:R
            </th>
            <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Approval
            </th>
          </tr>
        </thead>
        <tbody>
          {signals.map((signal) => (
            <tr
              key={signal.signal_uid}
              className="h-12 border-b border-[var(--border-subtle)] last:border-0 transition-colors hover:bg-[var(--glass-highlight)]"
            >
              <td className="px-4 font-mono text-[12px] text-[var(--text-tertiary)]">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="hover:text-[var(--text-primary)] transition-colors"
                >
                  {formatRelativeTime(signal.created_at)}
                </Link>
              </td>
              <td className="px-4">
                <Link
                  href={`/signals/${signal.signal_uid}`}
                  className="font-mono text-[13px] font-medium text-[var(--accent-violet-bright)] hover:underline"
                >
                  {signal.symbol}
                </Link>
              </td>
              <td className="px-4">
                <span
                  className={cn(
                    "font-mono text-[13px] font-semibold",
                    signal.direction === "LONG"
                      ? "text-[var(--profit)]"
                      : "text-[var(--loss)]",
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
              <td className="px-4 text-right font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                {formatPrice(signal.entry_price)}
              </td>
              <td className="px-4 text-right font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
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
