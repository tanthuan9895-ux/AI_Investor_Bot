"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataFreshnessTable } from "@/features/system/components/data-freshness-table";
import { DataStatsTable } from "@/features/system/components/data-stats-table";
import { DataActionsPanel } from "@/features/system/components/data-actions-panel";

export default function DataSourcesPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Data Sources"
        subtitle="Binance market data status"
      />
      <DataFreshnessTable />
      <DataStatsTable />
      <DataActionsPanel />
    </div>
  );
}
