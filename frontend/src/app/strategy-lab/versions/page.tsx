"use client";

import { PageHeader } from "@/components/layout/page-header";
import { StrategyConfigCard } from "@/features/strategies/components/strategy-config-card";

export default function StrategyVersionsPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Strategy Versions"
        subtitle="Active strategy configuration and parameter details"
      />
      <StrategyConfigCard />
    </div>
  );
}
