"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatDateTime } from "@/lib/formatters";
import { useDataStats } from "../hooks/use-system";
import { cn } from "cn";

export function DataStatsTable() {
  const { data: stats, isLoading, error } = useDataStats();

  const totalCandles = stats?.pairs.reduce((sum, p) => sum + p.candles, 0) ?? 0;
  const totalIndicators = stats?.pairs.reduce((sum, p) => sum + p.indicators, 0) ?? 0;

  return (
    <div className="rounded-md border border-border bg-card p-3 space-y-2">
      <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Data Statistics</span>

      {isLoading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="text-caption text-danger">Failed to load data statistics</p>
      ) : stats && stats.pairs.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50">
                  {["Symbol", "TF", "Candles", "Indicators", "Earliest", "Latest"].map((h, i) => (
                    <th key={h} className={cn(
                      "px-2 py-1 text-metadata font-medium uppercase tracking-wider text-muted-foreground",
                      i === 2 || i === 3 ? "text-right" : "text-left",
                    )}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.pairs.map((pair) => (
                  <tr key={`${pair.symbol}-${pair.timeframe}`} className="border-b border-border/30 last:border-0 h-8">
                    <td className="px-2 py-0 font-data text-caption font-medium">{pair.symbol}</td>
                    <td className="px-2 py-0 font-data text-metadata text-muted-foreground uppercase">{pair.timeframe}</td>
                    <td className="px-2 py-0 font-data text-metadata text-muted-foreground text-right">{formatNumber(pair.candles)}</td>
                    <td className="px-2 py-0 font-data text-metadata text-muted-foreground text-right">{formatNumber(pair.indicators)}</td>
                    <td className="px-2 py-0 text-metadata text-muted-foreground">{formatDateTime(pair.earliest)}</td>
                    <td className="px-2 py-0 text-metadata text-muted-foreground">{formatDateTime(pair.latest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-4 border-t border-border/30 pt-2">
            <span className="text-metadata text-muted-foreground">
              Total candles: <span className="font-data font-medium text-foreground">{formatNumber(totalCandles)}</span>
            </span>
            <span className="text-metadata text-muted-foreground">
              Total indicators: <span className="font-data font-medium text-foreground">{formatNumber(totalIndicators)}</span>
            </span>
          </div>
        </>
      ) : (
        <p className="text-caption text-muted-foreground">No data statistics available</p>
      )}
    </div>
  );
}
