"use client";

import Link from "next/link";
import { cn } from "cn";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";
import { formatRelativeTime, formatNumber } from "@/lib/formatters";
import type { Signal } from "@/types";

interface RecentSignalsProps {
  signals: Signal[] | undefined;
  loading: boolean;
}

export function RecentSignals({ signals, loading }: RecentSignalsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pending Signals</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded-md bg-muted"
              />
            ))}
          </div>
        ) : !signals || signals.length === 0 ? (
          <div className="flex h-32 items-center justify-center">
            <span className="text-sm text-muted-foreground">
              No pending signals
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {signals.slice(0, 5).map((signal) => (
              <Link
                key={signal.signal_uid}
                href={`/signals/${signal.signal_uid}`}
                className="flex items-center justify-between rounded-lg px-3 py-2 transition-colors hover:bg-muted/50"
              >
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium">{signal.symbol}</span>
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      signal.direction === "LONG"
                        ? "text-success"
                        : "text-danger"
                    )}
                  >
                    {signal.direction}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">
                    Score: {formatNumber(signal.score_total, 1)}
                  </span>
                  <StatusBadge status={signal.approval_status} size="sm" />
                  <span className="text-xs text-muted-foreground">
                    {formatRelativeTime(signal.created_at)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
