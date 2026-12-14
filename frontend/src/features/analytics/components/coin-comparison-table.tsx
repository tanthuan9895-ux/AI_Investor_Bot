"use client";

import { cn } from "cn";
import { AlertTriangle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNumber,
  formatPercent,
  formatPnl,
  formatRR,
  formatCurrency,
} from "@/lib/formatters";
import type { CoinComparison, CoinPerformance } from "@/types";

interface CoinComparisonTableProps {
  data: CoinComparison | undefined;
  loading: boolean;
}

const MIN_SAMPLE_SIZE = 10;

function formatProfitFactor(value: number | null | undefined): string {
  if (value === null || value === undefined) return "--";
  return value.toFixed(2);
}

function CellValue({ value, className }: { value: string; className?: string }) {
  const isEmpty = value === "--";
  return (
    <span className={cn("font-data text-caption", isEmpty ? "text-muted-foreground" : className)}>
      {value}
    </span>
  );
}

function PnlCell({ value }: { value: number }) {
  const formatted = formatPnl(value);
  return <CellValue value={formatted} className={value > 0 ? "text-success" : value < 0 ? "text-danger" : ""} />;
}

function InsufficientSampleBadge() {
  return (
    <span className="inline-flex items-center gap-0.5 text-metadata text-warning">
      <AlertTriangle className="size-3" />
      Low sample
    </span>
  );
}

export function CoinComparisonTable({ data, loading }: CoinComparisonTableProps) {
  const coins = data?.coins ?? {};
  const coinEntries = Object.entries(coins).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="rounded-md border border-border bg-card p-3 space-y-2">
      <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Per-Coin Comparison</span>
      <p className="text-metadata text-muted-foreground">Side-by-side performance breakdown by trading pair</p>

      {loading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      ) : coinEntries.length === 0 ? (
        <p className="py-6 text-center text-caption text-muted-foreground">
          No coin data available for this month.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/50">
                {["Coin", "Trades", "Win%", "PnL", "PF", "Avg R", "Max DD", "Expect.", "Sample"].map((h, i) => (
                  <th key={h} className={cn(
                    "px-2 py-1 text-metadata font-medium uppercase tracking-wider text-muted-foreground",
                    i >= 1 ? "text-right" : "text-left",
                  )}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {coinEntries.map(([symbol, perf]: [string, CoinPerformance]) => {
                const hasNoTrades = perf.trades === 0;
                const insufficientSample = !hasNoTrades && perf.sample_size < MIN_SAMPLE_SIZE;

                return (
                  <tr key={symbol} className="border-b border-border/30 last:border-0 h-8">
                    <td className="px-2 py-0 font-data text-caption font-medium">{symbol}</td>
                    <td className="px-2 py-0 text-right"><CellValue value={formatNumber(perf.trades)} /></td>
                    <td className="px-2 py-0 text-right">
                      {hasNoTrades ? <CellValue value="--" /> : insufficientSample ? <InsufficientSampleBadge /> : (
                        <CellValue value={formatPercent(perf.win_rate)} className={perf.win_rate !== null && perf.win_rate >= 50 ? "text-success" : "text-danger"} />
                      )}
                    </td>
                    <td className="px-2 py-0 text-right">
                      {hasNoTrades ? <CellValue value="--" /> : <PnlCell value={perf.net_pnl} />}
                    </td>
                    <td className="px-2 py-0 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatProfitFactor(perf.profit_factor)} />}
                    </td>
                    <td className="px-2 py-0 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatRR(perf.avg_r_multiple)} />}
                    </td>
                    <td className="px-2 py-0 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatPercent(perf.max_drawdown_pct)} className="text-danger" />}
                    </td>
                    <td className="px-2 py-0 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatCurrency(perf.expectancy)} />}
                    </td>
                    <td className="px-2 py-0 text-right">
                      <CellValue value={formatNumber(perf.sample_size)} className={insufficientSample ? "text-warning" : undefined} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-metadata text-muted-foreground">
        Metrics hidden for coins with &lt; 10 trades to prevent misleading conclusions.
      </p>
    </div>
  );
}
