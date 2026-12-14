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
    <div className="glass-panel p-5 space-y-4">
      <span className="label-text">Data Freshness</span>

      {/* Signal generation banner */}
      {!isLoading && freshness && (
        <div className={cn(
          "flex items-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-medium",
          freshness.all_fresh ? "bg-[var(--profit-muted)] text-[var(--profit)]" : "bg-[var(--loss-muted)] text-[var(--loss)]",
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
          <span className="text-[var(--text-muted)]">Signal generation:</span>
          <StatusBadge status={freshness.signal_generation_allowed ? "PASS" : "FAIL"} size="sm" />
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="text-[13px] text-[var(--loss)]">Failed to load data freshness</p>
      ) : freshness && freshness.details.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-[var(--bg-elevated)]/50 h-11">
                {["Symbol", "TF", "Status", "Latest", "Staleness", "Max", "Candles", "Gaps"].map((h, i) => (
                  <th key={h} className={cn(
                    "px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]",
                    i >= 6 ? "text-right" : "text-left",
                  )}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {freshness.details.map((item) => (
                <tr key={`${item.symbol}-${item.timeframe}`} className="border-b border-[var(--border-subtle)] last:border-0 h-12 hover:bg-[var(--glass-highlight)] transition-colors">
                  <td className="px-3 py-0 font-mono text-[13px] font-medium text-[var(--text-primary)]">{item.symbol}</td>
                  <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)] uppercase">{item.timeframe}</td>
                  <td className="px-3 py-0"><StatusBadge status={item.is_fresh ? "FRESH" : "STALE"} size="sm" /></td>
                  <td className="px-3 py-0 text-[11px] text-[var(--text-muted)]">{formatRelativeTime(item.latest_open_time)}</td>
                  <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)]">{formatStaleness(item.staleness_seconds)}</td>
                  <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)]">{formatStaleness(item.max_staleness_seconds)}</td>
                  <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)] text-right">{item.candle_count != null ? formatNumber(item.candle_count) : "--"}</td>
                  <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)] text-right">{item.gap_count != null ? formatNumber(item.gap_count) : "--"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[13px] text-[var(--text-secondary)]">No freshness data available</p>
      )}
    </div>
  );
}
