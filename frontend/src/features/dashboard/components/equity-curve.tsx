"use client";

import { useMemo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";
import { formatCurrency } from "@/lib/formatters";
import { chronological } from "@/lib/series";
import {
  usePortfolioHistory,
  useTradingConfig,
} from "@/features/portfolio/hooks/use-portfolio";
import type { DashboardData } from "@/types";

interface EquityCurveProps {
  data: DashboardData | undefined;
  loading: boolean;
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="glass-panel p-6">
      <span className="label-text">Portfolio Performance</span>
      <div className="flex h-64 items-center justify-center">{children}</div>
    </div>
  );
}

/** Equity from recorded portfolio snapshots (oldest → newest). Nothing is interpolated. */
export function EquityCurve({ data, loading }: EquityCurveProps) {
  const history = usePortfolioHistory(500);
  const { data: config } = useTradingConfig();

  const chartData = useMemo(
    () =>
      chronological(history.data?.snapshots, (s) => s.snapshot_at).map((s) => ({
        label: format(parseISO(s.snapshot_at), "MMM d HH:mm"),
        equity: s.equity,
      })),
    [history.data],
  );

  if (loading || history.isLoading) {
    return (
      <Frame>
        <span className="text-caption text-[var(--text-muted)] animate-pulse-soft">
          Loading chart...
        </span>
      </Frame>
    );
  }

  const currentEquity = data?.equity ?? null;
  if (chartData.length < 2 || currentEquity === null) {
    return (
      <Frame>
        <span className="text-caption text-[var(--text-muted)]">
          Equity curve will appear after at least two portfolio snapshots are recorded
        </span>
      </Frame>
    );
  }

  /* ---- Computed values: change vs the configured starting equity, if known ---- */
  const startingEquity = config?.paper_equity ?? null;
  const change = startingEquity !== null ? currentEquity - startingEquity : null;
  const changePct =
    change !== null && startingEquity ? ((change / startingEquity) * 100).toFixed(2) : null;
  const isPositive = change === null || change >= 0;

  const values = chartData.map((d) => d.equity);
  if (startingEquity !== null) values.push(startingEquity);
  const minY = Math.min(...values) * 0.995;
  const maxY = Math.max(...values) * 1.005;

  const gradientId = "equityCurveGradient";
  const lineColor = isPositive ? "var(--accent-violet)" : "var(--loss)";
  const gradientTop = isPositive
    ? "rgba(128, 87, 245, 0.25)"
    : "rgba(255, 100, 124, 0.25)";

  return (
    <div className="glass-panel p-6">
      {/* Header row */}
      <div className="flex items-start justify-between mb-5">
        <div>
          <span className="label-text block mb-2">Portfolio Performance</span>
          <span className="text-[32px] font-mono font-semibold tracking-tight text-[var(--text-primary)] leading-none">
            {formatCurrency(currentEquity)}
          </span>
        </div>

        {/* Trend badge (only when the starting equity is known) */}
        {change !== null && (
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-mono font-medium tabular-nums",
            isPositive
              ? "bg-[var(--profit-muted)] text-[var(--profit)]"
              : "bg-[var(--loss-muted)] text-[var(--loss)]"
          )}
        >
          {isPositive ? (
            <TrendingUp className="size-4" />
          ) : (
            <TrendingDown className="size-4" />
          )}
          <span>
            {isPositive ? "+" : ""}
            {changePct}%
          </span>
          <span className="text-[11px] opacity-70 ml-1">
            {isPositive ? "+" : ""}
            {formatCurrency(change)}
          </span>
        </div>
        )}
      </div>

      {/* Chart */}
      <div className="rounded-lg overflow-hidden bg-[var(--bg-deepest)] p-1">
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart
            data={chartData}
            margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={gradientTop} stopOpacity={1} />
                <stop
                  offset="100%"
                  stopColor={gradientTop}
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 3"
              stroke="var(--chart-grid)"
              vertical={false}
            />

            <XAxis
              dataKey="label"
              tick={{
                fontSize: 10,
                fill: "var(--text-muted)",
                fontFamily: "var(--font-mono)",
              }}
              axisLine={{ stroke: "var(--chart-grid)" }}
              tickLine={false}
            />

            <YAxis
              domain={[minY, maxY]}
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{
                fontSize: 10,
                fill: "var(--text-muted)",
                fontFamily: "var(--font-mono)",
              }}
              axisLine={false}
              tickLine={false}
              width={72}
            />

            {startingEquity !== null && (
            <ReferenceLine
              y={startingEquity}
              stroke="var(--text-muted)"
              strokeDasharray="4 4"
              strokeWidth={1}
              strokeOpacity={0.4}
              label={{
                value: formatCurrency(startingEquity, 0),
                position: "right",
                fill: "var(--text-muted)",
                fontSize: 10,
                fontFamily: "var(--font-mono)",
              }}
            />
            )}

            <Tooltip
              formatter={(value) => [
                formatCurrency(value as number),
                "Equity",
              ]}
              contentStyle={{
                background: "var(--glass-bg-strong)",
                backdropFilter: "blur(16px)",
                WebkitBackdropFilter: "blur(16px)",
                border: "1px solid var(--glass-border)",
                borderRadius: "var(--radius-lg)",
                fontSize: "12px",
                fontFamily: "var(--font-mono)",
                color: "var(--text-primary)",
                boxShadow: "var(--shadow-lg)",
              }}
              labelStyle={{
                color: "var(--text-tertiary)",
                fontSize: "10px",
              }}
              cursor={{
                stroke: "var(--accent-violet)",
                strokeWidth: 1,
                strokeDasharray: "4 4",
              }}
            />

            <Area
              type="monotone"
              dataKey="equity"
              stroke={lineColor}
              fill={`url(#${gradientId})`}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
