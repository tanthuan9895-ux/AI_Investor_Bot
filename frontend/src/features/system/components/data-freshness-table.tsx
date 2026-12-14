"use client";

import { cn } from "cn";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/common/status-badge";
import { formatRelativeTime, formatNumber } from "@/lib/formatters";
import { useDataFreshness } from "../hooks/use-system";

function formatStaleness(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)}h`;
  return `${(seconds / 86400).toFixed(1)}d`;
}

export function DataFreshnessTable() {
  const { data: freshness, isLoading, error } = useDataFreshness();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Data Freshness</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Signal generation banner */}
        {!isLoading && freshness && (
          <div
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
              freshness.all_fresh
                ? "bg-success/10 text-success"
                : "bg-danger/10 text-danger",
            )}
          >
            {freshness.all_fresh ? (
              <>
                <CheckCircle className="size-4" />
                All data fresh — signal generation allowed
              </>
            ) : (
              <>
                <AlertTriangle className="size-4" />
                Stale data detected — signal generation blocked
              </>
            )}
          </div>
        )}

        {/* Signal generation status */}
        {!isLoading && freshness && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Signal generation:
            </span>
            <StatusBadge
              status={
                freshness.signal_generation_allowed ? "PASS" : "FAIL"
              }
              size="sm"
            />
          </div>
        )}

        {/* Table */}
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="text-sm text-danger">
            Failed to load data freshness
          </p>
        ) : freshness && freshness.details.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                    Symbol
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                    Timeframe
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                    Status
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                    Latest Data
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                    Staleness
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                    Max Allowed
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Candles
                  </th>
                  <th className="pb-2 text-xs font-medium text-muted-foreground text-right">
                    Gaps
                  </th>
                </tr>
              </thead>
              <tbody>
                {freshness.details.map((item) => (
                  <tr
                    key={`${item.symbol}-${item.timeframe}`}
                    className="border-b border-border/50 last:border-0"
                  >
                    <td className="py-2.5 pr-4 font-medium text-foreground">
                      {item.symbol}
                    </td>
                    <td className="py-2.5 pr-4 text-muted-foreground uppercase">
                      {item.timeframe}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge
                        status={item.is_fresh ? "FRESH" : "STALE"}
                        size="sm"
                      />
                    </td>
                    <td className="py-2.5 pr-4 text-muted-foreground">
                      {formatRelativeTime(item.latest_open_time)}
                    </td>
                    <td className="py-2.5 pr-4 text-muted-foreground">
                      {formatStaleness(item.staleness_seconds)}
                    </td>
                    <td className="py-2.5 pr-4 text-muted-foreground">
                      {formatStaleness(item.max_staleness_seconds)}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-muted-foreground">
                      {item.candle_count != null
                        ? formatNumber(item.candle_count)
                        : "--"}
                    </td>
                    <td className="py-2.5 text-right text-muted-foreground">
                      {item.gap_count != null
                        ? formatNumber(item.gap_count)
                        : "--"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No freshness data available
          </p>
        )}
      </CardContent>
    </Card>
  );
}
