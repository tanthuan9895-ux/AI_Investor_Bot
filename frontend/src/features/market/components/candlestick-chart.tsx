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
        background: { color: "#080B18" },
        textColor: "rgba(116, 125, 154, 0.7)",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(163, 169, 194, 0.06)" },
        horzLines: { color: "rgba(163, 169, 194, 0.06)" },
      },
      crosshair: {
        vertLine: {
          color: "rgba(128, 87, 245, 0.4)",
          width: 1,
          style: 2,
          labelBackgroundColor: "#8057F5",
        },
        horzLine: {
          color: "rgba(128, 87, 245, 0.4)",
          width: 1,
          style: 2,
          labelBackgroundColor: "#8057F5",
        },
      },
      rightPriceScale: {
        borderColor: "rgba(163, 169, 194, 0.06)",
      },
      timeScale: {
        borderColor: "rgba(163, 169, 194, 0.06)",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#35D49A",
      downColor: "#FF647C",
      borderUpColor: "#35D49A",
      borderDownColor: "#FF647C",
      wickUpColor: "#35D49A",
      wickDownColor: "#FF647C",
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
          ? "rgba(53, 212, 154, 0.18)"
          : "rgba(255, 100, 124, 0.18)",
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
        className={cn("glass-panel p-5", className)}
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
        "glass-panel overflow-hidden",
        className
      )}
    >
      {/* Header bar */}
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

      {/* Chart container */}
      <div
        ref={containerRef}
        style={{ width: "100%", height: 450 }}
      />
    </div>
  );
}
