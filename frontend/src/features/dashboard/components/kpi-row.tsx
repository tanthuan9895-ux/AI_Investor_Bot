"use client";

import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Target,
  BarChart3,
  Activity,
} from "lucide-react";
import { StatCard } from "@/components/common/stat-card";
import {
  formatCurrency,
  formatPnl,
  formatPercent,
  formatNumber,
} from "@/lib/formatters";
import type { DashboardData } from "@/types";

interface KpiRowProps {
  data: DashboardData | undefined;
  loading: boolean;
}

export function KpiRow({ data, loading }: KpiRowProps) {
  const pnlVariant =
    data && data.realized_pnl >= 0 ? "success" : "danger";

  const drawdownVariant =
    data && data.max_drawdown_pct > 5 ? "danger" : "default";

  const profitFactor =
    data && data.total_trades > 0 && data.loss_count > 0
      ? data.win_count > 0
        ? // profit_factor not in API; approximate as win_rate / (1 - win_rate) * 1
          // Actually: show "--" since the backend doesn't return profit_factor
          null
        : null
      : null;

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      <StatCard
        title="Paper Equity"
        value={data ? formatCurrency(data.equity) : "--"}
        icon={DollarSign}
        loading={loading}
      />
      <StatCard
        title="Net PnL"
        value={data ? formatPnl(data.realized_pnl) : "--"}
        icon={data && data.realized_pnl >= 0 ? TrendingUp : TrendingDown}
        variant={data ? pnlVariant : "default"}
        loading={loading}
      />
      <StatCard
        title="Win Rate"
        value={data ? formatPercent(data.win_rate) : "--"}
        subtitle={
          data ? `${data.win_count}W / ${data.loss_count}L` : undefined
        }
        icon={Target}
        loading={loading}
      />
      <StatCard
        title="Profit Factor"
        value={profitFactor !== null ? formatNumber(profitFactor, 2) : "--"}
        icon={BarChart3}
        loading={loading}
      />
      <StatCard
        title="Open Positions"
        value={data ? String(data.open_positions) : "--"}
        icon={Activity}
        loading={loading}
      />
      <StatCard
        title="Max Drawdown"
        value={data ? formatPercent(-Math.abs(data.max_drawdown_pct)) : "--"}
        icon={TrendingDown}
        variant={data ? drawdownVariant : "default"}
        loading={loading}
      />
    </div>
  );
}
