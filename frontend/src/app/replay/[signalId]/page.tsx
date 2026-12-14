"use client";

import { useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";
import { ErrorState } from "@/components/common/error-state";
import { SkeletonCard, SkeletonChart } from "@/components/common/loading-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { DecisionTimeline } from "@/features/replay/components/decision-timeline";
import { ReplayChart } from "@/features/replay/components/replay-chart";
import { ReplayFeaturePanel } from "@/features/replay/components/replay-feature-panel";
import { useReplayDetail } from "@/features/replay/hooks/use-replay";

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <SkeletonChart />
          <SkeletonCard />
        </div>
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ReplayDetailPage() {
  const params = useParams<{ signalId: string }>();
  const signalUid = params.signalId ?? "";

  const { data, isLoading, isError, error, refetch } =
    useReplayDetail(signalUid);

  if (isLoading) {
    return <LoadingSkeleton />;
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Decision Replay"
          subtitle={`Signal ${signalUid}`}
        />
        <Card>
          <CardContent>
            <ErrorState
              message={error?.message ?? "Failed to load replay detail"}
              onRetry={() => refetch()}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const { signal, feature_snapshot } = data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Decision Replay"
        subtitle={`${signal.symbol} ${signal.direction}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={signal.status} />
            <StatusBadge status={data.decision.approval_status} />
            <span className="text-xs text-muted-foreground">
              v{signal.strategy_version}
            </span>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left column — charts + feature panel */}
        <div className="space-y-6">
          <ReplayChart
            candlesAtSignal={data.candles_at_signal_time}
            subsequentCandles={data.subsequent_price_evolution?.candles ?? []}
            tradePlan={signal.trade_plan}
            actualEntry={data.execution?.actual_entry}
          />

          {feature_snapshot && (
            <ReplayFeaturePanel snapshot={feature_snapshot} />
          )}
        </div>

        {/* Right column — decision timeline */}
        <div>
          <Card>
            <CardContent>
              <h3 className="mb-4 text-sm font-semibold text-foreground">
                Decision Timeline
              </h3>
              <DecisionTimeline data={data} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
