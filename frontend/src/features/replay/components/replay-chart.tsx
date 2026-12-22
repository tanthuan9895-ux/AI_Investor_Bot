"use client";

import { CANDLE, CHART } from "@/lib/chart-theme";
import { price } from "@/lib/num";
import { useEffect, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  type CandlestickData,
  type HistogramData,
  type Time,
} from "lightweight-charts";
import { Eye } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import type { ReplayCandle, ReplayTradePlan } from "@/types/replay";
import { Card, Empty, HindsightBox } from "./parts";

const toTime = (iso: string) => Math.floor(new Date(iso).getTime() / 1000) as Time;

function toCandles(candles: ReplayCandle[]): CandlestickData[] {
  return candles.map((c) => ({ time: toTime(c.open_time), open: c.open, high: c.high, low: c.low, close: c.close }));
}

function toVolume(candles: ReplayCandle[]): HistogramData[] {
  return candles.map((c) => ({
    time: toTime(c.open_time),
    value: c.volume,
    color: c.close >= c.open ? CHART.gainVolume : CHART.lossVolume,
  }));
}

interface ChartSectionProps {
  candles: ReplayCandle[];
  tradePlan?: ReplayTradePlan;
  actualEntry?: number | null;
  height: number;
  /** "transparent" draws on the card; the hindsight panel uses the darker page tone */
  background: string;
  label: string;
}

function ChartSection({ candles, tradePlan, actualEntry, height, background, label }: ChartSectionProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      height,
      autoSize: true,
      layout: { background: { color: background }, textColor: CHART.text, fontSize: 11 },
      localization: { locale: "vi-VN", dateFormat: "dd/MM/yy", priceFormatter: (p: number) => price(p) },
      grid: { vertLines: { color: CHART.grid }, horzLines: { color: CHART.grid } },
      crosshair: {
        vertLine: { color: CHART.crosshair, labelBackgroundColor: CHART.crosshairLabel },
        horzLine: { color: CHART.crosshair, labelBackgroundColor: CHART.crosshairLabel },
      },
      rightPriceScale: { borderColor: CHART.border },
      timeScale: { borderColor: CHART.border, timeVisible: true, secondsVisible: false },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, { ...CANDLE });
    const volumeSeries = chart.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceScaleId: "volume" });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    candleSeries.setData(toCandles(candles));
    volumeSeries.setData(toVolume(candles));

    // entry / stop / target levels (SMA trend plans have no stop or target)
    if (tradePlan) {
      const line = (p: number, color: string, title: string) =>
        candleSeries.createPriceLine({ price: p, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title });
      line(actualEntry ?? tradePlan.entry_price, CHART.line, actualEntry != null ? "Vào (thực tế)" : "Vào (dự kiến)");
      if (tradePlan.stop_loss != null) line(tradePlan.stop_loss, CHART.loss, "Cắt lỗ");
      if (tradePlan.take_profit != null) line(tradePlan.take_profit, CHART.gain, "Chốt lời");
    }

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles, tradePlan, actualEntry, height, background]);

  return <div ref={ref} style={{ width: "100%", height }} role="figure" aria-label={label} />;
}

interface ReplayChartProps {
  candlesAtSignal: ReplayCandle[];
  subsequentCandles: ReplayCandle[];
  tradePlan: ReplayTradePlan;
  actualEntry?: number | null;
}

/** Price before the signal (what the bot saw) and, set apart, what happened afterwards. */
export function ReplayChart({ candlesAtSignal, subsequentCandles, tradePlan, actualEntry }: ReplayChartProps) {
  const before = candlesAtSignal.length > 0;
  const after = subsequentCandles.length > 0;

  return (
    <Card label="Biểu đồ giá quanh tín hiệu">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title">Biểu đồ giá</h2>
        <div className="fx-legend">
          <span><i style={{ background: CHART.line }} />Giá vào</span>
          <span><i style={{ background: CHART.loss }} />Cắt lỗ</span>
          <span><i style={{ background: CHART.gain }} />Chốt lời</span>
        </div>
      </div>

      {!before && !after ? (
        <div className="mt-4"><Empty title="Không có dữ liệu giá cho tín hiệu này" text="Nến 1 giờ quanh thời điểm ra tín hiệu chưa được lưu." /></div>
      ) : (
        <>
          <div className="mt-3">
            <div className="text-[14px]">Lúc ra tín hiệu</div>
            <div className="fx-caption">Nến 1 giờ trong 48 giờ trước tín hiệu · đúng những gì bot thấy · giờ UTC</div>
            <div className="mt-3">
              {before ? (
                <ChartSection candles={candlesAtSignal} tradePlan={tradePlan} actualEntry={actualEntry} height={300}
                  background="transparent" label="Biểu đồ giá trước tín hiệu" />
              ) : <Empty title="Không có nến trước tín hiệu" />}
            </div>
          </div>

          {after && (
            <HindsightBox className="mt-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="fx-chip warn"><Eye size={12} strokeWidth={ICON_STROKE} />Chỉ để nhìn lại</span>
                <span className="text-[14px]">Diễn biến giá sau đó</span>
              </div>
              <div className="fx-caption mt-1">
                Nến 1 giờ trong 96 giờ sau tín hiệu. Bot KHÔNG biết những dữ liệu này khi ra quyết định.
              </div>
              <div className="mt-3">
                <ChartSection candles={subsequentCandles} tradePlan={tradePlan} actualEntry={actualEntry} height={260}
                  background={CHART.bg} label="Biểu đồ giá sau tín hiệu (chỉ để nhìn lại)" />
              </div>
            </HindsightBox>
          )}
        </>
      )}
    </Card>
  );
}
