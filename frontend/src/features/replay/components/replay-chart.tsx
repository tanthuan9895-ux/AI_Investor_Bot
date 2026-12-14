"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  type IChartApi,
  type CandlestickData,
  type HistogramData,
  type Time,
} from "lightweight-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/common/empty-state";
import { BarChart3 } from "lucide-react";
import type { ReplayCandle, ReplayTradePlan } from "@/types/replay";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toUTCTimestamp(isoString: string): Time {
  return Math.floor(new Date(isoString).getTime() / 1000) as Time;
}

function toCandlestickData(candles: ReplayCandle[]): CandlestickData[] {
  return candles.map((c) => ({
    time: toUTCTimestamp(c.open_time),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));
}

function toVolumeData(candles: ReplayCandle[]): HistogramData[] {
  return candles.map((c) => ({
    time: toUTCTimestamp(c.open_time),
    value: c.volume,
    color:
      c.close >= c.open
        ? "rgba(16, 185, 129, 0.3)"
        : "rgba(239, 68, 68, 0.3)",
  }));
}

// ---------------------------------------------------------------------------
// Chart configuration shared between both charts
// ---------------------------------------------------------------------------

const CHART_BG = "#0B1020";
const CHART_BG_HINDSIGHT = "#0D0820";

function createBaseChartOptions(bg: string) {
  return {
    layout: {
      background: { color: bg },
      textColor: "#9CA3AF",
      fontSize: 11,
    },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.04)" },
      horzLines: { color: "rgba(255, 255, 255, 0.04)" },
    },
    crosshair: {
      vertLine: { color: "rgba(255, 255, 255, 0.1)" },
      horzLine: { color: "rgba(255, 255, 255, 0.1)" },
    },
    rightPriceScale: {
      borderColor: "rgba(255, 255, 255, 0.1)",
    },
    timeScale: {
      borderColor: "rgba(255, 255, 255, 0.1)",
      timeVisible: true,
      secondsVisible: false,
    },
  };
}

const CANDLE_COLORS = {
  upColor: "#10B981",
  downColor: "#EF4444",
  borderUpColor: "#10B981",
  borderDownColor: "#EF4444",
  wickUpColor: "#10B981",
  wickDownColor: "#EF4444",
};

// ---------------------------------------------------------------------------
// Single chart section
// ---------------------------------------------------------------------------

interface ChartSectionProps {
  candles: ReplayCandle[];
  tradePlan?: ReplayTradePlan;
  actualEntry?: number | null;
  height?: number;
  background: string;
}

function ChartSection({
  candles,
  tradePlan,
  actualEntry,
  height = 300,
  background,
}: ChartSectionProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!containerRef.current || candles.length === 0) return;

    const chart = createChart(containerRef.current, {
      ...createBaseChartOptions(background),
      height,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, CANDLE_COLORS);
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });

    candleSeries.setData(toCandlestickData(candles));
    volumeSeries.setData(toVolumeData(candles));

    // Draw horizontal price lines for entry / SL / TP
    if (tradePlan) {
      const entryPrice = actualEntry ?? tradePlan.entry_price;
      candleSeries.createPriceLine({
        price: entryPrice,
        color: "#3B82F6",
        lineWidth: 1,
        lineStyle: 2, // dashed
        axisLabelVisible: true,
        title: actualEntry ? "Entry (actual)" : "Entry (planned)",
      });
      candleSeries.createPriceLine({
        price: tradePlan.stop_loss,
        color: "#EF4444",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "Stop Loss",
      });
      candleSeries.createPriceLine({
        price: tradePlan.take_profit,
        color: "#10B981",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "Take Profit",
      });
    }

    chart.timeScale().fitContent();
    chartRef.current = chart;

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, tradePlan, actualEntry, height, background]);

  return <div ref={containerRef} style={{ width: "100%", height }} />;
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface ReplayChartProps {
  candlesAtSignal: ReplayCandle[];
  subsequentCandles: ReplayCandle[];
  tradePlan: ReplayTradePlan;
  actualEntry?: number | null;
  className?: string;
}

export function ReplayChart({
  candlesAtSignal,
  subsequentCandles,
  tradePlan,
  actualEntry,
  className,
}: ReplayChartProps) {
  const hasSignalCandles = candlesAtSignal.length > 0;
  const hasSubsequent = subsequentCandles.length > 0;

  if (!hasSignalCandles && !hasSubsequent) {
    return (
      <Card className={className}>
        <CardContent>
          <EmptyState
            icon={BarChart3}
            title="No candle data"
            description="No price data is available for this signal replay."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={className}>
      {/* Part 1: At Signal Time */}
      {hasSignalCandles && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              At Signal Time
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                Point-in-time candles &middot; {candlesAtSignal.length} bars
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 px-2 pb-2">
            <ChartSection
              candles={candlesAtSignal}
              tradePlan={tradePlan}
              actualEntry={actualEntry}
              height={320}
              background={CHART_BG}
            />
          </CardContent>
        </Card>
      )}

      {/* Visual divider */}
      {hasSignalCandles && hasSubsequent && (
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-warning/30" />
          <span className="shrink-0 rounded-full bg-warning/10 px-3 py-1 text-[0.6875rem] font-medium text-warning">
            HINDSIGHT BOUNDARY
          </span>
          <div className="h-px flex-1 bg-warning/30" />
        </div>
      )}

      {/* Part 2: Subsequent Price */}
      {hasSubsequent && (
        <Card className="ring-warning/20">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">
                Subsequent Price Evolution
              </CardTitle>
              <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[0.625rem] font-medium text-warning">
                HINDSIGHT ONLY
              </span>
            </div>
            <p className="text-[0.6875rem] text-warning">
              This data was NOT available at decision time
            </p>
          </CardHeader>
          <CardContent className="p-0 px-2 pb-2">
            <ChartSection
              candles={subsequentCandles}
              tradePlan={tradePlan}
              actualEntry={actualEntry}
              height={280}
              background={CHART_BG_HINDSIGHT}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
