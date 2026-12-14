"use client";

import { cn } from "cn";
import {
  Zap,
  CheckCircle,
  XCircle,
  Eye,
  Clock,
  ArrowRightLeft,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatPercent } from "@/lib/formatters";
import type { MonthlySummary } from "@/types";

interface MonthlySignalMetricsProps {
  data: MonthlySummary | undefined;
  loading: boolean;
}

function MetricCell({
  label,
  value,
  icon: Icon,
  loading,
  color,
  sub,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  loading: boolean;
  color?: string;
  sub?: string;
}) {
  if (loading) return <Skeleton className="h-12" />;
  return (
    <div className="rounded-sm border border-border/50 px-2 py-1.5">
      <div className="flex items-center gap-1">
        <Icon className="size-3 text-muted-foreground" />
        <span className="text-metadata text-muted-foreground uppercase tracking-wider">{label}</span>
      </div>
      <p className={cn("font-data text-body-sm font-semibold mt-0.5", color)}>{value}</p>
      {sub && <span className="text-metadata text-muted-foreground">{sub}</span>}
    </div>
  );
}

export function MonthlySignalMetrics({ data, loading }: MonthlySignalMetricsProps) {
  const conversionRate =
    data && data.signals_generated > 0
      ? (data.trades_opened / data.signals_generated) * 100
      : null;

  return (
    <div className="rounded-md border border-border bg-card p-3 space-y-2">
      <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Signal Activity</span>
      <p className="text-metadata text-muted-foreground">
        Signals are not trades. Only executed signals count as trades.
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <MetricCell label="Generated" value={loading ? "--" : formatNumber(data?.signals_generated)} icon={Zap} loading={loading} />
        <MetricCell label="Approved" value={loading ? "--" : formatNumber(data?.signals_approved)} icon={CheckCircle} loading={loading} color="text-success" />
        <MetricCell label="Rejected" value={loading ? "--" : formatNumber(data?.signals_rejected)} icon={XCircle} loading={loading} color="text-danger" />
        <MetricCell label="Watchlist" value={loading ? "--" : formatNumber(data?.signals_watchlist)} icon={Eye} loading={loading} color="text-warning" />
        <MetricCell label="Expired" value={loading ? "--" : formatNumber(data?.signals_expired)} icon={Clock} loading={loading} />
        <MetricCell
          label="Conversion"
          value={loading ? "--" : conversionRate !== null ? formatPercent(conversionRate) : "--"}
          icon={ArrowRightLeft}
          loading={loading}
          sub="Signal to execution"
        />
      </div>

      {!loading && (
        <p className="text-metadata text-muted-foreground">
          A low conversion rate is normal when the strategy is selective.
        </p>
      )}
    </div>
  );
}
