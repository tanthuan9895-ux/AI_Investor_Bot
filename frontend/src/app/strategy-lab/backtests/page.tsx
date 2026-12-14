"use client";

import { PageHeader } from "@/components/layout/page-header";
import { BacktestForm } from "@/features/strategies/components/backtest-form";
import { BacktestTable } from "@/features/strategies/components/backtest-table";

export default function BacktestsPage() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Backtests"
        subtitle="Historical validation and walk-forward analysis"
      />
      <BacktestForm />
      <BacktestTable />
    </div>
  );
}
