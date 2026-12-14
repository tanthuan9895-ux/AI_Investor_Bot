"use client";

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
import { Card, CardContent } from "@/components/ui/card";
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
      <Card size="sm">
        <CardContent className="pt-3">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            EQUITY
          </span>
          <div className="flex h-56 items-center justify-center">
            <span className="text-metadata text-muted-foreground">
              Loading...
            </span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card size="sm">
        <CardContent className="pt-3">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            EQUITY
          </span>
          <div className="flex h-56 items-center justify-center">
            <span className="text-metadata text-muted-foreground">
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
    <Card size="sm">
      <CardContent className="pt-3 pb-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          EQUITY
        </span>
        <ResponsiveContainer width="100%" height={224}>
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity={0.15} />
                <stop offset="100%" stopColor="#2563EB" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(30, 41, 59, 0.3)"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "#475569", fontFamily: "var(--font-mono)" }}
              axisLine={{ stroke: "rgba(30, 41, 59, 0.3)" }}
              tickLine={false}
            />
            <YAxis
              domain={[minY, maxY]}
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{ fontSize: 11, fill: "#475569", fontFamily: "var(--font-mono)" }}
              axisLine={false}
              tickLine={false}
              width={72}
            />
            <ReferenceLine
              y={STARTING_EQUITY}
              stroke="#475569"
              strokeDasharray="4 4"
              strokeWidth={1}
            />
            <Tooltip
              formatter={(value) => [formatCurrency(value as number), "Equity"]}
              contentStyle={{
                backgroundColor: "#141C32",
                border: "none",
                borderRadius: "6px",
                fontSize: "11px",
                fontFamily: "var(--font-mono)",
                color: "#E2E8F0",
                boxShadow: "0 4px 12px rgba(0, 0, 0, 0.5)",
              }}
              labelStyle={{ color: "#94A3B8", fontSize: "10px" }}
            />
            <Area
              type="monotone"
              dataKey="equity"
              stroke="#2563EB"
              fill="url(#equityGradient)"
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
