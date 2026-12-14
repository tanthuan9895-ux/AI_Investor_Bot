"use client";

import { cn } from "@/lib/utils";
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
  if (loading) return <Skeleton className="h-14 rounded-lg" />;
  return (
    <div className="glass-kpi !p-3">
      <div className="flex items-center gap-1.5">
        <Icon className="size-3 text-[var(--text-tertiary)]" />
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-tertiary)]">{label}</span>
      </div>
      <p className={cn("font-mono text-[15px] font-semibold tabular-nums mt-1", color ?? "text-[var(--text-primary)]")}>{value}</p>
      {sub && <span className="text-[10px] text-[var(--text-muted)]">{sub}</span>}
    </div>
  );
}

export function MonthlySignalMetrics({ data, loading }: MonthlySignalMetricsProps) {
  const conversionRate =
    data && data.signals_generated > 0
      ? (data.trades_opened / data.signals_generated) * 100
      : null;

  return (
    <div className="glass-panel p-5 space-y-3">
      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Signal Activity</span>
      <p className="text-[11px] text-[var(--text-muted)]">
        Signals are not trades. Only executed signals count as trades.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MetricCell label="Generated" value={loading ? "--" : formatNumber(data?.signals_generated)} icon={Zap} loading={loading} />
        <MetricCell label="Approved" value={loading ? "--" : formatNumber(data?.signals_approved)} icon={CheckCircle} loading={loading} color="text-[var(--profit)]" />
        <MetricCell label="Rejected" value={loading ? "--" : formatNumber(data?.signals_rejected)} icon={XCircle} loading={loading} color="text-[var(--loss)]" />
        <MetricCell label="Watchlist" value={loading ? "--" : formatNumber(data?.signals_watchlist)} icon={Eye} loading={loading} color="text-[var(--caution)]" />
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
        <p className="text-[10px] italic text-[var(--text-muted)]">
          A low conversion rate is normal when the strategy is selective.
        </p>
      )}
    </div>
  );
}
