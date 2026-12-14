"use client";

import { cn } from "cn";
import { TrendingUp, TrendingDown, type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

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

const variantBorder: Record<string, string> = {
  default: "border-l-primary/20",
  success: "border-l-success/30",
  danger: "border-l-danger/30",
  warning: "border-l-warning/30",
};

const variantValueStyles: Record<string, string> = {
  default: "text-foreground",
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
};

const variantIconStyles: Record<string, string> = {
  default: "text-[var(--text-muted)]",
  success: "text-success/70",
  danger: "text-danger/70",
  warning: "text-warning/70",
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
    <Card
      className={cn(
        "border-l-2 card-interactive",
        variantBorder[variant],
        className
      )}
    >
      <CardContent className="flex flex-col gap-1 p-3">
        {/* Header row: label + icon */}
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {title}
          </span>
          {Icon && (
            <Icon className={cn("size-3.5", variantIconStyles[variant])} />
          )}
        </div>

        {/* Value */}
        {loading ? (
          <Skeleton className="h-6 w-20" />
        ) : (
          <span
            className={cn(
              "font-mono text-fin-value tabular-nums tracking-tight",
              isEmpty ? "text-muted-foreground" : variantValueStyles[variant]
            )}
          >
            {isEmpty ? "--" : value}
          </span>
        )}

        {/* Footer row: trend + subtitle */}
        <div className="flex items-center justify-between gap-1.5 min-h-[16px]">
          {loading ? (
            <Skeleton className="h-3 w-16" />
          ) : (
            <>
              {trend && (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 font-mono text-[10px] font-medium tabular-nums",
                    trend.value >= 0 ? "text-success" : "text-danger"
                  )}
                >
                  {trend.value >= 0 ? (
                    <TrendingUp className="size-2.5" />
                  ) : (
                    <TrendingDown className="size-2.5" />
                  )}
                  {trend.value >= 0 ? "+" : ""}
                  {trend.value}% {trend.label}
                </span>
              )}
              {subtitle && (
                <span className="text-[10px] text-[var(--text-muted)] truncate">
                  {subtitle}
                </span>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
