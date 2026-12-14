"use client";

import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatDateTime } from "@/lib/formatters";
import { useDataStats } from "../hooks/use-system";

export function DataStatsTable() {
  const { data: stats, isLoading, error } = useDataStats();

  const totalCandles =
    stats?.pairs.reduce((sum, p) => sum + p.candles, 0) ?? 0;
  const totalIndicators =
    stats?.pairs.reduce((sum, p) => sum + p.indicators, 0) ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Data Statistics</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="text-sm text-danger">Failed to load data statistics</p>
        ) : stats && stats.pairs.length > 0 ? (
          <>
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
                    <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                      Candles
                    </th>
                    <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                      Indicators
                    </th>
                    <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                      Earliest Date
                    </th>
                    <th className="pb-2 text-xs font-medium text-muted-foreground">
                      Latest Date
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.pairs.map((pair) => (
                    <tr
                      key={`${pair.symbol}-${pair.timeframe}`}
                      className="border-b border-border/50 last:border-0"
                    >
                      <td className="py-2.5 pr-4 font-medium text-foreground">
                        {pair.symbol}
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground uppercase">
                        {pair.timeframe}
                      </td>
                      <td className="py-2.5 pr-4 text-right text-muted-foreground">
                        {formatNumber(pair.candles)}
                      </td>
                      <td className="py-2.5 pr-4 text-right text-muted-foreground">
                        {formatNumber(pair.indicators)}
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {formatDateTime(pair.earliest)}
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {formatDateTime(pair.latest)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center gap-6 border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">
                Total candles:{" "}
                <span className="font-medium text-foreground">
                  {formatNumber(totalCandles)}
                </span>
              </span>
              <span className="text-xs text-muted-foreground">
                Total indicators:{" "}
                <span className="font-medium text-foreground">
                  {formatNumber(totalIndicators)}
                </span>
              </span>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            No data statistics available
          </p>
        )}
      </CardContent>
    </Card>
  );
}
