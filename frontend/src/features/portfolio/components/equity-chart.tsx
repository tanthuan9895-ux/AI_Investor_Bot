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
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/formatters";
import { format, parseISO } from "date-fns";
import { usePortfolioHistory, useTradingConfig } from "../hooks/use-portfolio";

const CHART_GREEN = "hsl(142, 76%, 36%)";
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
      <Card>
        <CardHeader>
          <CardTitle>Equity Curve</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Equity Curve</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorState
            title="Failed to load equity history"
            onRetry={() => refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  if (chartData.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Equity Curve</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="No equity history"
            description="The equity curve will appear after portfolio snapshots are recorded."
          />
        </CardContent>
      </Card>
    );
  }

  const allEquities = chartData.map((d) => d.equity);
  const minY = Math.min(startingEquity, ...allEquities) * 0.98;
  const maxY = Math.max(startingEquity, ...allEquities) * 1.02;

  const strokeColor = isAbove ? CHART_GREEN : CHART_RED;
  const fillColor = isAbove ? CHART_GREEN : CHART_RED;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Equity Curve</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={chartData}>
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
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[minY, maxY]}
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{
                fontSize: 11,
                fill: "var(--color-muted-foreground, #888)",
              }}
              width={80}
            />
            <Tooltip
              formatter={(value) => [
                formatCurrency(value as number),
                "Equity",
              ]}
              labelFormatter={(label) => `${label}`}
              contentStyle={{
                backgroundColor: "var(--color-card, #1a1a1a)",
                border: "1px solid var(--color-border, #333)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            />
            <ReferenceLine
              y={startingEquity}
              stroke="var(--color-muted-foreground, #888)"
              strokeDasharray="6 4"
              label={{
                value: `Start: ${formatCurrency(startingEquity, 0)}`,
                position: "right",
                fill: "var(--color-muted-foreground, #888)",
                fontSize: 11,
              }}
            />
            <Area
              type="monotone"
              dataKey="equity"
              stroke={strokeColor}
              fill={fillColor}
              fillOpacity={0.15}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
        <p className="mt-2 text-xs text-muted-foreground">
          Paper Trading — Simulated equity values.
        </p>
      </CardContent>
    </Card>
  );
}
