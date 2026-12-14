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

const variantAccent: Record<string, string> = {
  default: "border-l-primary",
  success: "border-l-positive",
  danger: "border-l-negative",
  warning: "border-l-caution",
};

const variantIcon: Record<string, string> = {
  default: "text-primary",
  success: "text-positive",
  danger: "text-negative",
  warning: "text-caution",
};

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
        "bg-surface-1 border border-subtle rounded-lg border-l-2 p-4",
        "transition-shadow duration-150 hover:shadow-sm",
        variantAccent[variant],
        className
      )}
    >
      {/* Header row: label + icon */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          {title}
        </span>
        {Icon && (
          <Icon className={cn("size-4", variantIcon[variant])} />
        )}
      </div>

      {/* Value */}
      {loading ? (
        <div className="mt-1.5">
          <div
            className={cn(
              "h-7 w-24 rounded-sm bg-surface-2/50",
              "bg-[length:200%_100%] animate-shimmer",
              "bg-gradient-to-r from-surface-2/50 via-surface-3/50 to-surface-2/50"
            )}
          />
        </div>
      ) : (
        <span
          className={cn(
            "block mt-1.5 text-[22px] font-mono font-semibold tabular-nums tracking-tight",
            isEmpty ? "text-tm" : "text-tp"
          )}
        >
          {isEmpty ? "--" : value}
        </span>
      )}

      {/* Footer row: trend + subtitle */}
      <div className="flex items-center justify-between gap-1.5 mt-1.5 min-h-[16px]">
        {loading ? (
          <div
            className={cn(
              "h-3 w-16 rounded-sm bg-surface-2/50",
              "bg-[length:200%_100%] animate-shimmer",
              "bg-gradient-to-r from-surface-2/50 via-surface-3/50 to-surface-2/50"
            )}
          />
        ) : (
          <>
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 font-mono text-[11px] font-medium tabular-nums",
                  trend.value >= 0 ? "text-positive" : "text-negative"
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
              <span className="text-[11px] text-tt truncate">
                {subtitle}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
