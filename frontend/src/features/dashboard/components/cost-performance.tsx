"use client";

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatPnl,
} from "@/lib/formatters";
import type { AnalyticsOverview } from "@/types";

/* Values are rendered exactly as the API reports them: null → "--" (unavailable),
   a computed 0 → "0". Nothing here derives trading metrics in the browser. */

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"] as const;

function signClass(v: number | null | undefined): string | undefined {
  if (v === null || v === undefined || v === 0) return undefined;
  return v > 0 ? "text-[var(--profit)]" : "text-[var(--loss)]";
}

export function formatBps(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "--";
  return `${v.toFixed(2)} bps`;
}

export function formatRatio(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "--";
  return v.toFixed(digits);
}

function Cell({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className="glass-kpi !p-3" data-testid={`cell-${label}`}>
      <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
        {label}
      </span>
      <p
        className={cn(
          "font-mono text-[15px] font-semibold tabular-nums mt-1",
          value === "--" ? "text-[var(--text-muted)]" : className ?? "text-[var(--text-primary)]",
        )}
      >
        {value}
      </p>
      {hint && <span className="text-[10px] text-[var(--text-muted)]">{hint}</span>}
    </div>
  );
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="glass-panel p-5 space-y-3">
      <div>
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          {title}
        </span>
        <p className="text-[11px] text-[var(--text-muted)]">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

function Loading({ n }: { n: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {Array.from({ length: n }).map((_, i) => (
        <Skeleton key={i} className="h-14 rounded-lg" />
      ))}
    </div>
  );
}

interface Props {
  data: AnalyticsOverview | undefined;
  loading: boolean;
}

export function CostOverviewPanel({ data, loading }: Props) {
  const c = data?.costs;
  const n = data?.performance.closed_trades ?? 0;
  return (
    <Panel
      title="Trading Cost Overview"
      subtitle={`Closed paper trades (${data?.timezone ?? "UTC"}). Simulated costs from the cost engine.`}
    >
      {loading || !c ? (
        <Loading n={6} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Cell label="Total Fees" value={formatCurrency(c.total_fees)} />
            <Cell label="Spread" value={formatCurrency(c.spread_cost)} />
            <Cell label="Slippage" value={formatCurrency(c.slippage_cost)} hint={formatBps(c.avg_slippage_bps)} />
            <Cell label="Est. Market Impact" value={formatCurrency(c.market_impact_estimate)} hint="model estimate" />
            <Cell
              label="Total Trading Costs"
              value={formatCurrency(c.total_costs)}
              hint={c.costs_pct_of_gross !== null ? `${c.costs_pct_of_gross.toFixed(1)}% of gross` : undefined}
            />
            <Cell label="Avg Cost / Trade" value={formatCurrency(c.avg_cost_per_trade)} />
          </div>
          {n === 0 ? (
            <p className="text-[11px] text-[var(--text-muted)]">No closed paper trades yet — costs are unavailable, not zero.</p>
          ) : c.fees_only_trades > 0 ? (
            <p className="text-[11px] text-[var(--caution)]">
              {c.fees_only_trades} of {n} trades predate the cost engine and recorded fees only;
              spread, slippage and impact cover {c.cost_breakdown_trades} trades.
            </p>
          ) : null}
        </>
      )}
    </Panel>
  );
}

export function PerformanceOverviewPanel({ data, loading }: Props) {
  const p = data?.performance;
  const pfHint =
    p?.profit_factor_undefined_reason === "NO_LOSING_TRADES"
      ? "undefined: no losing trades"
      : undefined;
  return (
    <Panel
      title="Performance Overview"
      subtitle="Net of all simulated costs. Open positions are excluded."
    >
      {loading || !p ? (
        <Loading n={8} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Cell label="Gross PnL" value={formatPnl(p.gross_pnl)} className={signClass(p.gross_pnl)} hint="before costs" />
            <Cell label="Net PnL" value={formatPnl(p.net_pnl)} className={signClass(p.net_pnl)} hint="after costs" />
            <Cell label="Net Return" value={formatPercent(p.net_return_pct)} className={signClass(p.net_return_pct)} />
            <Cell label="Profit Factor" value={formatRatio(p.profit_factor)} hint={pfHint ?? "after costs"} />
            <Cell
              label="Win Rate"
              value={p.win_rate_pct === null ? "--" : `${p.win_rate_pct.toFixed(1)}%`}
              hint={`${formatNumber(p.wins)}W / ${formatNumber(p.losses)}L of ${formatNumber(p.closed_trades)} closed`}
            />
            <Cell label="Expectancy" value={formatPnl(p.expectancy_quote)} className={signClass(p.expectancy_quote)} hint="per trade" />
            <Cell
              label="Expectancy (R)"
              value={p.expectancy_r === null ? "--" : `${p.expectancy_r.toFixed(2)}R`}
              className={signClass(p.expectancy_r)}
            />
            <Cell
              label="Max Drawdown"
              value={p.max_drawdown_pct === null ? "--" : `${p.max_drawdown_pct.toFixed(2)}%`}
              hint="closed-trade equity"
            />
          </div>
          {data && data.open_positions_excluded > 0 && (
            <p className="text-[11px] text-[var(--text-muted)]">
              {data.open_positions_excluded} open position(s) not included.
            </p>
          )}
        </>
      )}
    </Panel>
  );
}

export function SymbolComparisonPanel({ data, loading }: Props) {
  return (
    <Panel title="Symbol Comparison" subtitle="Closed paper trades per symbol, after costs.">
      {loading || !data ? (
        <Loading n={4} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--glass-border)]">
          <table className="w-full">
            <thead>
              <tr className="bg-[var(--bg-elevated)]/50">
                {["Symbol", "Closed", "Gross PnL", "Costs", "Net PnL", "Avg Slippage"].map((h, i) => (
                  <th
                    key={h}
                    className={cn(
                      "h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]",
                      i === 0 ? "text-left" : "text-right",
                    )}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SYMBOLS.filter((s) => data.by_symbol[s]).map((s) => {
                const r = data.by_symbol[s];
                return (
                  <tr key={s} className="h-11 border-b border-[var(--border-subtle)] last:border-0">
                    <td className="px-4 font-mono text-[13px] font-medium text-[var(--text-primary)]">{s}</td>
                    <td className="px-4 text-right font-mono text-[13px] tabular-nums">{formatNumber(r.closed_trades)}</td>
                    <td className={cn("px-4 text-right font-mono text-[13px] tabular-nums", signClass(r.gross_pnl))}>{formatPnl(r.gross_pnl)}</td>
                    <td className="px-4 text-right font-mono text-[13px] tabular-nums">{formatCurrency(r.total_costs)}</td>
                    <td className={cn("px-4 text-right font-mono text-[13px] tabular-nums", signClass(r.net_pnl))}>{formatPnl(r.net_pnl)}</td>
                    <td className="px-4 text-right font-mono text-[13px] tabular-nums">{formatBps(r.avg_slippage_bps)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
