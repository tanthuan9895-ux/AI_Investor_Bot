"use client";

import { cn } from "@/lib/utils";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Target,
} from "lucide-react";
import {
  formatCurrency,
  formatPnl,
} from "@/lib/formatters";
import type { DashboardData } from "@/types";

interface KpiRowProps {
  data: DashboardData | undefined;
  loading: boolean;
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
  const realized = data?.realized_pnl ?? null;
  const pnlPositive = realized === null || realized >= 0;
  // win_rate is a percentage (0-100) of CLOSED trades; null when there are none.
  const winRate = data?.win_rate ?? null;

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
          data?.source === "INITIAL_PAPER_EQUITY" ? (
            <span className="text-[11px] text-[var(--text-tertiary)]">starting balance</span>
          ) : data?.source === "UNAVAILABLE" ? (
            <span className="text-[11px] text-[var(--text-muted)]">no snapshot yet</span>
          ) : undefined
        }
      />

      {/* KPI 2 — Net PnL (blue / green / red) */}
      <KpiCard
        label="Realized Net PnL"
        value={formatPnl(realized)}
        icon={pnlPositive ? TrendingUp : TrendingDown}
        accentColor={pnlPositive ? "var(--profit)" : "var(--loss)"}
        accentMuted={pnlPositive ? "var(--profit-muted)" : "var(--loss-muted)"}
        loading={loading}
      />

      {/* KPI 3 — Win Rate (cyan) */}
      <KpiCard
        label="Win Rate"
        value={winRate === null ? "--" : `${winRate.toFixed(1)}%`}
        icon={Target}
        accentColor="var(--accent-cyan)"
        accentMuted="var(--accent-cyan-muted)"
        loading={loading}
        mini={
          <div className="flex items-center gap-2">
            {winRate !== null && <MiniRing value={winRate} color="var(--accent-cyan)" />}
            {data && data.win_count !== null && data.loss_count !== null && (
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
