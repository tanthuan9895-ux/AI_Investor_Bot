import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: { value: number; label: string };
  /** kept for API compatibility; icons beside KPIs are not used in the new design */
  icon?: LucideIcon;
  variant?: "default" | "success" | "danger" | "warning";
  loading?: boolean;
  className?: string;
}

/** Legacy KPI card, restyled as a quiet metric. New code uses Metric / HeroMetric. */
export function StatCard({ title, value, subtitle, trend, loading, className }: StatCardProps) {
  const isEmpty = value === "" || value === null || value === undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-[14px] border border-line bg-surface p-5", className)}>
      <span className="text-label text-fg-2">{title}</span>
      {loading ? (
        <Skeleton className="mt-1 h-7 w-28" />
      ) : (
        <span className={cn("num truncate text-metric", isEmpty ? "text-fg-3" : "text-fg")}>{isEmpty ? "—" : value}</span>
      )}
      <div className="flex min-h-[16px] items-center gap-2 text-caption text-fg-3">
        {loading ? (
          <Skeleton className="h-3 w-20" />
        ) : (
          <>
            {trend && (
              <span className={cn("num font-medium", trend.value > 0 ? "text-gain" : trend.value < 0 ? "text-loss" : "text-fg-2")}>
                {trend.value > 0 ? "+" : trend.value < 0 ? "−" : ""}{Math.abs(trend.value)}% {trend.label}
              </span>
            )}
            {subtitle && <span className="truncate">{subtitle}</span>}
          </>
        )}
      </div>
    </div>
  );
}
