"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { MonthSelector, currentUtcMonth } from "@/features/analytics/components/month-selector";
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

/** Monthly analysis: signals, closed-trade results and costs, per-coin comparison and trading frequency. */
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

  return (
    <>
      <PageHeader
        title="Phân tích theo tháng"
        subtitle="Lệnh giả lập đã đóng theo tháng (UTC), đã trừ chi phí mô phỏng"
      />
      <MonthSelector
        year={year}
        month={month}
        symbol={symbol}
        strategyVersion={strategyVersion}
        timeframe={timeframe}
        onMonthChange={(y, m) => { setYear(y); setMonth(m); }}
        onSymbolChange={setSymbol}
        onStrategyVersionChange={setStrategyVersion}
        onTimeframeChange={setTimeframe}
      />
      <MonthlyTradeMetrics data={summary.data} loading={summary.isLoading} error={summary.isError} retry={() => summary.refetch()} />
      <MonthlySignalMetrics data={summary.data} loading={summary.isLoading} error={summary.isError} retry={() => summary.refetch()} />
      <CoinComparisonTable data={coins.data} loading={coins.isLoading} error={coins.isError} retry={() => coins.refetch()} />
      <FrequencyChart data={frequency.data} loading={frequency.isLoading} error={frequency.isError} retry={() => frequency.refetch()} />
    </>
  );
}
