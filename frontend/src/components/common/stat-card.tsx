"use client";

import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown, type LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: { value: number; label: string };
  icon?: LucideIcon;
  variant?: "default" | "success" | "danger" | "warning";
  loading?: boolean;
  className?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  trend,
  icon: Icon,
  variant = "default",
  loading = false,
  className,
}: StatCardProps) {
  const isEmpty = value === undefined || value === null || value === "--";

  return (
    <div
      className={cn(
        "glass-kpi relative",
        className,
      )}
    >
      {/* Header row: label + icon */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
          {title}
        </span>
        {Icon && (
          <Icon className="size-5 text-[var(--text-muted)] opacity-50" />
        )}
      </div>

      {/* Value */}
      {loading ? (
        <div className="mt-2">
          <div
            className={cn(
              "h-8 w-28 rounded-md",
              "bg-[length:200%_100%] animate-shimmer",
              "bg-gradient-to-r from-[var(--glass-bg)] via-[var(--glass-highlight)] to-[var(--glass-bg)]",
            )}
          />
        </div>
      ) : (
        <span
          className={cn(
            "block mt-2 text-[28px] font-semibold font-mono tabular-nums tracking-tight",
            isEmpty ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]",
          )}
        >
          {isEmpty ? "--" : value}
        </span>
      )}

      {/* Footer row: trend + subtitle */}
      <div className="flex items-center justify-between gap-2 mt-2 min-h-[18px]">
        {loading ? (
          <div
            className={cn(
              "h-3.5 w-20 rounded-sm",
              "bg-[length:200%_100%] animate-shimmer",
              "bg-gradient-to-r from-[var(--glass-bg)] via-[var(--glass-highlight)] to-[var(--glass-bg)]",
            )}
          />
        ) : (
          <>
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                  trend.value >= 0
                    ? "bg-[var(--profit-muted)] text-[var(--profit)]"
                    : "bg-[var(--loss-muted)] text-[var(--loss)]",
                )}
              >
                {trend.value >= 0 ? (
                  <TrendingUp className="size-3" />
                ) : (
                  <TrendingDown className="size-3" />
                )}
                {trend.value >= 0 ? "+" : ""}
                {trend.value}% {trend.label}
              </span>
            )}
            {subtitle && (
              <span className="text-[11px] text-[var(--text-tertiary)] truncate">
                {subtitle}
              </span>
            )}
          </>
        )}
      </div>

      {/* Sparkline placeholder area */}
      <div className="absolute bottom-0 left-0 right-0 h-8 opacity-20 pointer-events-none" />
    </div>
  );
}
