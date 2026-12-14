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
import { usePortfolioHistory, useTradingConfig } from "../hooks/use-portfolio";

const CHART_BLUE = "#2563EB";
const CHART_RED = "hsl(0, 72%, 51%)";

export function EquityChart() {
  const { data, isLoading, isError, refetch } = usePortfolioHistory();
  const { data: config } = useTradingConfig();

  const startingEquity = config?.paper_equity ?? 10_000;

  const chartData = useMemo(() => {
    if (!data?.snapshots?.length) return [];
    return data.snapshots.map((snap) => ({
      date: snap.snapshot_at,
      label: format(parseISO(snap.snapshot_at), "MMM d HH:mm"),
      equity: snap.equity,
    }));
  }, [data]);

  const isAbove = useMemo(() => {
    if (chartData.length === 0) return true;
    return chartData[chartData.length - 1].equity >= startingEquity;
  }, [chartData, startingEquity]);

  if (isLoading) {
    return (
      <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Equity Curve
        </span>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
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
      <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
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
  const minY = Math.min(startingEquity, ...allEquities) * 0.98;
  const maxY = Math.max(startingEquity, ...allEquities) * 1.02;

  const strokeColor = isAbove ? CHART_BLUE : CHART_RED;
  const fillColor = isAbove ? CHART_BLUE : CHART_RED;

  return (
    <div className="rounded border border-border/50 bg-surface p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Equity Curve
        </span>
        <span className="text-[10px] text-[var(--text-muted)]">
          Paper Trading -- Simulated
        </span>
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={chartData}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(30, 41, 59, 0.3)"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{
              fontSize: 10,
              fill: "var(--text-muted, #475569)",
              fontFamily: "var(--font-mono)",
            }}
            interval="preserveStartEnd"
            axisLine={{ stroke: "rgba(30, 41, 59, 0.3)" }}
            tickLine={false}
          />
          <YAxis
            domain={[minY, maxY]}
            tickFormatter={(v: number) => formatCurrency(v, 0)}
            tick={{
              fontSize: 10,
              fill: "var(--text-muted, #475569)",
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
              backgroundColor: "var(--surface-elevated, #141C32)",
              border: "1px solid rgba(30, 41, 59, 0.5)",
              borderRadius: "4px",
              fontSize: "11px",
              fontFamily: "var(--font-mono)",
            }}
          />
          <ReferenceLine
            y={startingEquity}
            stroke="var(--text-muted, #475569)"
            strokeDasharray="6 4"
            label={{
              value: `Start: ${formatCurrency(startingEquity, 0)}`,
              position: "right",
              fill: "var(--text-muted, #475569)",
              fontSize: 10,
            }}
          />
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
