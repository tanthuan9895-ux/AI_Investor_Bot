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
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/formatters";
import { format, parseISO } from "date-fns";
import { chronological } from "@/lib/series";
import { usePortfolioHistory, useTradingConfig } from "../hooks/use-portfolio";

export function EquityChart() {
  const { data, isLoading, isError, refetch } = usePortfolioHistory();
  const { data: config } = useTradingConfig();

  const startingEquity = config?.paper_equity ?? null;

  const chartData = useMemo(() => {
    // API returns newest first; the chart must run oldest → newest.
    return chronological(data?.snapshots, (s) => s.snapshot_at).map((snap) => ({
      date: snap.snapshot_at,
      label: format(parseISO(snap.snapshot_at), "MMM d HH:mm"),
      equity: snap.equity,
    }));
  }, [data]);

  const isAbove = useMemo(() => {
    if (chartData.length === 0 || startingEquity === null) return true;
    return chartData[chartData.length - 1].equity >= startingEquity;
  }, [chartData, startingEquity]);

  if (isLoading) {
    return (
      <div className="glass-panel p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Equity Curve
        </span>
        <Skeleton className="h-56 w-full rounded-md" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="glass-panel p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Equity Curve
        </span>
        <ErrorState
          title="Failed to load equity history"
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <div className="glass-panel p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Equity Curve
        </span>
        <EmptyState
          title="No equity history"
          description="The equity curve will appear after portfolio snapshots are recorded."
        />
      </div>
    );
  }

  const allEquities = chartData.map((d) => d.equity);
  const bounds = startingEquity !== null ? [startingEquity, ...allEquities] : allEquities;
  const minY = Math.min(...bounds) * 0.98;
  const maxY = Math.max(...bounds) * 1.02;

  const strokeColor = isAbove
    ? "var(--chart-profit)"
    : "var(--chart-loss)";
  const fillColor = isAbove
    ? "var(--chart-profit)"
    : "var(--chart-loss)";

  return (
    <div className="glass-panel p-5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Equity Curve
        </span>
        <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
          Paper Trading -- Simulated
        </span>
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={chartData}>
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
            interval="preserveStartEnd"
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
            width={72}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value) => [
              formatCurrency(value as number),
              "Equity",
            ]}
            labelFormatter={(label) => `${label}`}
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
          {startingEquity !== null && (
            <ReferenceLine
              y={startingEquity}
              stroke="var(--text-muted)"
              strokeDasharray="6 4"
              label={{
                value: `Start: ${formatCurrency(startingEquity, 0)}`,
                position: "right",
                fill: "var(--text-muted)",
                fontSize: 10,
              }}
            />
          )}
          <defs>
            <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillColor} stopOpacity={0.2} />
              <stop offset="100%" stopColor={fillColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="equity"
            stroke={strokeColor}
            fill="url(#equityGradient)"
            strokeWidth={1.5}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
