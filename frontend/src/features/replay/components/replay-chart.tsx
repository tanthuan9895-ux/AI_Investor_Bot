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
        lineStyle: 2,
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
      <div className={className}>
        <div className="rounded-lg bg-surface-1 p-4">
          <EmptyState
            icon={BarChart3}
            title="No candle data"
            description="No price data is available for this signal replay."
          />
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      {/* Part 1: At Signal Time */}
      {hasSignalCandles && (
        <div className="rounded-lg bg-surface-1 overflow-hidden">
          <div className="px-4 pt-4 pb-2">
            <h3 className="text-[14px] font-medium text-tp">
              At Signal Time
              <span className="ml-2 text-[12px] font-normal text-ts">
                Point-in-time candles &middot; {candlesAtSignal.length} bars
              </span>
            </h3>
          </div>
          <div className="px-2 pb-2">
            <ChartSection
              candles={candlesAtSignal}
              tradePlan={tradePlan}
              actualEntry={actualEntry}
              height={320}
              background={CHART_BG}
            />
          </div>
        </div>
      )}

      {/* Visual divider -- HINDSIGHT BOUNDARY */}
      {hasSignalCandles && hasSubsequent && (
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-caution/30" />
          <span className="shrink-0 rounded-md bg-caution-muted px-3 py-1 text-[11px] font-medium text-caution">
            HINDSIGHT BOUNDARY
          </span>
          <div className="h-px flex-1 bg-caution/30" />
        </div>
      )}

      {/* Part 2: Subsequent Price */}
      {hasSubsequent && (
        <div className="rounded-lg bg-surface-1 overflow-hidden border border-caution/20">
          <div className="px-4 pt-4 pb-2">
            <div className="flex items-center gap-2">
              <h3 className="text-[14px] font-medium text-tp">
                Subsequent Price Evolution
              </h3>
              <span className="rounded-md bg-caution-muted px-2 py-0.5 text-[10px] font-medium text-caution">
                HINDSIGHT ONLY
              </span>
            </div>
            <p className="text-[11px] text-caution mt-0.5">
              This data was NOT available at decision time
            </p>
          </div>
          <div className="px-2 pb-2">
            <ChartSection
              candles={subsequentCandles}
              tradePlan={tradePlan}
              actualEntry={actualEntry}
              height={280}
              background={CHART_BG_HINDSIGHT}
            />
          </div>
        </div>
      )}
    </div>
  );
}
