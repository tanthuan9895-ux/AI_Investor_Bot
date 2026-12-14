"use client";

import { cn } from "@/lib/utils";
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
      <div className="bg-surface-1 border border-subtle rounded-lg p-5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          PORTFOLIO PERFORMANCE
        </span>
        <div className="flex h-56 items-center justify-center">
          <span className="text-caption text-tm">Loading...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-surface-1 border border-subtle rounded-lg p-5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          PORTFOLIO PERFORMANCE
        </span>
        <div className="flex h-56 items-center justify-center">
          <span className="text-caption text-tm">
            Equity curve will appear after trades are recorded
          </span>
        </div>
      </div>
    );
  }

  const chartData = [
    { label: "Start", equity: STARTING_EQUITY },
    { label: "Current", equity: data.equity },
  ];

  const minY = Math.min(STARTING_EQUITY, data.equity) * 0.95;
  const maxY = Math.max(STARTING_EQUITY, data.equity) * 1.05;

  return (
    <div className="bg-surface-1 border border-subtle rounded-lg p-5">
      <span className="text-[11px] font-medium uppercase tracking-wider text-tt block mb-3">
        PORTFOLIO PERFORMANCE
      </span>
      <div className="bg-surface-ground rounded-md p-1">
        <ResponsiveContainer width="100%" height={224}>
          <AreaChart
            data={chartData}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient
                id="equityGradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.15} />
                <stop offset="100%" stopColor="#3B82F6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(148,163,184,0.06)"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{
                fontSize: 10,
                fill: "rgba(148,163,184,0.5)",
                fontFamily: "var(--font-mono)",
              }}
              axisLine={{ stroke: "rgba(148,163,184,0.06)" }}
              tickLine={false}
            />
            <YAxis
              domain={[minY, maxY]}
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{
                fontSize: 10,
                fill: "rgba(148,163,184,0.5)",
                fontFamily: "var(--font-mono)",
              }}
              axisLine={false}
              tickLine={false}
              width={72}
            />
            <ReferenceLine
              y={STARTING_EQUITY}
              stroke="rgba(148,163,184,0.3)"
              strokeDasharray="4 4"
              strokeWidth={1}
              label={{
                value: "$10,000",
                position: "right",
                fill: "rgba(148,163,184,0.5)",
                fontSize: 10,
                fontFamily: "var(--font-mono)",
              }}
            />
            <Tooltip
              formatter={(value) => [
                formatCurrency(value as number),
                "Equity",
              ]}
              contentStyle={{
                backgroundColor: "var(--surface-2)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "6px",
                fontSize: "12px",
                fontFamily: "var(--font-mono)",
                color: "var(--text-primary)",
                boxShadow:
                  "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)",
              }}
              labelStyle={{
                color: "var(--text-tertiary)",
                fontSize: "10px",
              }}
            />
            <Area
              type="monotone"
              dataKey="equity"
              stroke="#3B82F6"
              fill="url(#equityGradient)"
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
