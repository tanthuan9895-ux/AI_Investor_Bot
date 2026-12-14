"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { formatCurrency } from "@/lib/formatters";
import type { DashboardData } from "@/types";

interface EquityCurveProps {
  data: DashboardData | undefined;
  loading: boolean;
}

const STARTING_EQUITY = 10_000;

export function EquityCurve({ data, loading }: EquityCurveProps) {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Equity Curve</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-64 items-center justify-center">
            <span className="text-sm text-muted-foreground">Loading...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Equity Curve</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-64 items-center justify-center">
            <span className="text-sm text-muted-foreground">
              Equity curve will appear after trades are recorded
            </span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const chartData = [
    { label: "Start", equity: STARTING_EQUITY },
    { label: "Current", equity: data.equity },
  ];

  const minY = Math.min(STARTING_EQUITY, data.equity) * 0.95;
  const maxY = Math.max(STARTING_EQUITY, data.equity) * 1.05;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Equity Curve</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={256}>
          <AreaChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border, #333)" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 12, fill: "var(--color-muted-foreground, #888)" }}
            />
            <YAxis
              domain={[minY, maxY]}
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{ fontSize: 12, fill: "var(--color-muted-foreground, #888)" }}
              width={80}
            />
            <Tooltip
              formatter={(value) => [formatCurrency(value as number), "Equity"]}
              contentStyle={{
                backgroundColor: "var(--color-card, #1a1a1a)",
                border: "1px solid var(--color-border, #333)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            />
            <Area
              type="monotone"
              dataKey="equity"
              stroke="hsl(142, 76%, 36%)"
              fill="hsl(142, 76%, 36%)"
              fillOpacity={0.15}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
