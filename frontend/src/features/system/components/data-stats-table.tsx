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
    <div className="rounded-lg bg-surface-1 p-4 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Data Statistics</span>

      {isLoading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="text-[13px] text-negative">Failed to load data statistics</p>
      ) : stats && stats.pairs.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-subtle bg-surface-2/50">
                  {["Symbol", "TF", "Candles", "Indicators", "Earliest", "Latest"].map((h, i) => (
                    <th key={h} className={cn(
                      "px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm",
                      i === 2 || i === 3 ? "text-right" : "text-left",
                    )}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.pairs.map((pair) => (
                  <tr key={`${pair.symbol}-${pair.timeframe}`} className="border-b border-subtle/50 last:border-0 h-11">
                    <td className="px-2 py-0 font-mono text-[13px] font-medium text-tp">{pair.symbol}</td>
                    <td className="px-2 py-0 font-mono text-[11px] text-tm uppercase">{pair.timeframe}</td>
                    <td className="px-2 py-0 font-mono text-[11px] text-tm text-right">{formatNumber(pair.candles)}</td>
                    <td className="px-2 py-0 font-mono text-[11px] text-tm text-right">{formatNumber(pair.indicators)}</td>
                    <td className="px-2 py-0 text-[11px] text-tm">{formatDateTime(pair.earliest)}</td>
                    <td className="px-2 py-0 text-[11px] text-tm">{formatDateTime(pair.latest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-4 border-t border-subtle/50 pt-3">
            <span className="text-[11px] text-tm">
              Total candles: <span className="font-mono font-medium text-tp">{formatNumber(totalCandles)}</span>
            </span>
            <span className="text-[11px] text-tm">
              Total indicators: <span className="font-mono font-medium text-tp">{formatNumber(totalIndicators)}</span>
            </span>
          </div>
        </>
      ) : (
        <p className="text-[13px] text-ts">No data statistics available</p>
      )}
    </div>
  );
}
