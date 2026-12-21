"use client";

import { useMemo } from "react";
import { chronological } from "@/lib/series";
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

const CHART_GREEN = "var(--profit)";
const CHART_BLUE = "var(--accent-blue)";
const CHART_RED = "var(--loss)";

interface ForwardPaperChartProps {
  strategyVersion?: number;
  limit?: number;
}

export function ForwardPaperChart({
  strategyVersion,
  limit = 90,
}: ForwardPaperChartProps) {
  const { data, isLoading, isError, refetch } = useForwardPaper(strategyVersion, limit);

  // API returns newest first; charts and "latest" need chronological order.
  const snapshots = useMemo(
    () => chronological(data?.snapshots, (s) => s.date),
    [data],
  );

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
      <div className="glass-panel p-5">
        <span className="label-text">Forward Paper Trading</span>
        <Skeleton className="mt-3 h-56 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="glass-panel p-5">
        <ErrorState title="Failed to load forward paper data" onRetry={() => refetch()} />
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <div className="glass-panel p-5">
        <EmptyState
          icon={TrendingUp}
          title="No forward paper data"
          description="Forward paper trading snapshots will appear here once the system starts tracking."
        />
      </div>
    );
  }

  return (
    <div className="glass-panel p-5 space-y-5">
      <div className="flex items-center gap-2">
        <TrendingUp className="size-3.5 text-[var(--text-muted)]" />
        <span className="label-text">Forward Paper Trading</span>
        <span className="text-[11px] text-[var(--text-muted)] ml-auto">Live paper-trading performance</span>
      </div>

      {/* Summary stats */}
      {latestSnapshot && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Days Running", value: String(latestSnapshot.days_running), icon: Calendar },
            { label: "Equity", value: formatCurrency(latestSnapshot.equity) },
            { label: "Net PnL", value: formatPnl(latestSnapshot.net_pnl) },
            { label: "Max Drawdown", value: latestSnapshot.max_drawdown_pct !== null ? formatPercent(-Math.abs(latestSnapshot.max_drawdown_pct)) : "--" },
          ].map((stat) => (
            <div key={stat.label} className="glass-kpi">
              <span className="label-text">{stat.label}</span>
              <p className="data-value text-[14px] font-semibold mt-0.5">{stat.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Chart */}
      <div className="rounded-lg bg-[var(--bg-deepest)] p-3">
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: "var(--text-muted)" }}
              interval="preserveStartEnd"
            />
            <YAxis
              yAxisId="equity"
              orientation="left"
              tickFormatter={(v: number) => formatCurrency(v, 0)}
              tick={{ fontSize: 10, fill: "var(--text-muted)" }}
              width={70}
            />
            <YAxis
              yAxisId="dd"
              orientation="right"
              tickFormatter={(v: number) => `${v.toFixed(1)}%`}
              tick={{ fontSize: 10, fill: "var(--text-muted)" }}
              width={45}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--bg-elevated)",
                border: "1px solid var(--glass-border)",
                borderRadius: "var(--radius-lg)",
                fontSize: "11px",
                color: "var(--text-primary)",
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
          <Layers className="size-3.5 text-[var(--text-muted)] shrink-0 mt-0.5" />
          <div>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">Regimes ({allRegimes.length})</span>
            <div className="flex flex-wrap gap-1 mt-1">
              {allRegimes.map((regime) => (
                <span key={regime} className="font-mono text-[11px] text-[var(--text-tertiary)] bg-[var(--bg-elevated)] px-1.5 py-0.5 rounded-md">
                  {regime}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {latestSnapshot?.current_regime && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Current regime: <span className="font-medium text-[var(--text-primary)]">{latestSnapshot.current_regime}</span>
        </p>
      )}
    </div>
  );
}
