"use client";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/common/empty-state";
import { formatCurrency, formatNumber, formatPnl } from "@/lib/formatters";
import { useAnalyticsOverview } from "@/features/analytics/hooks/use-analytics";

interface StatRowProps {
  label: string;
  value: string;
  className?: string;
}

function StatRow({ label, value, className }: StatRowProps) {
  return (
    <div className="flex items-center justify-between h-8">
      <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
        {label}
      </span>
      <span
        className={cn(
          "font-mono text-[13px] font-medium tabular-nums",
          value === "--" ? "text-[var(--text-muted)]" : className ?? "text-[var(--text-primary)]",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function sign(v: number | null): string | undefined {
  if (v === null || v === 0) return undefined;
  return v > 0 ? "text-[var(--profit)]" : "text-[var(--loss)]";
}

/** All-time closed-trade performance, computed by the backend (/api/analytics/overview). */
export function PerformanceBreakdown() {
  const { data, isLoading } = useAnalyticsOverview();

  if (isLoading) {
    return (
      <div className="glass-panel p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Performance Breakdown
        </span>
        <div className="space-y-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-full rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  const p = data?.performance;
  const c = data?.costs;
  if (!p || !c || p.closed_trades === 0) {
    return (
      <div className="glass-panel p-5 space-y-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Performance Breakdown
        </span>
        <EmptyState
          title="No closed trades"
          description="Stats will populate once paper trades are closed. Open positions are not counted."
        />
      </div>
    );
  }

  // win_rate_pct is already a percentage (0-100).
  const winRatePct = p.win_rate_pct;

  return (
    <div className="glass-panel p-5 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
        Performance Breakdown
      </span>

      {/* Win rate visual bar */}
      <div className="space-y-1.5 pb-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Win Rate
          </span>
          <span className="font-mono text-[13px] font-medium tabular-nums text-[var(--text-primary)]">
            {winRatePct === null ? "--" : `${winRatePct.toFixed(1)}%`}
          </span>
        </div>
        {winRatePct !== null && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                winRatePct >= 50 ? "bg-[var(--profit)]" : "bg-[var(--loss)]",
              )}
              style={{ width: `${Math.min(Math.max(winRatePct, 0), 100)}%` }}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-6">
        <StatRow
          label="Profit Factor"
          value={
            p.profit_factor !== null
              ? p.profit_factor.toFixed(2)
              : p.profit_factor_undefined_reason === "NO_LOSING_TRADES"
                ? "n/a (no losses)"
                : "--"
          }
          className={
            p.profit_factor === null
              ? undefined
              : p.profit_factor >= 1
                ? "text-[var(--profit)]"
                : "text-[var(--loss)]"
          }
        />
        <StatRow label="Closed Trades" value={formatNumber(p.closed_trades)} />
        <StatRow label="Wins" value={formatNumber(p.wins)} className="text-[var(--profit)]" />
        <StatRow label="Losses" value={formatNumber(p.losses)} className="text-[var(--loss)]" />
        <StatRow label="Gross PnL" value={formatPnl(p.gross_pnl)} className={sign(p.gross_pnl)} />
        <StatRow label="Trading Costs" value={formatCurrency(c.total_costs)} />
        <StatRow label="Net PnL" value={formatPnl(p.net_pnl)} className={sign(p.net_pnl)} />
        <StatRow
          label="Net Return"
          value={p.net_return_pct === null ? "--" : `${p.net_return_pct.toFixed(2)}%`}
          className={sign(p.net_return_pct)}
        />
        <StatRow label="Expectancy" value={formatPnl(p.expectancy_quote)} className={sign(p.expectancy_quote)} />
        <StatRow
          label="Expectancy (R)"
          value={p.expectancy_r === null ? "--" : `${p.expectancy_r.toFixed(2)}R`}
          className={sign(p.expectancy_r)}
        />
        <StatRow
          label="Max Drawdown"
          value={p.max_drawdown_pct === null ? "--" : `${p.max_drawdown_pct.toFixed(2)}%`}
        />
        <StatRow label="Avg Cost / Trade" value={formatCurrency(c.avg_cost_per_trade)} />
      </div>

      <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
        Paper Trading -- simulated, after costs; open positions excluded
      </span>
    </div>
  );
}
