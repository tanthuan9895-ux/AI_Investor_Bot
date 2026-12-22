"use client";

import { PageHeader } from "@/components/layout/page-header";
import { BacktestForm } from "@/features/strategies/components/backtest-form";
import { BacktestTable } from "@/features/strategies/components/backtest-table";

export default function BacktestsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Backtest"
        subtitle="Mô phỏng chiến lược trên dữ liệu quá khứ, kể cả walk-forward. Không đặt lệnh, không ảnh hưởng tới chạy thử PAPER."
      />
      <BacktestForm />
      <BacktestTable limit={30} />
    </div>
  );
}
