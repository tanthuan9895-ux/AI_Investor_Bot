"use client";

import { CANDLE, CHART } from "@/lib/chart-theme";
import { useEffect, useRef } from "react";
import { createChart, CandlestickSeries, HistogramSeries } from "lightweight-charts";
import type { IChartApi, CandlestickData, HistogramData, Time } from "lightweight-charts";
import { cn } from "@/lib/utils";
import { SkeletonChart } from "@/components/common/loading-skeleton";
import { EmptyState } from "@/components/common/empty-state";
import { BarChart3 } from "lucide-react";
import type { Candle } from "@/types";

interface CandlestickChartProps {
  candles: Candle[] | undefined;
  isLoading: boolean;
  symbol: string;
  className?: string;
}

function toChartTime(isoString: string): Time {
  return Math.floor(new Date(isoString).getTime() / 1000) as Time;
}

export function CandlestickChart({
  candles,
  isLoading,
  symbol,
  className,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  // Single effect: create chart + set data whenever candles change
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !candles || candles.length === 0) return;

    // Remove previous chart if it exists
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(container, {
      width: container.clientWidth,
      height: 420,
      autoSize: true,
      layout: {
        background: { color: CHART.surface },
        textColor: CHART.text,
        fontSize: 11,
      },
      grid: {
        vertLines: { color: CHART.grid },
        horzLines: { color: CHART.grid },
      },
      crosshair: {
        vertLine: {
          color: CHART.crosshair,
          width: 1,
          style: 2,
          labelBackgroundColor: CHART.crosshairLabel,
        },
        horzLine: {
          color: CHART.crosshair,
          width: 1,
          style: 2,
          labelBackgroundColor: CHART.crosshairLabel,
        },
      },
      rightPriceScale: {
        borderColor: CHART.border,
      },
      timeScale: {
        borderColor: CHART.border,
        timeVisible: true,
        secondsVisible: false,
      },
    });

    chartRef.current = chart;

    // Sort candles by time ascending (required by lightweight-charts)
    const sorted = [...candles].sort(
      (a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
    );

    // Add candlestick series with data
    const candleSeries = chart.addSeries(CandlestickSeries, {
      ...CANDLE,
    });

    const candleData: CandlestickData[] = sorted.map((c) => ({
      time: toChartTime(c.open_time),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    candleSeries.setData(candleData);

    // Add volume series with data
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });

    const volumeData: HistogramData[] = sorted.map((c) => ({
      time: toChartTime(c.open_time),
      value: c.volume,
      color:
        c.close >= c.open
          ? CHART.gainVolume
          : CHART.lossVolume,
    }));

    volumeSeries.setData(volumeData);

    // Fit content to show all candles
    chart.timeScale().fitContent();

    // Cleanup
    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [candles]);

  if (isLoading) {
    return <SkeletonChart className={className} />;
  }

  if (!candles || candles.length === 0) {
    return (
      <div className={cn("glass-panel p-5", className)}>
        <EmptyState
          icon={BarChart3}
          title="No candle data"
          description={`No price data available for ${symbol}. The data pipeline may still be collecting.`}
        />
      </div>
    );
  }

  return (
    <div className={cn("glass-panel overflow-hidden", className)}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <div className="flex items-center gap-3">
          <span className="text-body-sm font-semibold text-[var(--text-primary)]">
            {symbol}
          </span>
          <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            {candles.length} candles
          </span>
        </div>
      </div>

      {/* Chart */}
      <div
        ref={containerRef}
        className="w-full"
        style={{ height: 420 }}
      />
    </div>
  );
}
