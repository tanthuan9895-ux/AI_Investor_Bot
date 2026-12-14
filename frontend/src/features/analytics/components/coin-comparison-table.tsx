"use client";

import { cn } from "@/lib/utils";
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
    <span className={cn("font-mono text-[13px] tabular-nums", isEmpty ? "text-tm" : (className ?? "text-tp"))}>
      {value}
    </span>
  );
}

function PnlCell({ value }: { value: number }) {
  const formatted = formatPnl(value);
  return <CellValue value={formatted} className={value > 0 ? "text-positive" : value < 0 ? "text-negative" : undefined} />;
}

function InsufficientSampleBadge() {
  return (
    <span className="inline-flex items-center gap-0.5 text-[10px] text-caution">
      <AlertTriangle className="size-3" />
      Low sample
    </span>
  );
}

export function CoinComparisonTable({ data, loading }: CoinComparisonTableProps) {
  const coins = data?.coins ?? {};
  const coinEntries = Object.entries(coins).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="rounded-lg border border-subtle bg-surface-1 p-5 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-tt">Per-Coin Comparison</span>
      <p className="text-[11px] text-tm">Side-by-side performance breakdown by trading pair</p>

      {loading ? (
        <div className="space-y-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : coinEntries.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-tm">
          No coin data available for this month.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-subtle overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-surface-2/50">
                {["Coin", "Trades", "Win%", "PnL", "PF", "Avg R", "Max DD", "Expect.", "Sample"].map((h, i) => (
                  <th key={h} className={cn(
                    "h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-tt",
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
                  <tr key={symbol} className="h-11 border-b border-subtle last:border-0 transition-colors hover:bg-surface-2/30">
                    <td className="px-4 font-mono text-[13px] font-medium text-tp">{symbol}</td>
                    <td className="px-4 text-right"><CellValue value={formatNumber(perf.trades)} /></td>
                    <td className="px-4 text-right">
                      {hasNoTrades ? <CellValue value="--" /> : insufficientSample ? <InsufficientSampleBadge /> : (
                        <CellValue value={formatPercent(perf.win_rate)} className={perf.win_rate !== null && perf.win_rate >= 50 ? "text-positive" : "text-negative"} />
                      )}
                    </td>
                    <td className="px-4 text-right">
                      {hasNoTrades ? <CellValue value="--" /> : <PnlCell value={perf.net_pnl} />}
                    </td>
                    <td className="px-4 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatProfitFactor(perf.profit_factor)} />}
                    </td>
                    <td className="px-4 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatRR(perf.avg_r_multiple)} />}
                    </td>
                    <td className="px-4 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatPercent(perf.max_drawdown_pct)} className="text-negative" />}
                    </td>
                    <td className="px-4 text-right">
                      {hasNoTrades || insufficientSample ? <CellValue value="--" /> : <CellValue value={formatCurrency(perf.expectancy)} />}
                    </td>
                    <td className="px-4 text-right">
                      <CellValue value={formatNumber(perf.sample_size)} className={insufficientSample ? "text-caution" : undefined} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[10px] italic text-tm">
        Metrics hidden for coins with &lt; 10 trades to prevent misleading conclusions.
      </p>
    </div>
  );
}
