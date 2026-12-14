"use client";

import { useMemo } from "react";
import {
  LineChart,
  Line,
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
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatPnl, formatPercent } from "@/lib/formatters";
import { useForwardPaper } from "../hooks/use-strategies";
import { format, parseISO } from "date-fns";
import { TrendingUp, Calendar, Layers } from "lucide-react";

const CHART_GREEN = "hsl(142, 76%, 36%)";
const CHART_BLUE = "hsl(217, 91%, 60%)";
const CHART_RED = "hsl(0, 72%, 51%)";

interface ForwardPaperChartProps {
  strategyVersion?: number;
  limit?: number;
}

export function ForwardPaperChart({
  strategyVersion,
  limit = 90,
}: ForwardPaperChartProps) {
  const { data, isLoading, isError, refetch } = useForwardPaper(
    strategyVersion,
    limit,
  );

  const snapshots = data?.snapshots ?? [];

  const chartData = useMemo(() => {
    if (!snapshots.length) return [];
    return snapshots.map((snap) => ({
      date: snap.date,
      label: format(parseISO(snap.date), "MMM d"),
      equity: snap.equity,
      pnl: snap.net_pnl,
      drawdown: snap.max_drawdown_pct
        ? -Math.abs(snap.max_drawdown_pct)
        : 0,
    }));
  }, [snapshots]);

  const latestSnapshot = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;

  const allRegimes = useMemo(() => {
    const regimeSet = new Set<string>();
    snapshots.forEach((s) => {
      s.regimes.forEach((r) => regimeSet.add(r));
    });
    return Array.from(regimeSet);
  }, [snapshots]);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Forward Paper Trading</CardTitle>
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
          <CardTitle>Forward Paper Trading</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorState
            title="Failed to load forward paper data"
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
          <CardTitle>Forward Paper Trading</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={TrendingUp}
            title="No forward paper data"
            description="Forward paper trading snapshots will appear here once the system starts tracking."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="size-4" />
          Forward Paper Trading
        </CardTitle>
        <CardDescription>
          Live paper-trading performance over time
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Summary stats */}
        {latestSnapshot && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-md border border-border/50 p-2.5 space-y-0.5">
              <span className="text-[0.625rem] text-muted-foreground flex items-center gap-1">
                <Calendar className="size-3" />
                Days Running
              </span>
              <p className="text-sm font-semibold">
                {latestSnapshot.days_running}
              </p>
            </div>
            <div className="rounded-md border border-border/50 p-2.5 space-y-0.5">
              <span className="text-[0.625rem] text-muted-foreground">
                Equity
              </span>
              <p className="text-sm font-semibold">
                {formatCurrency(latestSnapshot.equity)}
              </p>
            </div>
            <div className="rounded-md border border-border/50 p-2.5 space-y-0.5">
              <span className="text-[0.625rem] text-muted-foreground">
                Net PnL
              </span>
              <p className="text-sm font-semibold">
                {formatPnl(latestSnapshot.net_pnl)}
              </p>
            </div>
            <div className="rounded-md border border-border/50 p-2.5 space-y-0.5">
              <span className="text-[0.625rem] text-muted-foreground">
                Max Drawdown
              </span>
              <p className="text-sm font-semibold">
                {latestSnapshot.max_drawdown_pct !== null
                  ? formatPercent(-Math.abs(latestSnapshot.max_drawdown_pct))
                  : "--"}
              </p>
            </div>
          </div>
        )}

        {/* Chart */}
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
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
              yAxisId="equity"
              orientation="left"
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{
                fontSize: 11,
                fill: "var(--color-muted-foreground, #888)",
              }}
              width={80}
            />
            <YAxis
              yAxisId="dd"
              orientation="right"
              tickFormatter={(v: number) => `${v.toFixed(1)}%`}
              tick={{
                fontSize: 11,
                fill: "var(--color-muted-foreground, #888)",
              }}
              width={50}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--color-card, #1a1a1a)",
                border: "1px solid var(--color-border, #333)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
              formatter={(value, name) => {
                const v = Number(value);
                if (name === "Equity") return [formatCurrency(v), name];
                if (name === "PnL") return [formatPnl(v), name];
                if (name === "Drawdown")
                  return [`${v.toFixed(2)}%`, name];
                return [String(v), name];
              }}
            />
            <Legend />
            <Line
              yAxisId="equity"
              type="monotone"
              dataKey="equity"
              name="Equity"
              stroke={CHART_BLUE}
              strokeWidth={2}
              dot={false}
            />
            <Line
              yAxisId="equity"
              type="monotone"
              dataKey="pnl"
              name="PnL"
              stroke={CHART_GREEN}
              strokeWidth={1.5}
              dot={false}
              strokeDasharray="4 2"
            />
            <Line
              yAxisId="dd"
              type="monotone"
              dataKey="drawdown"
              name="Drawdown"
              stroke={CHART_RED}
              strokeWidth={1.5}
              dot={false}
              strokeDasharray="4 2"
            />
          </LineChart>
        </ResponsiveContainer>

        {/* Regime coverage */}
        {allRegimes.length > 0 && (
          <div className="flex items-start gap-2">
            <Layers className="size-4 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <span className="text-xs font-medium text-muted-foreground">
                Regimes Covered ({allRegimes.length})
              </span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {allRegimes.map((regime) => (
                  <span
                    key={regime}
                    className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[0.625rem] font-medium text-muted-foreground"
                  >
                    {regime}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {latestSnapshot?.current_regime && (
          <p className="text-xs text-muted-foreground">
            Current regime:{" "}
            <span className="font-medium text-foreground">
              {latestSnapshot.current_regime}
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
