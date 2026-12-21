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
        ? "rgba(53, 212, 154, 0.3)"
        : "rgba(255, 100, 124, 0.3)",
  }));
}

// ---------------------------------------------------------------------------
// Chart configuration shared between both charts
// ---------------------------------------------------------------------------

const CHART_BG = "#080B18";
const CHART_BG_HINDSIGHT = "#0D0820";

function createBaseChartOptions(bg: string) {
  return {
    layout: {
      background: { color: bg },
      textColor: "#747D9A",
      fontSize: 11,
    },
    grid: {
      vertLines: { color: "rgba(163, 169, 194, 0.06)" },
      horzLines: { color: "rgba(163, 169, 194, 0.06)" },
    },
    crosshair: {
      vertLine: { color: "rgba(128, 87, 245, 0.2)" },
      horzLine: { color: "rgba(128, 87, 245, 0.2)" },
    },
    rightPriceScale: {
      borderColor: "rgba(163, 169, 194, 0.08)",
    },
    timeScale: {
      borderColor: "rgba(163, 169, 194, 0.08)",
      timeVisible: true,
      secondsVisible: false,
    },
  };
}

const CANDLE_COLORS = {
  upColor: "#35D49A",
  downColor: "#FF647C",
  borderUpColor: "#35D49A",
  borderDownColor: "#FF647C",
  wickUpColor: "#35D49A",
  wickDownColor: "#FF647C",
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
        color: "#4C8DFF",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: actualEntry ? "Entry (actual)" : "Entry (planned)",
      });
      // SMA_TREND plans have no stop/target levels
      if (tradePlan.stop_loss != null) {
        candleSeries.createPriceLine({
          price: tradePlan.stop_loss,
          color: "#FF647C",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: "Stop Loss",
        });
      }
      if (tradePlan.take_profit != null) {
        candleSeries.createPriceLine({
          price: tradePlan.take_profit,
          color: "#35D49A",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: "Take Profit",
        });
      }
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
        <div className="glass-panel p-5">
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
        <div className="glass-panel overflow-hidden">
          <div className="px-5 pt-5 pb-2">
            <h3 className="text-[14px] font-medium text-[var(--text-primary)]">
              At Signal Time
              <span className="ml-2 text-[12px] font-normal text-[var(--text-secondary)]">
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
        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-[var(--caution)]/30" />
          <span className="shrink-0 rounded-lg bg-[var(--caution-muted)] px-3 py-1 text-[11px] font-medium text-[var(--caution)]">
            HINDSIGHT BOUNDARY
          </span>
          <div className="h-px flex-1 bg-[var(--caution)]/30" />
        </div>
      )}

      {/* Part 2: Subsequent Price */}
      {hasSubsequent && (
        <div className="glass-panel overflow-hidden border-[var(--caution)]/20">
          <div className="px-5 pt-5 pb-2">
            <div className="flex items-center gap-2">
              <h3 className="text-[14px] font-medium text-[var(--text-primary)]">
                Subsequent Price Evolution
              </h3>
              <span className="rounded-md bg-[var(--caution-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--caution)]">
                HINDSIGHT ONLY
              </span>
            </div>
            <p className="text-[11px] text-[var(--caution)] mt-0.5">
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
