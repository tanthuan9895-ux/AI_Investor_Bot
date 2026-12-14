"use client";

import { cn } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  ArrowLeftRight,
  Target,
  Clock,
  Shield,
  DollarSign,
  Activity,
  BarChart3,
  Wallet,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNumber,
  formatPercent,
  formatPnl,
  formatCurrency,
  formatRR,
} from "@/lib/formatters";
import type { MonthlySummary } from "@/types";

interface MonthlyTradeMetricsProps {
  data: MonthlySummary | undefined;
  loading: boolean;
}

function formatHours(value: number | null | undefined): string {
  if (value === null || value === undefined) return "--";
  if (value < 1) return `${Math.round(value * 60)}m`;
  if (value < 24) return `${value.toFixed(1)}h`;
  const days = Math.floor(value / 24);
  const hours = Math.round(value % 24);
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

function MetricCell({
  label,
  value,
  icon: Icon,
  loading,
  color,
  sub,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  loading: boolean;
  color?: string;
  sub?: string;
}) {
  if (loading) return <Skeleton className="h-14 rounded-lg" />;
  return (
    <div className="glass-kpi !p-3">
      <div className="flex items-center gap-1.5">
        <Icon className="size-3 text-[var(--text-tertiary)]" />
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-tertiary)]">{label}</span>
      </div>
      <p className={cn("font-mono text-[15px] font-semibold tabular-nums mt-1", color ?? "text-[var(--text-primary)]")}>{value}</p>
      {sub && <span className="text-[10px] text-[var(--text-muted)]">{sub}</span>}
    </div>
  );
}

export function MonthlyTradeMetrics({ data, loading }: MonthlyTradeMetricsProps) {
  const hasClosed = data ? data.trades_closed > 0 : false;
  const pnlColor = data && data.net_pnl > 0 ? "text-[var(--profit)]" : data && data.net_pnl < 0 ? "text-[var(--loss)]" : undefined;

  return (
    <div className="glass-panel p-5 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Trade Performance</span>
      <p className="text-[11px] text-[var(--text-muted)]">
        Actual executed trades. All PnL values net of fees.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <MetricCell label="Opened" value={loading ? "--" : formatNumber(data?.trades_opened)} icon={ArrowLeftRight} loading={loading} />
        <MetricCell label="Closed" value={loading ? "--" : formatNumber(data?.trades_closed)} icon={Target} loading={loading} />
        <MetricCell label="Wins" value={loading ? "--" : formatNumber(data?.winning_trades)} icon={TrendingUp} loading={loading} color="text-[var(--profit)]" />
        <MetricCell label="Losses" value={loading ? "--" : formatNumber(data?.losing_trades)} icon={TrendingDown} loading={loading} color="text-[var(--loss)]" />
        <MetricCell
          label="Win Rate"
          value={loading ? "--" : hasClosed ? formatPercent(data?.win_rate) : "--"}
          icon={BarChart3}
          loading={loading}
          color={hasClosed && data?.win_rate != null ? (data.win_rate >= 50 ? "text-[var(--profit)]" : "text-[var(--loss)]") : undefined}
          sub={hasClosed ? undefined : "No closed trades"}
        />
        <MetricCell label="Net PnL" value={loading ? "--" : formatPnl(data?.net_pnl)} icon={DollarSign} loading={loading} color={pnlColor} sub="After fees" />
        <MetricCell label="Total Fees" value={loading ? "--" : formatCurrency(data?.total_fees)} icon={Wallet} loading={loading} />
        <MetricCell label="Avg R-Multiple" value={loading ? "--" : hasClosed ? formatRR(data?.avg_r_multiple) : "--"} icon={Activity} loading={loading} />
        <MetricCell label="Expectancy" value={loading ? "--" : hasClosed ? formatCurrency(data?.expectancy_per_trade) : "--"} icon={Target} loading={loading} />
        <MetricCell
          label="Max Drawdown"
          value={loading ? "--" : hasClosed ? formatPercent(data?.max_drawdown_pct) : "--"}
          icon={TrendingDown}
          loading={loading}
          color={hasClosed && data?.max_drawdown_pct != null ? "text-[var(--loss)]" : undefined}
        />
        <MetricCell label="Avg Hold" value={loading ? "--" : hasClosed ? formatHours(data?.avg_hold_duration_hours) : "--"} icon={Clock} loading={loading} />
        <MetricCell label="Avg Risk" value={loading ? "--" : hasClosed ? formatCurrency(data?.avg_risk_per_trade) : "--"} icon={Shield} loading={loading} />
      </div>

      {/* Open positions */}
      {!loading && data && data.open_positions > 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-[var(--accent-violet-muted)] px-3 py-2">
          <div className="size-1.5 rounded-full bg-[var(--accent-violet)] animate-pulse-soft" />
          <span className="text-[13px] text-[var(--accent-violet-bright)] font-medium">
            {data.open_positions} position{data.open_positions !== 1 ? "s" : ""} currently open
          </span>
        </div>
      )}
    </div>
  );
}
