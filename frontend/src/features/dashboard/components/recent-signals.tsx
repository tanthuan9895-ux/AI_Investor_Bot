"use client";

import Link from "next/link";
import { cn } from "cn";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";
import { formatRelativeTime, formatNumber } from "@/lib/formatters";
import type { Signal } from "@/types";

interface RecentSignalsProps {
  signals: Signal[] | undefined;
  loading: boolean;
}

export function RecentSignals({ signals, loading }: RecentSignalsProps) {
  return (
    <Card size="sm">
      <CardContent className="pt-3 pb-2 px-0">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] px-3 block mb-2">
          RECENT SIGNALS
        </span>

        {loading ? (
          <div className="space-y-0.5 px-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-sm bg-surface-elevated"
              />
            ))}
          </div>
        ) : !signals || signals.length === 0 ? (
          <div className="flex h-20 items-center justify-center">
            <span className="text-metadata text-[var(--text-muted)]">
              No pending signals
            </span>
          </div>
        ) : (
          <div>
            {/* Table header */}
            <div className="grid grid-cols-[1fr_1fr_56px_56px_80px] gap-2 px-3 pb-1 border-b border-[var(--border)]">
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Time</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Symbol</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Dir</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] text-right">Score</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] text-right">Status</span>
            </div>

            {signals.slice(0, 8).map((signal) => (
              <Link
                key={signal.signal_uid}
                href={`/signals/${signal.signal_uid}`}
                className="grid grid-cols-[1fr_1fr_56px_56px_80px] gap-2 items-center px-3 h-9 transition-colors hover:bg-surface-elevated/60"
              >
                <span className="font-mono text-metadata text-muted-foreground tabular-nums truncate">
                  {formatRelativeTime(signal.created_at)}
                </span>
                <span className="text-caption font-medium text-foreground truncate">
                  {signal.symbol}
                </span>
                <span
                  className={cn(
                    "text-caption font-medium",
                    signal.direction === "LONG"
                      ? "text-success"
                      : "text-danger"
                  )}
                >
                  {signal.direction}
                </span>
                <span className="font-mono text-caption text-foreground tabular-nums text-right">
                  {formatNumber(signal.score_total, 1)}
                </span>
                <span className="flex justify-end">
                  <StatusBadge status={signal.approval_status} size="sm" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
