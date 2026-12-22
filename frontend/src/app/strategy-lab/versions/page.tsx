"use client";

import { PageHeader } from "@/components/layout/page-header";
import { StrategyConfigCard } from "@/features/strategies/components/strategy-config-card";

export default function StrategyVersionsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Phiên bản chiến lược"
        subtitle="Cấu hình và tham số của chiến lược đang chạy"
      />
      <StrategyConfigCard />
    </div>
  );
}
