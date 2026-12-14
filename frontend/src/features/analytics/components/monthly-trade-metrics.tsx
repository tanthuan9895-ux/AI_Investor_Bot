"use client";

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
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { StatCard } from "@/components/common/stat-card";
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

export function MonthlyTradeMetrics({
  data,
  loading,
}: MonthlyTradeMetricsProps) {
  const hasClosed = data ? data.trades_closed > 0 : false;
  const pnlVariant =
    data && data.net_pnl > 0
      ? "success"
      : data && data.net_pnl < 0
        ? "danger"
        : "default";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Trade Performance</CardTitle>
        <CardDescription>
          Actual executed trades and their outcomes. All PnL values are net of
          fees.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <StatCard
            title="Trades Opened"
            value={loading ? "--" : formatNumber(data?.trades_opened)}
            icon={ArrowLeftRight}
            loading={loading}
          />
          <StatCard
            title="Trades Closed"
            value={loading ? "--" : formatNumber(data?.trades_closed)}
            icon={Target}
            loading={loading}
          />
          <StatCard
            title="Winning Trades"
            value={loading ? "--" : formatNumber(data?.winning_trades)}
            icon={TrendingUp}
            variant="success"
            loading={loading}
          />
          <StatCard
            title="Losing Trades"
            value={loading ? "--" : formatNumber(data?.losing_trades)}
            icon={TrendingDown}
            variant="danger"
            loading={loading}
          />
          <StatCard
            title="Win Rate"
            value={
              loading
                ? "--"
                : hasClosed
                  ? formatPercent(data?.win_rate)
                  : "--"
            }
            icon={BarChart3}
            variant={
              hasClosed && data?.win_rate !== null && data?.win_rate !== undefined
                ? data.win_rate >= 50
                  ? "success"
                  : "danger"
                : "default"
            }
            loading={loading}
            subtitle={hasClosed ? undefined : "No closed trades"}
          />
          <StatCard
            title="Net PnL"
            value={loading ? "--" : formatPnl(data?.net_pnl)}
            icon={DollarSign}
            variant={pnlVariant}
            loading={loading}
            subtitle="After fees"
          />
          <StatCard
            title="Total Fees"
            value={loading ? "--" : formatCurrency(data?.total_fees)}
            icon={Wallet}
            loading={loading}
          />
          <StatCard
            title="Avg R-Multiple"
            value={
              loading
                ? "--"
                : hasClosed
                  ? formatRR(data?.avg_r_multiple)
                  : "--"
            }
            icon={Activity}
            loading={loading}
          />
          <StatCard
            title="Expectancy / Trade"
            value={
              loading
                ? "--"
                : hasClosed
                  ? formatCurrency(data?.expectancy_per_trade)
                  : "--"
            }
            icon={Target}
            loading={loading}
          />
          <StatCard
            title="Max Drawdown"
            value={
              loading
                ? "--"
                : hasClosed
                  ? formatPercent(data?.max_drawdown_pct)
                  : "--"
            }
            icon={TrendingDown}
            variant={
              hasClosed &&
              data?.max_drawdown_pct !== null &&
              data?.max_drawdown_pct !== undefined
                ? "danger"
                : "default"
            }
            loading={loading}
          />
          <StatCard
            title="Avg Hold Duration"
            value={
              loading
                ? "--"
                : hasClosed
                  ? formatHours(data?.avg_hold_duration_hours)
                  : "--"
            }
            icon={Clock}
            loading={loading}
          />
          <StatCard
            title="Avg Risk / Trade"
            value={
              loading
                ? "--"
                : hasClosed
                  ? formatCurrency(data?.avg_risk_per_trade)
                  : "--"
            }
            icon={Shield}
            loading={loading}
          />
        </div>

        {/* Open positions indicator */}
        {!loading && data && data.open_positions > 0 && (
          <div className="mt-4 flex items-center gap-2 rounded-md bg-primary/10 px-3 py-2">
            <div className="size-2 rounded-full bg-primary animate-pulse" />
            <span className="text-sm text-primary font-medium">
              {data.open_positions} position{data.open_positions !== 1 ? "s" : ""}{" "}
              currently open
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
