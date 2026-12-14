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

const variantStyles: Record<string, string> = {
  default: "",
  success: "ring-success/20",
  danger: "ring-danger/20",
  warning: "ring-warning/20",
};

const variantValueStyles: Record<string, string> = {
  default: "text-foreground",
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
};

const variantIconStyles: Record<string, string> = {
  default: "text-muted-foreground",
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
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
    <Card className={cn(variantStyles[variant], className)}>
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-metadata text-muted-foreground">{title}</span>
          {Icon && (
            <Icon className={cn("size-4", variantIconStyles[variant])} />
          )}
        </div>

        {loading ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <span
            className={cn(
              "text-2xl font-semibold tracking-tight",
              isEmpty ? "text-muted-foreground" : variantValueStyles[variant]
            )}
          >
            {isEmpty ? "--" : value}
          </span>
        )}

        <div className="flex items-center justify-between gap-2">
          {loading ? (
            <Skeleton className="h-4 w-20" />
          ) : (
            <>
              {trend && (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 text-xs font-medium",
                    trend.value >= 0 ? "text-success" : "text-danger"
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
                <span className="text-metadata text-muted-foreground truncate">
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
