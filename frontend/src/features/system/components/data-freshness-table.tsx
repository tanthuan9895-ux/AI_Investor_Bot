"use client";

import { cn } from "cn";
import { AlertTriangle, CheckCircle } from "lucide-react";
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
    <div className="rounded-md border border-border bg-card p-3 space-y-2">
      <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Data Freshness</span>

      {/* Signal generation banner */}
      {!isLoading && freshness && (
        <div className={cn(
          "flex items-center gap-2 rounded-sm px-2 py-1.5 text-caption font-medium",
          freshness.all_fresh ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
        )}>
          {freshness.all_fresh ? (
            <><CheckCircle className="size-3.5" /> All data fresh &mdash; signal generation allowed</>
          ) : (
            <><AlertTriangle className="size-3.5" /> Stale data detected &mdash; signal generation blocked</>
          )}
        </div>
      )}

      {/* Signal status */}
      {!isLoading && freshness && (
        <div className="flex items-center gap-2 text-metadata">
          <span className="text-muted-foreground">Signal generation:</span>
          <StatusBadge status={freshness.signal_generation_allowed ? "PASS" : "FAIL"} size="sm" />
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="text-caption text-danger">Failed to load data freshness</p>
      ) : freshness && freshness.details.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/50">
                {["Symbol", "TF", "Status", "Latest", "Staleness", "Max", "Candles", "Gaps"].map((h, i) => (
                  <th key={h} className={cn(
                    "px-2 py-1 text-metadata font-medium uppercase tracking-wider text-muted-foreground",
                    i >= 6 ? "text-right" : "text-left",
                  )}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {freshness.details.map((item) => (
                <tr key={`${item.symbol}-${item.timeframe}`} className="border-b border-border/30 last:border-0 h-8">
                  <td className="px-2 py-0 font-data text-caption font-medium">{item.symbol}</td>
                  <td className="px-2 py-0 font-data text-metadata text-muted-foreground uppercase">{item.timeframe}</td>
                  <td className="px-2 py-0"><StatusBadge status={item.is_fresh ? "FRESH" : "STALE"} size="sm" /></td>
                  <td className="px-2 py-0 text-metadata text-muted-foreground">{formatRelativeTime(item.latest_open_time)}</td>
                  <td className="px-2 py-0 font-data text-metadata text-muted-foreground">{formatStaleness(item.staleness_seconds)}</td>
                  <td className="px-2 py-0 font-data text-metadata text-muted-foreground">{formatStaleness(item.max_staleness_seconds)}</td>
                  <td className="px-2 py-0 font-data text-metadata text-muted-foreground text-right">{item.candle_count != null ? formatNumber(item.candle_count) : "--"}</td>
                  <td className="px-2 py-0 font-data text-metadata text-muted-foreground text-right">{item.gap_count != null ? formatNumber(item.gap_count) : "--"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-caption text-muted-foreground">No freshness data available</p>
      )}
    </div>
  );
}
