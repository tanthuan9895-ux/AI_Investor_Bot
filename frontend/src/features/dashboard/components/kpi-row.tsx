"use client";

import { cn } from "@/lib/utils";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Target,
  BarChart3,
  Activity,
} from "lucide-react";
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

/* ---------- Tiny sparkline (SVG) ---------- */
function MiniSparkline({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  // Deterministic decorative sparkline
  const points = "0,20 8,16 16,18 24,10 32,12 40,6 48,8 56,4 64,7";
  return (
    <svg
      viewBox="0 0 64 24"
      fill="none"
      className={cn("w-16 h-6 opacity-60", className)}
    >
      <polyline
        points={points}
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

/* ---------- Percentage ring (SVG) ---------- */
function MiniRing({
  value,
  color,
  className,
}: {
  value: number;
  color: string;
  className?: string;
}) {
  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, value));
  const offset = circumference - (pct / 100) * circumference;

  return (
    <svg viewBox="0 0 28 28" className={cn("size-7", className)}>
      <circle
        cx="14"
        cy="14"
        r={radius}
        fill="none"
        stroke="var(--border-subtle)"
        strokeWidth="2.5"
      />
      <circle
        cx="14"
        cy="14"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 14 14)"
      />
    </svg>
  );
}

/* ---------- Shimmer placeholder ---------- */
function KpiShimmer() {
  return (
    <div className="glass-kpi animate-pulse">
      <div className="h-3 w-20 rounded-sm bg-[var(--border-subtle)] mb-3" />
      <div className="h-7 w-28 rounded-sm bg-[var(--border-subtle)]" />
    </div>
  );
}

/* ---------- Single KPI Card ---------- */
interface KpiCardProps {
  label: string;
  value: string;
  icon: React.ElementType;
  accentColor: string;
  accentMuted: string;
  mini?: React.ReactNode;
  loading?: boolean;
}

function KpiCard({
  label,
  value,
  icon: Icon,
  accentColor,
  accentMuted,
  mini,
  loading,
}: KpiCardProps) {
  if (loading) return <KpiShimmer />;

  return (
    <div className="glass-kpi group">
      {/* Subtle top gradient glow */}
      <div
        className="absolute inset-x-0 top-0 h-[1px]"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${accentColor} 50%, transparent 100%)`,
          opacity: 0.3,
        }}
      />

      {/* Header: label + icon */}
      <div className="flex items-center justify-between mb-3">
        <span className="label-text">{label}</span>
        <div
          className="flex items-center justify-center size-8 rounded-lg"
          style={{ background: accentMuted }}
        >
          <Icon className="size-4" style={{ color: accentColor }} />
        </div>
      </div>

      {/* Value + mini viz */}
      <div className="flex items-end justify-between">
        <span
          className={cn(
            "text-[28px] font-mono font-semibold tabular-nums tracking-tight leading-none",
            value === "--"
              ? "text-[var(--text-muted)]"
              : "text-[var(--text-primary)]"
          )}
        >
          {value}
        </span>
        {mini}
      </div>
    </div>
  );
}

/* ---------- KPI Row ---------- */
export function KpiRow({ data, loading }: KpiRowProps) {
  const pnlPositive = data ? data.realized_pnl >= 0 : true;
  const winRate = data?.win_rate ?? 0;

  const profitFactor =
    data && data.total_trades > 0 && data.loss_count > 0 && data.win_count > 0
      ? null
      : null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {/* KPI 1 — Paper Equity (violet) */}
      <KpiCard
        label="Paper Equity"
        value={data ? formatCurrency(data.equity) : "--"}
        icon={DollarSign}
        accentColor="var(--accent-violet)"
        accentMuted="var(--accent-violet-muted)"
        loading={loading}
        mini={
          <MiniSparkline color="var(--accent-violet)" />
        }
      />

      {/* KPI 2 — Net PnL (blue / green / red) */}
      <KpiCard
        label="Net PnL"
        value={data ? formatPnl(data.realized_pnl) : "--"}
        icon={pnlPositive ? TrendingUp : TrendingDown}
        accentColor={pnlPositive ? "var(--profit)" : "var(--loss)"}
        accentMuted={pnlPositive ? "var(--profit-muted)" : "var(--loss-muted)"}
        loading={loading}
        mini={
          <MiniSparkline
            color={pnlPositive ? "var(--profit)" : "var(--loss)"}
          />
        }
      />

      {/* KPI 3 — Win Rate (cyan) */}
      <KpiCard
        label="Win Rate"
        value={data ? formatPercent(data.win_rate) : "--"}
        icon={Target}
        accentColor="var(--accent-cyan)"
        accentMuted="var(--accent-cyan-muted)"
        loading={loading}
        mini={
          <div className="flex items-center gap-2">
            <MiniRing value={winRate} color="var(--accent-cyan)" />
            {data && (
              <span className="text-[11px] text-[var(--text-tertiary)] font-mono tabular-nums">
                {data.win_count}W/{data.loss_count}L
              </span>
            )}
          </div>
        }
      />
    </div>
  );
}
