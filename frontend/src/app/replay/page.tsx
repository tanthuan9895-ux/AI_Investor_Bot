"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { SkeletonTable } from "@/components/common/loading-skeleton";
import { ReplaySignalList } from "@/features/replay/components/replay-signal-list";
import { useReplayableSignals } from "@/features/replay/hooks/use-replay";
import { Search, History } from "lucide-react";

export default function ReplayPage() {
  const [symbolFilter, setSymbolFilter] = useState("");

  const symbolParam = symbolFilter.trim().toUpperCase() || undefined;
  const { data, isLoading, isError, error, refetch } = useReplayableSignals(
    symbolParam,
    50,
  );

  const signals = data?.signals ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Decision Replay"
        subtitle="Reconstruct historical signal decisions"
        actions={
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Filter by symbol..."
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              className="pl-8"
            />
          </div>
        }
      />

      <Card>
        <CardContent>
          {isLoading && <SkeletonTable rows={8} cols={8} />}

          {isError && (
            <ErrorState
              message={error?.message ?? "Failed to load replay signals"}
              onRetry={() => refetch()}
            />
          )}

          {!isLoading && !isError && signals.length === 0 && (
            <EmptyState
              icon={History}
              title="No signals available for replay"
              description={
                symbolParam
                  ? `No signals found for "${symbolParam}". Try a different symbol or clear the filter.`
                  : "No signals have been generated yet. Signals will appear here once the strategy pipeline runs."
              }
            />
          )}

          {!isLoading && !isError && signals.length > 0 && (
            <ReplaySignalList signals={signals} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
