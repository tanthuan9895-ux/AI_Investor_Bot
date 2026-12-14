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
    <div className="bg-surface-1 border border-subtle rounded-lg">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          RECENT SIGNALS
        </span>
        <Link
          href="/signals"
          className="text-[11px] font-medium text-primary hover:text-primary-hover transition-colors"
        >
          View All &rarr;
        </Link>
      </div>

      {loading ? (
        <div className="space-y-0.5 px-4 pb-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-10 rounded-sm bg-surface-2/50",
                "bg-[length:200%_100%] animate-shimmer",
                "bg-gradient-to-r from-surface-2/50 via-surface-3/50 to-surface-2/50"
              )}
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
          <div className="grid grid-cols-[1fr_1fr_56px_56px_80px] gap-2 px-4 pb-2 border-b border-subtle">
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm">
              Time
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm">
              Symbol
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm">
              Dir
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm text-right">
              Score
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-tm text-right">
              Status
            </span>
          </div>

          {/* Rows */}
          {signals.slice(0, 8).map((signal) => (
            <Link
              key={signal.signal_uid}
              href={`/signals/${signal.signal_uid}`}
              className="grid grid-cols-[1fr_1fr_56px_56px_80px] gap-2 items-center px-4 h-10 transition-colors duration-fast hover:bg-surface-2/50"
            >
              <span className="font-mono text-[11px] text-tt tabular-nums truncate">
                {formatRelativeTime(signal.created_at)}
              </span>
              <span className="text-caption font-medium text-tp truncate">
                {signal.symbol}
              </span>
              <span
                className={cn(
                  "text-caption font-medium",
                  signal.direction === "LONG"
                    ? "text-positive"
                    : "text-negative"
                )}
              >
                {signal.direction}
              </span>
              <span className="font-mono text-caption text-tp tabular-nums text-right">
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
