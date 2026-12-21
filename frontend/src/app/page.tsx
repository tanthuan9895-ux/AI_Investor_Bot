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
  CostOverviewPanel,
  PerformanceOverviewPanel,
  SymbolComparisonPanel,
} from "@/features/dashboard/components/cost-performance";
import { useAnalyticsOverview } from "@/features/analytics/hooks/use-analytics";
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
  const overview = useAnalyticsOverview();

  const hasError = portfolio.isError && health.isError;

  if (hasError) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Dashboard" subtitle="AI Crypto Trading Overview" />
        <ErrorState
          title="Unable to connect to backend"
          message="The API server may be offline. Please check that the backend is running and try again."
          onRetry={() => {
            portfolio.refetch();
            signals.refetch();
            trades.refetch();
            freshness.refetch();
            health.refetch();
            overview.refetch();
          }}
        />
      </div>
    );
  }

  const isInitialLoading = portfolio.isLoading && health.isLoading;

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <PageHeader
        title="Dashboard"
        subtitle="AI Crypto Trading Overview"
        actions={
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              Paper Trading Mode
            </span>
            <div className="size-2 rounded-full bg-[var(--profit)] animate-pulse-soft" />
          </div>
        }
      />

      {/* 3-col KPI Row */}
      <KpiRow data={portfolio.data} loading={portfolio.isLoading} />

      {/* Performance + cost overview (closed paper trades, server-computed) */}
      {overview.isError ? (
        <ErrorState
          title="Failed to load performance overview"
          message={overview.error?.message}
          onRetry={() => overview.refetch()}
        />
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            <PerformanceOverviewPanel data={overview.data} loading={overview.isLoading} />
            <CostOverviewPanel data={overview.data} loading={overview.isLoading} />
          </div>
          <SymbolComparisonPanel data={overview.data} loading={overview.isLoading} />
        </>
      )}

      {/* Large chart (col-span-2) + System Health (col-span-1) */}
      <div className="grid gap-5 lg:grid-cols-3">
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

      {/* Bottom: 2-col Signals + Activity */}
      <div className="grid gap-5 lg:grid-cols-2">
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
