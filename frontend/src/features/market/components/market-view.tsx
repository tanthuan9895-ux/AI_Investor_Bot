"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Clock } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { latest } from "@/lib/series";
import { dayTime, pct, price, toneClass } from "@/lib/num";
import { pairLabel } from "@/lib/trading-labels";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { SymbolFreshness, SymbolId, TimeframeId } from "@/types";
import { useCandles, useIndicators, useSma, useSymbolFreshness } from "../hooks/use-market";
import { SYMBOLS, TIMEFRAMES, ageText } from "../lib/explain";
import { CandlestickChart } from "./candlestick-chart";
import { IndicatorPanel } from "./indicator-panel";
import { MarketControls } from "./market-controls";
import { Card, Empty, Failed } from "./parts";

const S = ICON_STROKE;
const CHART_HEIGHT = 420;

function FreshnessChip({ f, loading }: { f: SymbolFreshness | null; loading: boolean }) {
  if (loading) return <Skeleton className="h-[26px] w-[160px] rounded-full" />;
  if (!f) return null;
  if (f.is_fresh) {
    return (
      <span className="fx-chip gain" title="Nến mới nhất đã về đúng hạn">
        <Clock size={12} strokeWidth={S} />Dữ liệu mới · {dayTime(f.latest_open_time)} UTC
      </span>
    );
  }
  return (
    <span className="fx-chip warn" title={f.latest_open_time ? `Nến mới nhất mở lúc ${dayTime(f.latest_open_time)} UTC` : undefined}>
      <Clock size={12} strokeWidth={S} />
      {f.latest_open_time ? `Dữ liệu trễ ${ageText(f.staleness_seconds)}` : "Chưa có dữ liệu"}
    </span>
  );
}

interface MarketViewProps {
  initialSymbol: SymbolId;
  /** called after the coin changes, e.g. to keep the URL in sync */
  onSymbolChange?: (symbol: SymbolId) => void;
}

/** "Thị trường" page body, shared by /market and /market/[symbol]. */
export function MarketView({ initialSymbol, onSymbolChange }: MarketViewProps) {
  const [symbol, setSymbol] = useState<SymbolId>(initialSymbol);
  const [timeframe, setTimeframe] = useState<TimeframeId>("1h");
  // follow the URL when another link opens a different coin on the same page
  useEffect(() => setSymbol(initialSymbol), [initialSymbol]);

  const candlesQ = useCandles(symbol, timeframe);
  const indicatorsQ = useIndicators(symbol, timeframe);
  const freshQ = useSymbolFreshness(symbol, timeframe);
  const smaQ = useSma(symbol, timeframe, 50);
  const smaPoints = smaQ.data?.points;

  const coin = SYMBOLS.find((s) => s.id === symbol);
  const tf = TIMEFRAMES.find((t) => t.id === timeframe);
  const pair = pairLabel(symbol);
  const candles = candlesQ.data?.candles ?? [];

  // APIs return newest first: pick by time, not by position
  const last = latest(candles, (c) => c.open_time);
  const prev = last ? latest(candles.filter((c) => c.open_time < last.open_time), (c) => c.open_time) : undefined;
  const chg = last && prev && prev.close ? ((last.close - prev.close) / prev.close) * 100 : null;
  const ind = latest(indicatorsQ.data?.indicators, (i) => i.open_time);
  // compare indicators with the close of their own candle when it is loaded
  const indClose = ind ? candles.find((c) => c.open_time === ind.open_time)?.close ?? last?.close ?? null : null;

  const changeSymbol = (s: SymbolId) => {
    setSymbol(s);
    onSymbolChange?.(s);
  };
  const Arrow = (chg ?? 0) >= 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <>
      <PageHeader
        title="Thị trường"
        subtitle={`${coin?.name ?? pair} (${pair}) · giá từ Binance · giờ UTC`}
        actions={<FreshnessChip f={freshQ.data ?? null} loading={freshQ.isLoading} />}
      />

      <Card label={`Biểu đồ giá ${pair}`}>
        <div className="fx-card-head flex-wrap items-start">
          <div>
            <h2 className="fx-card-title lg">{pair}</h2>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              {candlesQ.isLoading ? <Skeleton className="h-[22px] w-[140px]" /> : (
                <>
                  <span className="text-[20px] num">{price(last?.close)}<span className="fx-caption"> USDT</span></span>
                  <span className={`inline-flex items-center gap-0.5 text-[13px] num ${toneClass(chg)}`}>
                    {chg != null && <Arrow size={13} strokeWidth={S} />}{pct(chg, { sign: true, d: 2 })}
                    <span className="fx-caption ml-1">so với {tf?.candle ?? "nến"} trước</span>
                  </span>
                </>
              )}
            </div>
          </div>
          <MarketControls symbol={symbol} timeframe={timeframe} onSymbolChange={changeSymbol} onTimeframeChange={setTimeframe} />
        </div>

        <div className="mt-4" style={{ height: CHART_HEIGHT }}>
          {candlesQ.isLoading ? <Skeleton className="h-full w-full rounded-[18px]" /> :
            candlesQ.isError ? <Failed what="dữ liệu nến" retry={() => candlesQ.refetch()} /> :
            candles.length === 0 ? (
              <Empty title={`Chưa có dữ liệu giá cho ${pair}`}
                text="Hệ thống đang thu thập nến từ Binance. Biểu đồ sẽ hiện khi có dữ liệu." />
            ) : <CandlestickChart candles={candles} height={CHART_HEIGHT} sma={smaPoints} smaLabel="SMA50" />}
        </div>
        <div className="fx-caption mt-3">
          {candles.length > 0 ? `${candles.length} ${tf?.candle ?? "nến"} gần nhất` : tf?.candle ?? ""} · cột dưới là khối lượng
          {smaPoints?.length ? <> · <span aria-hidden="true" style={{ color: "#e8b04a" }}>━</span> SMA50 (trung bình 50 {tf?.candle ?? "nến"} đã đóng)</> : smaQ.isError ? " · không tải được SMA50" : ""} · giờ UTC
        </div>
      </Card>

      <IndicatorPanel
        indicator={ind}
        close={indClose}
        isLoading={indicatorsQ.isLoading}
        isError={indicatorsQ.isError}
        retry={() => indicatorsQ.refetch()}
        pair={pair}
        candle={tf?.candle ?? "nến"}
      />
    </>
  );
}
