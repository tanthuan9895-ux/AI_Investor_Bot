"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/common/error-state";
import { MonthSelector } from "@/features/analytics/components/month-selector";
import { MonthlySignalMetrics } from "@/features/analytics/components/monthly-signal-metrics";
import { MonthlyTradeMetrics } from "@/features/analytics/components/monthly-trade-metrics";
import { CoinComparisonTable } from "@/features/analytics/components/coin-comparison-table";
import { FrequencyChart } from "@/features/analytics/components/frequency-chart";
import {
  useMonthlySummary,
  useCoinComparison,
  useTradingFrequency,
} from "@/features/analytics/hooks/use-analytics";

function getCurrentYearMonth(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

export default function AnalyticsPage() {
  const current = getCurrentYearMonth();
  const [year, setYear] = useState(current.year);
  const [month, setMonth] = useState(current.month);
  const [symbol, setSymbol] = useState<string | undefined>(undefined);

  const summary = useMonthlySummary(year, month, symbol);
  const coins = useCoinComparison(year, month);
  const frequency = useTradingFrequency(12);

  function handleMonthChange(newYear: number, newMonth: number) {
    setYear(newYear);
    setMonth(newMonth);
  }

  function handleSymbolChange(newSymbol: string | undefined) {
    setSymbol(newSymbol);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Monthly Analytics"
        subtitle="Trading activity and performance analysis"
        actions={
          <MonthSelector
            year={year}
            month={month}
            symbol={symbol}
            onMonthChange={handleMonthChange}
            onSymbolChange={handleSymbolChange}
          />
        }
      />

      {/* Section 1: Signal Activity + Trade Performance — side by side */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          {summary.isError ? (
            <ErrorState
              title="Failed to load signal metrics"
              message={summary.error?.message}
              onRetry={() => summary.refetch()}
            />
          ) : (
            <MonthlySignalMetrics
              data={summary.data}
              loading={summary.isLoading}
            />
          )}
        </div>
        <div>
          {summary.isError ? (
            <ErrorState
              title="Failed to load trade metrics"
              message={summary.error?.message}
              onRetry={() => summary.refetch()}
            />
          ) : (
            <MonthlyTradeMetrics
              data={summary.data}
              loading={summary.isLoading}
            />
          )}
        </div>
      </div>

      {/* Section 2: Per-Coin Comparison — full width */}
      <div>
        {coins.isError ? (
          <ErrorState
            title="Failed to load coin comparison"
            message={coins.error?.message}
            onRetry={() => coins.refetch()}
          />
        ) : (
          <CoinComparisonTable data={coins.data} loading={coins.isLoading} />
        )}
      </div>

      {/* Section 3: Trading Frequency Analysis — full width */}
      <div>
        {frequency.isError ? (
          <ErrorState
            title="Failed to load frequency data"
            message={frequency.error?.message}
            onRetry={() => frequency.refetch()}
          />
        ) : (
          <FrequencyChart data={frequency.data} loading={frequency.isLoading} />
        )}
      </div>
    </div>
  );
}
