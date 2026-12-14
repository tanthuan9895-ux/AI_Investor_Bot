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
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatPercent } from "@/lib/formatters";
import type { TradingFrequency } from "@/types";

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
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
    ? Object.entries(data.frequency_by_symbol).sort(([a], [b]) => a.localeCompare(b))
    : [];

  return (
    <div className="rounded-md border border-border bg-card p-3 space-y-3">
      <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Trading Frequency Analysis</span>
      <p className="text-metadata text-muted-foreground">Trade volume and signal generation over time</p>

      {/* Summary stats — compact */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Avg / Month", value: loading ? "--" : formatNumber(data?.avg_trades_per_month, 1) },
          { label: "Total Trades", value: loading ? "--" : formatNumber(data?.total_trades) },
          { label: "Zero Months", value: loading ? "--" : formatNumber(data?.months_with_zero_trades) },
          {
            label: "Sig to Exec",
            value: loading ? "--" : (data?.signal_to_execution_rate !== null && data?.signal_to_execution_rate !== undefined ? formatPercent(data.signal_to_execution_rate) : "--"),
            sub: "Overall rate",
          },
        ].map((stat) =>
          loading ? (
            <Skeleton key={stat.label} className="h-12" />
          ) : (
            <div key={stat.label} className="rounded-sm border border-border/50 px-2 py-1.5">
              <span className="text-metadata text-muted-foreground uppercase tracking-wider">{stat.label}</span>
              <p className="font-data text-body-sm font-semibold mt-0.5">{stat.value}</p>
              {stat.sub && <span className="text-metadata text-muted-foreground">{stat.sub}</span>}
            </div>
          ),
        )}
      </div>

      {/* Bar chart — dark bg */}
      {loading ? (
        <Skeleton className="h-56 w-full" />
      ) : sortedChartData.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <span className="text-caption text-muted-foreground">No frequency data available yet.</span>
        </div>
      ) : (
        <div className="rounded-sm bg-background/50 p-2">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={sortedChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(30, 41, 59, 0.4)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "var(--text-muted, #475569)" }}
                interval={0}
                angle={-30}
                textAnchor="end"
                height={45}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: "var(--text-muted, #475569)" }}
                width={35}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--card, #0F1629)",
                  border: "1px solid var(--border, rgba(30,41,59,0.5))",
                  borderRadius: "4px",
                  fontSize: "11px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "10px", paddingTop: "4px" }} />
              <Bar dataKey="signals_generated" name="Signals" fill="hsl(220, 15%, 50%)" radius={[2, 2, 0, 0]} />
              <Bar dataKey="trades_opened" name="Trades" fill="hsl(217, 91%, 60%)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <p className="text-metadata text-muted-foreground">
        Low trade frequency is normal. Never lower quality thresholds to increase frequency.
      </p>

      {/* By-symbol breakdown */}
      {!loading && symbolEntries.length > 0 && (
        <div>
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Frequency by Symbol</span>
          <div className="overflow-x-auto mt-1">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50">
                  <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Symbol</th>
                  <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Total</th>
                  <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Avg / Mo</th>
                </tr>
              </thead>
              <tbody>
                {symbolEntries.map(([symbol, freq]) => (
                  <tr key={symbol} className="border-b border-border/30 last:border-0 h-7">
                    <td className="px-2 py-0 font-data text-caption font-medium">{symbol}</td>
                    <td className="px-2 py-0 font-data text-caption text-right">{formatNumber(freq.total_trades)}</td>
                    <td className="px-2 py-0 font-data text-caption text-right">{formatNumber(freq.avg_per_month, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* API note */}
      {!loading && data?.note && (
        <p className="rounded-sm bg-muted/20 px-2 py-1.5 text-metadata text-muted-foreground italic">{data.note}</p>
      )}
    </div>
  );
}
