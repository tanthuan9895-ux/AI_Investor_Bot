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
  const { data, isLoading, isError, refetch } = useForwardPaper(strategyVersion, limit);

  const snapshots = data?.snapshots ?? [];

  const chartData = useMemo(() => {
    if (!snapshots.length) return [];
    return snapshots.map((snap) => ({
      date: snap.date,
      label: format(parseISO(snap.date), "MMM d"),
      equity: snap.equity,
      pnl: snap.net_pnl,
      drawdown: snap.max_drawdown_pct ? -Math.abs(snap.max_drawdown_pct) : 0,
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
      <div className="rounded-md border border-border bg-card p-3">
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Forward Paper Trading</span>
        <Skeleton className="mt-2 h-56 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <ErrorState title="Failed to load forward paper data" onRetry={() => refetch()} />
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <EmptyState
          icon={TrendingUp}
          title="No forward paper data"
          description="Forward paper trading snapshots will appear here once the system starts tracking."
        />
      </div>
    );
  }

  return (
    <div className="rounded-md border border-border bg-card p-3 space-y-3">
      <div className="flex items-center gap-2">
        <TrendingUp className="size-3.5 text-muted-foreground" />
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Forward Paper Trading</span>
        <span className="text-metadata text-muted-foreground ml-auto">Live paper-trading performance</span>
      </div>

      {/* Summary stats — compact */}
      {latestSnapshot && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            { label: "Days Running", value: String(latestSnapshot.days_running), icon: Calendar },
            { label: "Equity", value: formatCurrency(latestSnapshot.equity) },
            { label: "Net PnL", value: formatPnl(latestSnapshot.net_pnl) },
            { label: "Max Drawdown", value: latestSnapshot.max_drawdown_pct !== null ? formatPercent(-Math.abs(latestSnapshot.max_drawdown_pct)) : "--" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-sm border border-border/50 px-2 py-1.5">
              <span className="text-metadata text-muted-foreground">{stat.label}</span>
              <p className="font-data text-caption font-semibold">{stat.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Chart — dark bg */}
      <div className="rounded-sm bg-background/50 p-2">
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(30, 41, 59, 0.4)" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: "var(--text-muted, #475569)" }}
              interval="preserveStartEnd"
            />
            <YAxis
              yAxisId="equity"
              orientation="left"
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{ fontSize: 10, fill: "var(--text-muted, #475569)" }}
              width={70}
            />
            <YAxis
              yAxisId="dd"
              orientation="right"
              tickFormatter={(v: number) => `${v.toFixed(1)}%`}
              tick={{ fontSize: 10, fill: "var(--text-muted, #475569)" }}
              width={45}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--card, #0F1629)",
                border: "1px solid var(--border, rgba(30,41,59,0.5))",
                borderRadius: "4px",
                fontSize: "11px",
              }}
              formatter={(value, name) => {
                const v = Number(value);
                if (name === "Equity") return [formatCurrency(v), name];
                if (name === "PnL") return [formatPnl(v), name];
                if (name === "Drawdown") return [`${v.toFixed(2)}%`, name];
                return [String(v), name];
              }}
            />
            <Legend wrapperStyle={{ fontSize: "10px" }} />
            <Line yAxisId="equity" type="monotone" dataKey="equity" name="Equity" stroke={CHART_BLUE} strokeWidth={2} dot={false} />
            <Line yAxisId="equity" type="monotone" dataKey="pnl" name="PnL" stroke={CHART_GREEN} strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
            <Line yAxisId="dd" type="monotone" dataKey="drawdown" name="Drawdown" stroke={CHART_RED} strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Regime coverage */}
      {allRegimes.length > 0 && (
        <div className="flex items-start gap-2">
          <Layers className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
          <div>
            <span className="text-metadata font-medium text-muted-foreground">Regimes ({allRegimes.length})</span>
            <div className="flex flex-wrap gap-1 mt-0.5">
              {allRegimes.map((regime) => (
                <span key={regime} className="font-data text-metadata text-muted-foreground bg-muted/30 px-1.5 py-0.5 rounded-sm">
                  {regime}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {latestSnapshot?.current_regime && (
        <p className="text-metadata text-muted-foreground">
          Current regime: <span className="font-medium text-foreground">{latestSnapshot.current_regime}</span>
        </p>
      )}
    </div>
  );
}
