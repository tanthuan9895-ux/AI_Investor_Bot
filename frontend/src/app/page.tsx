"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/common/error-state";
import { SkeletonCard, SkeletonChart } from "@/components/common/loading-skeleton";
import { KpiRow } from "@/features/dashboard/components/kpi-row";
import { EquityCurve } from "@/features/dashboard/components/equity-curve";
import { RecentSignals } from "@/features/dashboard/components/recent-signals";
import { SystemHealthSummary } from "@/features/dashboard/components/system-health-summary";
import { RecentActivity } from "@/features/dashboard/components/recent-activity";
import {
  useDashboardPortfolio,
  useDashboardPendingSignals,
  useDashboardRecentTrades,
  useDashboardFreshness,
  useDashboardHealth,
} from "@/features/dashboard/hooks/use-dashboard";

export default function OverviewPage() {
  const portfolio = useDashboardPortfolio();
  const signals = useDashboardPendingSignals();
  const trades = useDashboardRecentTrades();
  const freshness = useDashboardFreshness();
  const health = useDashboardHealth();

  const hasError =
    portfolio.isError &&
    health.isError;

  if (hasError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Overview" subtitle="Paper Trading Dashboard" />
        <ErrorState
          title="Unable to connect to backend"
          message="The API server may be offline. Please check that the backend is running and try again."
          onRetry={() => {
            portfolio.refetch();
            signals.refetch();
            trades.refetch();
            freshness.refetch();
            health.refetch();
          }}
        />
      </div>
    );
  }

  const isInitialLoading =
    portfolio.isLoading && health.isLoading;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Overview" subtitle="Paper Trading Dashboard" />

      {/* KPI Row */}
      <KpiRow data={portfolio.data} loading={portfolio.isLoading} />

      {/* Equity Curve + System Health */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {isInitialLoading ? (
            <SkeletonChart />
          ) : (
            <EquityCurve
              data={portfolio.data}
              loading={portfolio.isLoading}
            />
          )}
        </div>
        <div>
          {isInitialLoading ? (
            <SkeletonCard />
          ) : (
            <SystemHealthSummary
              health={health.data}
              freshness={freshness.data}
              loading={health.isLoading || freshness.isLoading}
            />
          )}
        </div>
      </div>

      {/* Signals + Recent Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        {isInitialLoading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          <>
            <RecentSignals
              signals={signals.data?.signals}
              loading={signals.isLoading}
            />
            <RecentActivity
              trades={trades.data?.closed.trades}
              loading={trades.isLoading}
            />
          </>
        )}
      </div>
    </div>
  );
}
