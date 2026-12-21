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

function signColor(v: number | null | undefined): string | undefined {
  if (v === null || v === undefined || v === 0) return undefined;
  return v > 0 ? "text-[var(--profit)]" : "text-[var(--loss)]";
}

export function MonthlyTradeMetrics({ data, loading }: MonthlyTradeMetricsProps) {
  const hasClosed = data ? data.trades_closed > 0 : false;
  const v = (s: string) => (loading ? "--" : s);
  const noClosed = hasClosed ? undefined : "No closed trades";

  return (
    <div className="glass-panel p-5 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Trade Performance &amp; Costs</span>
      <p className="text-[11px] text-[var(--text-muted)]">
        Paper trades closed in this UTC month{data?.period_status === "IN_PROGRESS" ? " (month in progress)" : ""}.
        Net PnL is after fees, spread, slippage and estimated impact. &ldquo;--&rdquo; means unavailable, not zero.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <MetricCell label="Opened" value={v(formatNumber(data?.trades_opened))} icon={ArrowLeftRight} loading={loading} />
        <MetricCell label="Closed" value={v(formatNumber(data?.trades_closed))} icon={Target} loading={loading} />
        <MetricCell label="Wins" value={v(formatNumber(data?.winning_trades))} icon={TrendingUp} loading={loading} color="text-[var(--profit)]" />
        <MetricCell label="Losses" value={v(formatNumber(data?.losing_trades))} icon={TrendingDown} loading={loading} color="text-[var(--loss)]" />
        <MetricCell
          label="Win Rate"
          value={v(data?.win_rate != null ? `${data.win_rate.toFixed(1)}%` : "--")}
          icon={BarChart3}
          loading={loading}
          sub={noClosed}
        />
        <MetricCell label="Gross PnL" value={v(formatPnl(data?.gross_pnl))} icon={DollarSign} loading={loading} color={signColor(data?.gross_pnl)} sub="Before costs" />
        <MetricCell label="Net PnL" value={v(formatPnl(data?.net_pnl))} icon={DollarSign} loading={loading} color={signColor(data?.net_pnl)} sub={hasClosed ? "After costs" : noClosed} />
        <MetricCell label="Trading Costs" value={v(formatCurrency(data?.total_costs))} icon={Wallet} loading={loading}
          sub={data?.total_fees != null ? `fees ${formatCurrency(data.total_fees)}` : undefined} />
        <MetricCell label="Cost / Trade" value={v(formatCurrency(data?.cost_per_trade))} icon={Wallet} loading={loading} />
        <MetricCell label="Spread + Slippage" value={v(
          data && data.spread_cost !== null && data.slippage_cost !== null
            ? formatCurrency(data.spread_cost + data.slippage_cost) : "--")}
          icon={Activity} loading={loading}
          sub={data?.avg_slippage_bps != null ? `avg slip ${data.avg_slippage_bps.toFixed(2)} bps` : undefined} />
        <MetricCell label="Trades / Week" value={v(data?.trades_opened_per_week != null ? data.trades_opened_per_week.toFixed(2) : "--")} icon={Clock} loading={loading}
          sub={data?.period_status === "IN_PROGRESS" ? "so far this month" : "opened"} />
        <MetricCell label="Profit Factor" value={v(data?.profit_factor != null ? data.profit_factor.toFixed(2) : "--")} icon={BarChart3} loading={loading} />
        <MetricCell label="Avg R-Multiple" value={v(formatRR(data?.avg_r_multiple))} icon={Activity} loading={loading} />
        <MetricCell label="Expectancy" value={v(formatPnl(data?.expectancy_per_trade))} icon={Target} loading={loading} color={signColor(data?.expectancy_per_trade)} />
        <MetricCell
          label="Max Drawdown"
          value={v(data?.max_drawdown_pct != null ? `${data.max_drawdown_pct.toFixed(2)}%` : "--")}
          icon={TrendingDown}
          loading={loading}
          sub="closed-trade equity"
        />
        <MetricCell label="Avg Hold" value={v(formatHours(data?.avg_hold_duration_hours))} icon={Clock} loading={loading} />
        <MetricCell label="Avg Risk" value={v(formatCurrency(data?.avg_risk_per_trade))} icon={Shield} loading={loading} sub="per signal" />
      </div>

      {!loading && data && hasClosed && data.cost_breakdown_trades < data.trades_closed && (
        <p className="text-[11px] text-[var(--caution)]">
          {data.trades_closed - data.cost_breakdown_trades} trade(s) predate the cost engine: only their fees are known.
        </p>
      )}

      {/* Open positions (not part of the closed-trade metrics above) */}
      {!loading && data && data.open_positions > 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-[var(--accent-violet-muted)] px-3 py-2">
          <div className="size-1.5 rounded-full bg-[var(--accent-violet)] animate-pulse-soft" />
          <span className="text-[13px] text-[var(--accent-violet-bright)] font-medium">
            {data.open_positions} position{data.open_positions !== 1 ? "s" : ""} currently open (excluded)
          </span>
        </div>
      )}
    </div>
  );
}
