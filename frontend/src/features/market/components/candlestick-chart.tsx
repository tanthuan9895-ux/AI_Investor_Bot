"use client";

import { CANDLE, CHART } from "@/lib/chart-theme";
import { price } from "@/lib/num";
import { useEffect, useRef } from "react";
import { createChart, CandlestickSeries, HistogramSeries, LineSeries } from "lightweight-charts";
import type { CandlestickData, HistogramData, LineData, Time } from "lightweight-charts";
import type { Candle } from "@/types";

interface CandlestickChartProps {
  /** candles in any order; the chart sorts them by time */
  candles: Candle[];
  height?: number;
  /** optional moving-average overlay (from the backend, any order) */
  sma?: { open_time: string; sma: number }[];
  smaLabel?: string;
}

function toChartTime(isoString: string): Time {
  return Math.floor(new Date(isoString).getTime() / 1000) as Time;
}

/** Candles + volume, drawn on the card surface (transparent background). Times are UTC. */
export function CandlestickChart({ candles, height = 420, sma, smaLabel = "SMA" }: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || candles.length === 0) return;

    const chart = createChart(container, {
      height,
      autoSize: true,
      layout: {
        background: { color: "transparent" },
        textColor: CHART.text,
        fontSize: 11,
      },
      localization: { locale: "vi-VN", dateFormat: "dd/MM/yy", priceFormatter: (p: number) => price(p) },
      grid: {
        vertLines: { color: CHART.grid },
        horzLines: { color: CHART.grid },
      },
      crosshair: {
        vertLine: { color: CHART.crosshair, width: 1, style: 2, labelBackgroundColor: CHART.crosshairLabel },
        horzLine: { color: CHART.crosshair, width: 1, style: 2, labelBackgroundColor: CHART.crosshairLabel },
      },
      rightPriceScale: { borderColor: CHART.border },
      timeScale: { borderColor: CHART.border, timeVisible: true, secondsVisible: false },
    });

    // lightweight-charts needs ascending time
    const sorted = [...candles].sort(
      (a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime(),
    );

    const candleSeries = chart.addSeries(CandlestickSeries, { ...CANDLE });
    const candleData: CandlestickData[] = sorted.map((c) => ({
      time: toChartTime(c.open_time),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeries.setData(candleData);

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    const volumeData: HistogramData[] = sorted.map((c) => ({
      time: toChartTime(c.open_time),
      value: c.volume,
      color: c.close >= c.open ? CHART.gainVolume : CHART.lossVolume,
    }));
    volumeSeries.setData(volumeData);

    if (sma && sma.length > 0) {
      // only over the candles shown, so the overlay never stretches the time axis
      const first = candleData[0]?.time as number | undefined;
      const smaData: LineData[] = [...sma]
        .sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
        .map((p) => ({ time: toChartTime(p.open_time), value: p.sma }))
        .filter((p) => first == null || (p.time as number) >= first);
      const smaSeries = chart.addSeries(LineSeries, {
        color: CHART.sma, lineWidth: 2, title: smaLabel,
        priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false,
      });
      smaSeries.setData(smaData);
    }

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles, height, sma, smaLabel]);

  return <div ref={containerRef} className="w-full" style={{ height }} role="figure" aria-label={sma?.length ? `Biểu đồ nến giá, khối lượng và đường ${smaLabel}` : "Biểu đồ nến giá và khối lượng"} />;
}
