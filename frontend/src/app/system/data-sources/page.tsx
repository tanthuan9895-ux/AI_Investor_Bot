"use client";

import { PageHeader } from "@/components/layout/page-header";
import { DataFreshnessTable } from "@/features/system/components/data-freshness-table";
import { DataStatsTable } from "@/features/system/components/data-stats-table";
import { DataActionsPanel } from "@/features/system/components/data-actions-panel";

export default function DataSourcesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Nguồn dữ liệu"
        subtitle="Trạng thái dữ liệu thị trường công khai từ Binance"
      />
      <DataFreshnessTable />
      <DataStatsTable />
      <DataActionsPanel />
    </div>
  );
}
