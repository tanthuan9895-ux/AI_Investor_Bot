"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ServiceHealthCards } from "@/features/system/components/service-health-cards";
import { DataFreshnessTable } from "@/features/system/components/data-freshness-table";
import { DataStatsTable } from "@/features/system/components/data-stats-table";
import { DataActionsPanel } from "@/features/system/components/data-actions-panel";

export default function SystemHealthPage() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="System Health"
        subtitle="Service status and monitoring"
      />
      <ServiceHealthCards />
      <DataFreshnessTable />
      <DataStatsTable />
      <DataActionsPanel />
    </div>
  );
}
