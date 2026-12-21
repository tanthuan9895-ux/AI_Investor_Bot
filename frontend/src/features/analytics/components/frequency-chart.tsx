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
        label: `${MONTH_SHORT[m.month - 1]} ${m.year}${m.period_status === "IN_PROGRESS" ? "*" : ""}`,
        trades_opened: m.trades_opened,
        signals_generated: m.signals_generated,
      })) ?? [];

  const symbolEntries = data
    ? Object.entries(data.frequency_by_symbol).sort(([a], [b]) => a.localeCompare(b))
    : [];

  return (
    <div className="glass-panel p-5 space-y-4">
      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Trading Frequency Analysis</span>
      <p className="text-[11px] text-[var(--text-muted)]">
        Trades opened and signals generated per UTC month since the system&apos;s first recorded activity
        {data && data.months_excluded_before_first_activity > 0
          ? ` (${data.months_excluded_before_first_activity} earlier month(s) excluded — the system was not running)`
          : ""}
        . * = month in progress.
      </p>

      {/* Summary stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Avg / Month", value: loading ? "--" : formatNumber(data?.avg_trades_per_month, 1) },
          { label: "Total Trades", value: loading ? "--" : formatNumber(data?.total_trades) },
          { label: "Zero Months", value: loading ? "--" : formatNumber(data?.months_with_zero_trades), sub: data ? `of ${data.months_analyzed} active` : undefined },
          {
            label: "Sig to Exec",
            value: loading ? "--" : (data?.signal_to_execution_rate !== null && data?.signal_to_execution_rate !== undefined ? formatPercent(data.signal_to_execution_rate) : "--"),
            sub: "Overall rate",
          },
        ].map((stat) =>
          loading ? (
            <Skeleton key={stat.label} className="h-14 rounded-lg" />
          ) : (
            <div key={stat.label} className="glass-kpi !p-3">
              <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-tertiary)]">{stat.label}</span>
              <p className="font-mono text-[15px] font-semibold tabular-nums mt-1 text-[var(--text-primary)]">{stat.value}</p>
              {stat.sub && <span className="text-[10px] text-[var(--text-muted)]">{stat.sub}</span>}
            </div>
          ),
        )}
      </div>

      {/* Bar chart */}
      {loading ? (
        <Skeleton className="h-56 w-full rounded-lg" />
      ) : sortedChartData.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <span className="text-[13px] text-[var(--text-muted)]">No frequency data available yet.</span>
        </div>
      ) : (
        <div className="rounded-lg bg-[var(--bg-deepest)] p-3">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={sortedChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "var(--text-muted)" }}
                interval={0}
                angle={-30}
                textAnchor="end"
                height={45}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: "var(--text-muted)" }}
                width={35}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--bg-elevated)",
                  border: "1px solid var(--glass-border)",
                  borderRadius: "var(--radius-lg)",
                  fontSize: "11px",
                  fontFamily: "var(--font-mono)",
                  color: "var(--text-primary)",
                  boxShadow: "var(--glass-shadow)",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "10px", paddingTop: "4px" }} />
              <Bar dataKey="signals_generated" name="Signals" fill="var(--chart-volume)" radius={[2, 2, 0, 0]} />
              <Bar dataKey="trades_opened" name="Trades" fill="var(--chart-blue)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <p className="text-[10px] italic text-[var(--text-muted)]">
        Low trade frequency is normal. Never lower quality thresholds to increase frequency.
      </p>

      {/* By-symbol breakdown */}
      {!loading && symbolEntries.length > 0 && (
        <div className="space-y-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Frequency by Symbol</span>
          <div className="overflow-x-auto rounded-lg border border-[var(--glass-border)] overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-[var(--bg-elevated)]/50">
                  <th className="h-11 px-4 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Symbol</th>
                  <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Total</th>
                  <th className="h-11 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Avg / Mo</th>
                </tr>
              </thead>
              <tbody>
                {symbolEntries.map(([symbol, freq]) => (
                  <tr key={symbol} className="h-12 border-b border-[var(--border-subtle)] last:border-0 transition-colors hover:bg-[var(--glass-highlight)]">
                    <td className="px-4 font-mono text-[13px] font-medium text-[var(--text-primary)]">{symbol}</td>
                    <td className="px-4 font-mono text-[13px] tabular-nums text-right text-[var(--text-primary)]">{formatNumber(freq.total_trades)}</td>
                    <td className="px-4 font-mono text-[13px] tabular-nums text-right text-[var(--text-primary)]">{formatNumber(freq.avg_per_month, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* API note */}
      {!loading && data?.note && (
        <p className="rounded-lg bg-[var(--bg-elevated)] px-3 py-2 text-[10px] text-[var(--text-muted)] italic">{data.note}</p>
      )}
    </div>
  );
}
