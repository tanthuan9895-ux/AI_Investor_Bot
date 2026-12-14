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
import { Card, CardContent } from "@/components/ui/card";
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
        background: { color: "#070B14" },
        textColor: "#475569",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(30, 41, 59, 0.2)" },
        horzLines: { color: "rgba(30, 41, 59, 0.2)" },
      },
      crosshair: {
        vertLine: { color: "#475569", width: 1, style: 2 },
        horzLine: { color: "#475569", width: 1, style: 2 },
      },
      rightPriceScale: {
        borderColor: "rgba(30, 41, 59, 0.3)",
      },
      timeScale: {
        borderColor: "rgba(30, 41, 59, 0.3)",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#059669",
      downColor: "#DC2626",
      borderUpColor: "#059669",
      borderDownColor: "#DC2626",
      wickUpColor: "#059669",
      wickDownColor: "#DC2626",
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
    if (!candleSeriesRef.current || !volumeSeriesRef.current || !candles) return;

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
      color: c.close >= c.open ? "rgba(5, 150, 105, 0.2)" : "rgba(220, 38, 38, 0.2)",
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
      <Card className={className} size="sm">
        <CardContent className="py-4">
          <EmptyState
            icon={BarChart3}
            title="No candle data"
            description={`No price data available for ${symbol}. The data pipeline may still be collecting.`}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className} size="sm">
      <CardContent className="p-0">
        <div className="px-3 pt-2 pb-1">
          <span className="text-metadata text-muted-foreground font-mono">
            {symbol} &middot; {candles.length} candles
          </span>
        </div>
        <div ref={containerRef} style={{ width: "100%", height: 400 }} />
      </CardContent>
    </Card>
  );
}
