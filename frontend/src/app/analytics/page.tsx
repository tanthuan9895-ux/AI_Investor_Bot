"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/common/error-state";
import {
  MonthSelector,
  currentUtcMonth,
} from "@/features/analytics/components/month-selector";
import { MonthlySignalMetrics } from "@/features/analytics/components/monthly-signal-metrics";
import { MonthlyTradeMetrics } from "@/features/analytics/components/monthly-trade-metrics";
import { CoinComparisonTable } from "@/features/analytics/components/coin-comparison-table";
import { FrequencyChart } from "@/features/analytics/components/frequency-chart";
import {
  useMonthlySummary,
  useCoinComparison,
  useTradingFrequency,
} from "@/features/analytics/hooks/use-analytics";
import type { TimeframeFilter } from "@/types";

export default function AnalyticsPage() {
  const current = currentUtcMonth();
  const [year, setYear] = useState(current.year);
  const [month, setMonth] = useState(current.month);
  const [symbol, setSymbol] = useState<string | undefined>(undefined);
  const [strategyVersion, setStrategyVersion] = useState<number | undefined>(undefined);
  const [timeframe, setTimeframe] = useState<TimeframeFilter | undefined>(undefined);

  const summary = useMonthlySummary(year, month, { symbol, strategyVersion, timeframe });
  const coins = useCoinComparison(year, month, { strategyVersion, timeframe });
  const frequency = useTradingFrequency(12);

  function handleMonthChange(newYear: number, newMonth: number) {
    setYear(newYear);
    setMonth(newMonth);
  }

  function handleSymbolChange(newSymbol: string | undefined) {
    setSymbol(newSymbol);
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Phân tích theo tháng"
        subtitle="Lệnh giả lập đã đóng theo tháng (UTC), đã trừ chi phí mô phỏng"
        actions={
          <MonthSelector
            year={year}
            month={month}
            symbol={symbol}
            strategyVersion={strategyVersion}
            timeframe={timeframe}
            onMonthChange={handleMonthChange}
            onSymbolChange={handleSymbolChange}
            onStrategyVersionChange={setStrategyVersion}
            onTimeframeChange={setTimeframe}
          />
        }
      />

      {/* Signal Activity + Trade Performance */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          {summary.isError ? (
            <ErrorState title="Failed to load signal metrics" message={summary.error?.message} onRetry={() => summary.refetch()} />
          ) : (
            <MonthlySignalMetrics data={summary.data} loading={summary.isLoading} />
          )}
        </div>
        <div>
          {summary.isError ? (
            <ErrorState title="Failed to load trade metrics" message={summary.error?.message} onRetry={() => summary.refetch()} />
          ) : (
            <MonthlyTradeMetrics data={summary.data} loading={summary.isLoading} />
          )}
        </div>
      </div>

      {/* Per-Coin Comparison */}
      {coins.isError ? (
        <ErrorState title="Failed to load coin comparison" message={coins.error?.message} onRetry={() => coins.refetch()} />
      ) : (
        <CoinComparisonTable data={coins.data} loading={coins.isLoading} />
      )}

      {/* Trading Frequency */}
      {frequency.isError ? (
        <ErrorState title="Failed to load frequency data" message={frequency.error?.message} onRetry={() => frequency.refetch()} />
      ) : (
        <FrequencyChart data={frequency.data} loading={frequency.isLoading} />
      )}
    </div>
  );
}
