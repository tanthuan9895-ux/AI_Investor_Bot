"use client";

import { latest } from "@/lib/series";
import { useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/common/error-state";
import { MarketControls } from "@/features/market/components/market-controls";
import { CandlestickChart } from "@/features/market/components/candlestick-chart";
import { IndicatorPanel } from "@/features/market/components/indicator-panel";
import {
  useCandles,
  useIndicators,
  useSymbolFreshness,
} from "@/features/market/hooks/use-market";
import type { SymbolId, TimeframeId } from "@/types";

const VALID_SYMBOLS: SymbolId[] = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"];

function normalizeSymbol(raw: string): SymbolId {
  const upper = raw.toUpperCase() as SymbolId;
  return VALID_SYMBOLS.includes(upper) ? upper : "BTCUSDT";
}

export default function MarketSymbolPage() {
  const params = useParams<{ symbol: string }>();
  const initialSymbol = normalizeSymbol(params.symbol ?? "BTCUSDT");

  const [symbol, setSymbol] = useState<SymbolId>(initialSymbol);
  const [timeframe, setTimeframe] = useState<TimeframeId>("1h");

  const candlesQuery = useCandles(symbol, timeframe);
  const indicatorsQuery = useIndicators(symbol, timeframe);
  const freshnessQuery = useSymbolFreshness(symbol, timeframe);

  const latestIndicator =
    // indicators come back newest first: pick the newest by time, not by position
    latest(indicatorsQuery.data?.indicators, (i) => i.open_time);

  const hasError = candlesQuery.isError || indicatorsQuery.isError;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Market Intelligence"
        subtitle={`Analysis for ${symbol}`}
      />

      <MarketControls
        symbol={symbol}
        timeframe={timeframe}
        onSymbolChange={setSymbol}
        onTimeframeChange={setTimeframe}
        freshness={freshnessQuery.data ?? null}
      />

      {hasError ? (
        <ErrorState
          title="Failed to load market data"
          message={
            candlesQuery.error?.message ??
            indicatorsQuery.error?.message ??
            "Could not reach the backend. Is it running?"
          }
          onRetry={() => {
            candlesQuery.refetch();
            indicatorsQuery.refetch();
          }}
        />
      ) : (
        <>
          <CandlestickChart
            candles={candlesQuery.data?.candles}
            isLoading={candlesQuery.isLoading}
            symbol={symbol}
          />

          <IndicatorPanel
            indicator={latestIndicator}
            isLoading={indicatorsQuery.isLoading}
            symbol={symbol}
          />
        </>
      )}
    </div>
  );
}
