"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { formatRelativeTime, formatNumber } from "@/lib/formatters";
import { Radio } from "lucide-react";
import type { Signal } from "@/types";

interface RecentSignalsProps {
  signals: Signal[] | undefined;
  loading: boolean;
}

export function RecentSignals({ signals, loading }: RecentSignalsProps) {
  return (
    <div className="glass-panel overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <span className="label-text">Recent Signals</span>
        <Link
          href="/signals"
          className="text-[11px] font-medium text-[var(--accent-violet)] hover:text-[var(--accent-violet-bright)] transition-colors"
        >
          View All &rarr;
        </Link>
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
      ) : !signals || signals.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No pending signals"
          description="Signals will appear here when the AI generates trade proposals."
          className="py-8"
        />
      ) : (
        <div>
          {/* Table header */}
          <div className="grid grid-cols-[1fr_1fr_56px_56px_80px] gap-2 px-5 pb-2 border-b border-[var(--border-subtle)]">
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Time
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Symbol
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Dir
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] text-right">
              Score
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] text-right">
              Status
            </span>
          </div>

          {/* Rows */}
          {signals.slice(0, 8).map((signal) => (
            <Link
              key={signal.signal_uid}
              href={`/signals/${signal.signal_uid}`}
              className={cn(
                "grid grid-cols-[1fr_1fr_56px_56px_80px] gap-2 items-center px-5 h-11",
                "transition-all duration-200",
                "hover:bg-[var(--glass-highlight)]",
                "border-b border-[var(--border-subtle)] last:border-b-0"
              )}
            >
              <span className="font-mono text-[11px] text-[var(--text-tertiary)] tabular-nums truncate">
                {formatRelativeTime(signal.created_at)}
              </span>
              <span className="text-caption font-medium text-[var(--text-primary)] truncate">
                {signal.symbol}
              </span>
              <span
                className={cn(
                  "text-caption font-semibold",
                  signal.direction === "LONG"
                    ? "text-[var(--profit)]"
                    : "text-[var(--loss)]"
                )}
              >
                {signal.direction}
              </span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums text-right">
                {formatNumber(signal.score_total, 1)}
              </span>
              <span className="flex justify-end">
                <StatusBadge status={signal.approval_status} size="sm" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
