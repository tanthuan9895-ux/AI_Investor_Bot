"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/common/status-badge";
import { formatDateTime } from "@/lib/formatters";
import { Check, X } from "lucide-react";
import type { ReplaySignalListItem } from "@/types/replay";

interface ReplaySignalListProps {
  signals: ReplaySignalListItem[];
}

function BoolIcon({ value }: { value: boolean }) {
  return value ? (
    <Check className="size-4 text-[var(--profit)]" />
  ) : (
    <X className="size-4 text-[var(--text-muted)]" />
  );
}

function DirectionBadge({ direction }: { direction: string }) {
  const isLong = direction === "LONG";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium",
        isLong ? "bg-[var(--profit-muted)] text-[var(--profit)]" : "bg-[var(--loss-muted)] text-[var(--loss)]",
      )}
    >
      {direction}
    </span>
  );
}

export function ReplaySignalList({ signals }: ReplaySignalListProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="bg-[var(--bg-elevated)]/50 h-11 text-left">
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Time</th>
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Symbol</th>
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Direction</th>
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Status</th>
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Approval</th>
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] text-right">Score</th>
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] text-center">Trade</th>
            <th className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] text-center">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {signals.map((sig) => (
            <tr
              key={sig.signal_uid}
              className="border-b border-[var(--border-subtle)] transition-colors hover:bg-[var(--glass-highlight)] h-12"
            >
              <td className="px-3 py-0">
                <Link
                  href={`/replay/${sig.signal_uid}`}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline"
                >
                  {formatDateTime(sig.created_at)}
                </Link>
              </td>
              <td className="px-3 py-0">
                <Link
                  href={`/replay/${sig.signal_uid}`}
                  className="font-mono text-[13px] font-medium text-[var(--text-primary)] hover:underline"
                >
                  {sig.symbol}
                </Link>
              </td>
              <td className="px-3 py-0">
                <DirectionBadge direction={sig.direction} />
              </td>
              <td className="px-3 py-0">
                <StatusBadge status={sig.status} size="sm" />
              </td>
              <td className="px-3 py-0">
                <StatusBadge status={sig.approval_status} size="sm" />
              </td>
              <td className="px-3 py-0 text-right font-mono text-[13px] font-medium text-[var(--text-primary)]">
                {sig.score}
              </td>
              <td className="px-3 py-0 text-center">
                <BoolIcon value={sig.has_trade} />
              </td>
              <td className="px-3 py-0 text-center">
                <BoolIcon value={sig.has_outcome} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
