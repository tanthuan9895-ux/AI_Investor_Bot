"use client";

import { PageHeader } from "@/components/layout/page-header";
import { StrategyConfigCard } from "@/features/strategies/components/strategy-config-card";
import { VersionHistoryCard } from "@/features/strategies/components/version-history-card";

export default function StrategyVersionsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Phiên bản chiến lược"
        subtitle="Tham số của phiên bản đang chạy và mọi phiên bản đã lưu, với số lần backtest và thí nghiệm."
      />
      <StrategyConfigCard />
      <VersionHistoryCard />
    </div>
  );
}
