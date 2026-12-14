"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { StatCard } from "@/components/common/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatPercent } from "@/lib/formatters";
import type { TradingFrequency } from "@/types";

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

interface FrequencyChartProps {
  data: TradingFrequency | undefined;
  loading: boolean;
}

export function FrequencyChart({ data, loading }: FrequencyChartProps) {
  const sortedChartData =
    data?.monthly_breakdown
      .slice()
      .sort((a, b) => a.year - b.year || a.month - b.month)
      .map((m) => ({
        label: `${MONTH_SHORT[m.month - 1]} ${m.year}`,
        trades_opened: m.trades_opened,
        signals_generated: m.signals_generated,
      })) ?? [];

  const symbolEntries = data
    ? Object.entries(data.frequency_by_symbol).sort(([a], [b]) =>
        a.localeCompare(b),
      )
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Trading Frequency Analysis</CardTitle>
        <CardDescription>
          Trade volume and signal generation over time
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Summary stats */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard
            title="Avg Trades / Month"
            value={
              loading
                ? "--"
                : formatNumber(data?.avg_trades_per_month, 1)
            }
            loading={loading}
          />
          <StatCard
            title="Total Trades"
            value={loading ? "--" : formatNumber(data?.total_trades)}
            loading={loading}
          />
          <StatCard
            title="Zero-Trade Months"
            value={
              loading
                ? "--"
                : formatNumber(data?.months_with_zero_trades)
            }
            loading={loading}
          />
          <StatCard
            title="Signal to Execution"
            value={
              loading
                ? "--"
                : data?.signal_to_execution_rate !== null &&
                    data?.signal_to_execution_rate !== undefined
                  ? formatPercent(data.signal_to_execution_rate)
                  : "--"
            }
            loading={loading}
            subtitle="Overall rate"
          />
        </div>

        {/* Bar chart */}
        {loading ? (
          <Skeleton className="h-64 w-full" />
        ) : sortedChartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center">
            <span className="text-sm text-muted-foreground">
              No frequency data available yet.
            </span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={sortedChartData}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--color-border, #333)"
              />
              <XAxis
                dataKey="label"
                tick={{
                  fontSize: 11,
                  fill: "var(--color-muted-foreground, #888)",
                }}
                interval={0}
                angle={-30}
                textAnchor="end"
                height={50}
              />
              <YAxis
                allowDecimals={false}
                tick={{
                  fontSize: 12,
                  fill: "var(--color-muted-foreground, #888)",
                }}
                width={40}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--color-card, #1a1a1a)",
                  border: "1px solid var(--color-border, #333)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
              />
              <Bar
                dataKey="signals_generated"
                name="Signals Generated"
                fill="hsl(220, 15%, 50%)"
                radius={[2, 2, 0, 0]}
              />
              <Bar
                dataKey="trades_opened"
                name="Trades Opened"
                fill="hsl(217, 91%, 60%)"
                radius={[2, 2, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}

        {/* Note */}
        <p className="mt-4 text-xs text-muted-foreground">
          Low trade frequency is normal when market conditions do not satisfy
          the strategy. Never lower quality thresholds to increase frequency.
        </p>

        {/* By-symbol breakdown */}
        {!loading && symbolEntries.length > 0 && (
          <div className="mt-6">
            <h4 className="mb-3 text-sm font-medium text-foreground">
              Frequency by Symbol
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border">
                    <th className="pb-2 pr-6 text-xs font-medium text-muted-foreground">
                      Symbol
                    </th>
                    <th className="pb-2 pr-6 text-xs font-medium text-muted-foreground text-right">
                      Total Trades
                    </th>
                    <th className="pb-2 text-xs font-medium text-muted-foreground text-right">
                      Avg / Month
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {symbolEntries.map(([symbol, freq]) => (
                    <tr
                      key={symbol}
                      className="border-b border-border/50 last:border-0"
                    >
                      <td className="py-2 pr-6 text-sm font-medium">
                        {symbol}
                      </td>
                      <td className="py-2 pr-6 text-right text-sm tabular-nums">
                        {formatNumber(freq.total_trades)}
                      </td>
                      <td className="py-2 text-right text-sm tabular-nums">
                        {formatNumber(freq.avg_per_month, 1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* API note */}
        {!loading && data?.note && (
          <p className="mt-4 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground italic">
            {data.note}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
