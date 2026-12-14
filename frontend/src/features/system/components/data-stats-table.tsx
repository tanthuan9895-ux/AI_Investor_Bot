"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatDateTime } from "@/lib/formatters";
import { useDataStats } from "../hooks/use-system";
import { cn } from "@/lib/utils";

export function DataStatsTable() {
  const { data: stats, isLoading, error } = useDataStats();

  const totalCandles = stats?.pairs.reduce((sum, p) => sum + p.candles, 0) ?? 0;
  const totalIndicators = stats?.pairs.reduce((sum, p) => sum + p.indicators, 0) ?? 0;

  return (
    <div className="glass-panel p-5 space-y-4">
      <span className="label-text">Data Statistics</span>

      {isLoading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="text-[13px] text-[var(--loss)]">Failed to load data statistics</p>
      ) : stats && stats.pairs.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[var(--bg-elevated)]/50 h-11">
                  {["Symbol", "TF", "Candles", "Indicators", "Earliest", "Latest"].map((h, i) => (
                    <th key={h} className={cn(
                      "px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]",
                      i === 2 || i === 3 ? "text-right" : "text-left",
                    )}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.pairs.map((pair) => (
                  <tr key={`${pair.symbol}-${pair.timeframe}`} className="border-b border-[var(--border-subtle)] last:border-0 h-12 hover:bg-[var(--glass-highlight)] transition-colors">
                    <td className="px-3 py-0 font-mono text-[13px] font-medium text-[var(--text-primary)]">{pair.symbol}</td>
                    <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)] uppercase">{pair.timeframe}</td>
                    <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)] text-right">{formatNumber(pair.candles)}</td>
                    <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)] text-right">{formatNumber(pair.indicators)}</td>
                    <td className="px-3 py-0 text-[11px] text-[var(--text-muted)]">{formatDateTime(pair.earliest)}</td>
                    <td className="px-3 py-0 text-[11px] text-[var(--text-muted)]">{formatDateTime(pair.latest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-4 border-t border-[var(--border-subtle)] pt-3">
            <span className="text-[11px] text-[var(--text-muted)]">
              Total candles: <span className="font-mono font-medium text-[var(--text-primary)]">{formatNumber(totalCandles)}</span>
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              Total indicators: <span className="font-mono font-medium text-[var(--text-primary)]">{formatNumber(totalIndicators)}</span>
            </span>
          </div>
        </>
      ) : (
        <p className="text-[13px] text-[var(--text-secondary)]">No data statistics available</p>
      )}
    </div>
  );
}
