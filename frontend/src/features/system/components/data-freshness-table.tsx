"use client";

import { cn } from "@/lib/utils";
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
    <div className="rounded-lg bg-surface-1 p-4 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Data Freshness</span>

      {/* Signal generation banner */}
      {!isLoading && freshness && (
        <div className={cn(
          "flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium",
          freshness.all_fresh ? "bg-positive-muted text-positive" : "bg-negative-muted text-negative",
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
        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-tm">Signal generation:</span>
          <StatusBadge status={freshness.signal_generation_allowed ? "PASS" : "FAIL"} size="sm" />
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="text-[13px] text-negative">Failed to load data freshness</p>
      ) : freshness && freshness.details.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-subtle bg-surface-2/50">
                {["Symbol", "TF", "Status", "Latest", "Staleness", "Max", "Candles", "Gaps"].map((h, i) => (
                  <th key={h} className={cn(
                    "px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm",
                    i >= 6 ? "text-right" : "text-left",
                  )}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {freshness.details.map((item) => (
                <tr key={`${item.symbol}-${item.timeframe}`} className="border-b border-subtle/50 last:border-0 h-11">
                  <td className="px-2 py-0 font-mono text-[13px] font-medium text-tp">{item.symbol}</td>
                  <td className="px-2 py-0 font-mono text-[11px] text-tm uppercase">{item.timeframe}</td>
                  <td className="px-2 py-0"><StatusBadge status={item.is_fresh ? "FRESH" : "STALE"} size="sm" /></td>
                  <td className="px-2 py-0 text-[11px] text-tm">{formatRelativeTime(item.latest_open_time)}</td>
                  <td className="px-2 py-0 font-mono text-[11px] text-tm">{formatStaleness(item.staleness_seconds)}</td>
                  <td className="px-2 py-0 font-mono text-[11px] text-tm">{formatStaleness(item.max_staleness_seconds)}</td>
                  <td className="px-2 py-0 font-mono text-[11px] text-tm text-right">{item.candle_count != null ? formatNumber(item.candle_count) : "--"}</td>
                  <td className="px-2 py-0 font-mono text-[11px] text-tm text-right">{item.gap_count != null ? formatNumber(item.gap_count) : "--"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[13px] text-ts">No freshness data available</p>
      )}
    </div>
  );
}
