"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type HistogramData,
  type Time,
} from "lightweight-charts";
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

function toUTCTimestamp(isoString: string): Time {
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
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);

  // Create chart once
  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { color: "#060910" },
        textColor: "rgba(148,163,184,0.5)",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(148,163,184,0.06)" },
        horzLines: { color: "rgba(148,163,184,0.06)" },
      },
      crosshair: {
        vertLine: { color: "rgba(148,163,184,0.3)", width: 1, style: 2 },
        horzLine: { color: "rgba(148,163,184,0.3)", width: 1, style: 2 },
      },
      rightPriceScale: {
        borderColor: "rgba(148,163,184,0.06)",
      },
      timeScale: {
        borderColor: "rgba(148,163,184,0.06)",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10B981",
      downColor: "#EF4444",
      borderUpColor: "#10B981",
      borderDownColor: "#EF4444",
      wickUpColor: "#10B981",
      wickDownColor: "#EF4444",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({
          width: containerRef.current.clientWidth,
        });
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, []);

  // Update data
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || !candles)
      return;

    const candleData: CandlestickData[] = candles.map((c) => ({
      time: toUTCTimestamp(c.open_time),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    const volumeData: HistogramData[] = candles.map((c) => ({
      time: toUTCTimestamp(c.open_time),
      value: c.volume,
      color:
        c.close >= c.open
          ? "rgba(16, 185, 129, 0.15)"
          : "rgba(239, 68, 68, 0.15)",
    }));

    candleSeriesRef.current.setData(candleData);
    volumeSeriesRef.current.setData(volumeData);
    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  if (isLoading) {
    return <SkeletonChart className={className} />;
  }

  if (!candles || candles.length === 0) {
    return (
      <div
        className={cn(
          "bg-surface-1 border border-subtle rounded-lg p-4",
          className
        )}
      >
        <EmptyState
          icon={BarChart3}
          title="No candle data"
          description={`No price data available for ${symbol}. The data pipeline may still be collecting.`}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "bg-surface-1 border border-subtle rounded-lg overflow-hidden",
        className
      )}
    >
      <div className="px-4 pt-3 pb-2">
        <span className="text-[11px] font-mono text-tt">
          {symbol} &middot; {candles.length} candles
        </span>
      </div>
      <div ref={containerRef} style={{ width: "100%", height: 420 }} />
    </div>
  );
}
