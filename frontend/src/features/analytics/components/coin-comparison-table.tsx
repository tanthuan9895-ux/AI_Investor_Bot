"use client";

import { cn } from "cn";
import { AlertTriangle } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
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

function CellValue({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const isEmpty = value === "--";
  return (
    <span
      className={cn(
        "text-sm tabular-nums",
        isEmpty ? "text-muted-foreground" : className,
      )}
    >
      {value}
    </span>
  );
}

function PnlCell({ value }: { value: number }) {
  const formatted = formatPnl(value);
  return (
    <CellValue
      value={formatted}
      className={value > 0 ? "text-success" : value < 0 ? "text-danger" : ""}
    />
  );
}

function InsufficientSampleBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-[0.6875rem] font-medium text-warning">
      <AlertTriangle className="size-3" />
      Insufficient sample
    </span>
  );
}

export function CoinComparisonTable({
  data,
  loading,
}: CoinComparisonTableProps) {
  const coins = data?.coins ?? {};
  const coinEntries = Object.entries(coins).sort(
    ([a], [b]) => a.localeCompare(b),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Per-Coin Comparison</CardTitle>
        <CardDescription>
          Side-by-side performance breakdown by trading pair
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : coinEntries.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No coin data available for this month.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                    Coin
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Trades
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Win Rate
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Net PnL
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Profit Factor
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Avg R
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Max DD
                  </th>
                  <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                    Expectancy
                  </th>
                  <th className="pb-2 text-xs font-medium text-muted-foreground text-right">
                    Sample
                  </th>
                </tr>
              </thead>
              <tbody>
                {coinEntries.map(([symbol, perf]: [string, CoinPerformance]) => {
                  const hasNoTrades = perf.trades === 0;
                  const insufficientSample =
                    !hasNoTrades && perf.sample_size < MIN_SAMPLE_SIZE;

                  return (
                    <tr
                      key={symbol}
                      className="border-b border-border/50 last:border-0"
                    >
                      <td className="py-3 pr-4">
                        <span className="text-sm font-medium">{symbol}</span>
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <CellValue value={formatNumber(perf.trades)} />
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {hasNoTrades ? (
                          <CellValue value="--" />
                        ) : insufficientSample ? (
                          <InsufficientSampleBadge />
                        ) : (
                          <CellValue
                            value={formatPercent(perf.win_rate)}
                            className={
                              perf.win_rate !== null && perf.win_rate >= 50
                                ? "text-success"
                                : "text-danger"
                            }
                          />
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {hasNoTrades ? (
                          <CellValue value="--" />
                        ) : (
                          <PnlCell value={perf.net_pnl} />
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {hasNoTrades ? (
                          <CellValue value="--" />
                        ) : insufficientSample ? (
                          <CellValue value="--" />
                        ) : (
                          <CellValue
                            value={formatProfitFactor(perf.profit_factor)}
                          />
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {hasNoTrades ? (
                          <CellValue value="--" />
                        ) : insufficientSample ? (
                          <CellValue value="--" />
                        ) : (
                          <CellValue value={formatRR(perf.avg_r_multiple)} />
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {hasNoTrades ? (
                          <CellValue value="--" />
                        ) : insufficientSample ? (
                          <CellValue value="--" />
                        ) : (
                          <CellValue
                            value={formatPercent(perf.max_drawdown_pct)}
                            className="text-danger"
                          />
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {hasNoTrades ? (
                          <CellValue value="--" />
                        ) : insufficientSample ? (
                          <CellValue value="--" />
                        ) : (
                          <CellValue
                            value={formatCurrency(perf.expectancy)}
                          />
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <CellValue
                          value={formatNumber(perf.sample_size)}
                          className={
                            insufficientSample ? "text-warning" : undefined
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
      <CardFooter>
        <p className="text-xs text-muted-foreground">
          Do not rank coins as good/bad based on insufficient samples (&lt; 10
          trades). Metrics for coins with fewer than 10 trades are hidden to
          prevent misleading conclusions.
        </p>
      </CardFooter>
    </Card>
  );
}
