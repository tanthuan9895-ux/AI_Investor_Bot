"use client";

import {
  Zap,
  CheckCircle,
  XCircle,
  Eye,
  Clock,
  ArrowRightLeft,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { StatCard } from "@/components/common/stat-card";
import { formatNumber, formatPercent } from "@/lib/formatters";
import type { MonthlySummary } from "@/types";

interface MonthlySignalMetricsProps {
  data: MonthlySummary | undefined;
  loading: boolean;
}

export function MonthlySignalMetrics({
  data,
  loading,
}: MonthlySignalMetricsProps) {
  const conversionRate =
    data && data.signals_generated > 0
      ? (data.trades_opened / data.signals_generated) * 100
      : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Signal Activity</CardTitle>
        <CardDescription>
          Signals are not trades. Only approved signals that were executed count
          as trades.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard
            title="Signals Generated"
            value={loading ? "--" : formatNumber(data?.signals_generated)}
            icon={Zap}
            loading={loading}
          />
          <StatCard
            title="Signals Approved"
            value={loading ? "--" : formatNumber(data?.signals_approved)}
            icon={CheckCircle}
            variant="success"
            loading={loading}
          />
          <StatCard
            title="Signals Rejected"
            value={loading ? "--" : formatNumber(data?.signals_rejected)}
            icon={XCircle}
            variant="danger"
            loading={loading}
          />
          <StatCard
            title="Watchlist Signals"
            value={loading ? "--" : formatNumber(data?.signals_watchlist)}
            icon={Eye}
            variant="warning"
            loading={loading}
          />
          <StatCard
            title="Expired Signals"
            value={loading ? "--" : formatNumber(data?.signals_expired)}
            icon={Clock}
            loading={loading}
          />
          <StatCard
            title="Signal to Execution"
            value={
              loading
                ? "--"
                : conversionRate !== null
                  ? formatPercent(conversionRate)
                  : "--"
            }
            icon={ArrowRightLeft}
            loading={loading}
            subtitle="Conversion rate"
          />
        </div>
        {!loading && (
          <p className="mt-4 text-xs text-muted-foreground">
            Signal to Execution rate measures how many generated signals
            resulted in an opened trade. A low rate is normal when the strategy
            is selective.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
