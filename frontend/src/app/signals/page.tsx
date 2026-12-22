"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { SignalTable } from "@/features/signals/components/signal-table";
import {
  SignalFiltersBar,
  type SignalFilters,
} from "@/features/signals/components/signal-filters";
import { useSignalHistory } from "@/features/signals/hooks/use-signals";
import { Radio } from "lucide-react";

const DEFAULT_FILTERS: SignalFilters = {
  symbol: "All",
  status: "All",
  direction: "All",
};

export default function SignalsPage() {
  const [filters, setFilters] = useState<SignalFilters>(DEFAULT_FILTERS);
  const { data, isLoading, isError, error, refetch } = useSignalHistory(
    filters.symbol !== "All" ? filters.symbol : undefined,
    50,
  );

  const filteredSignals = useMemo(() => {
    if (!data?.signals) return [];
    return data.signals.filter((s) => {
      if (filters.status !== "All" && s.status !== filters.status) return false;
      if (filters.direction !== "All" && s.direction !== filters.direction)
        return false;
      return true;
    });
  }, [data?.signals, filters.status, filters.direction]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Tín hiệu"
        subtitle="Tín hiệu là đề xuất, chưa phải lệnh đã vào"
      />

      <SignalFiltersBar filters={filters} onChange={setFilters} />

      {isError ? (
        <ErrorState
          message={error?.message ?? "Failed to load signals"}
          onRetry={() => refetch()}
        />
      ) : !isLoading && filteredSignals.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No signals found"
          description="Adjust your filters or wait for new signals to be generated."
        />
      ) : (
        <SignalTable signals={filteredSignals} loading={isLoading} />
      )}
    </div>
  );
}
