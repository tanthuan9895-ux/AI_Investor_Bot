"use client";

import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, pct, price } from "@/lib/num";
import { Skeleton } from "@/components/ui/skeleton";
import type { IndicatorData } from "@/types";
import { num, readIndicators, signedNum, type Reading } from "../lib/explain";
import { Card, Empty, Failed, TONE_CLS, ToneIcon } from "./parts";

const S = ICON_STROKE;

interface IndicatorPanelProps {
  indicator: IndicatorData | undefined;
  /** close of the candle the indicators belong to (or the newest close) */
  close: number | null;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  pair: string;
  candle: string;
}

function Metric({ label, hint, value, reading, loading }: {
  label: string; hint: string; value: string; reading?: Reading; loading: boolean;
}) {
  return (
    <div>
      <div className="fx-metric-label">{label}<span title={hint} className="fx-muted inline-flex"><Info size={13} strokeWidth={S} /></span></div>
      {loading ? <Skeleton className="mt-3 h-[30px] w-[90px]" /> : (
        <div className={`fx-metric-value num ${reading ? TONE_CLS[reading.tone] : ""}`}>{value}</div>
      )}
      <div className="fx-metric-sub">{loading ? "" : reading?.title ?? ""}</div>
    </div>
  );
}

/** Headline strip + plain-language reading + detailed values of the newest indicators. */
export function IndicatorPanel({ indicator: ind, close, isLoading, isError, retry, pair, candle }: IndicatorPanelProps) {
  if (isError) {
    return <Card label="Chỉ báo kỹ thuật"><h2 className="fx-card-title">Chỉ báo kỹ thuật</h2><Failed what="chỉ báo kỹ thuật" retry={retry} /></Card>;
  }
  if (!isLoading && !ind) {
    return (
      <Card label="Chỉ báo kỹ thuật">
        <h2 className="fx-card-title">Chỉ báo kỹ thuật</h2>
        <div className="mt-4"><Empty title={`Chưa có chỉ báo cho ${pair}`} text="Hệ thống tính chỉ báo sau khi thu đủ nến. Hãy quay lại sau ít phút." /></div>
      </Card>
    );
  }

  const readings = ind ? readIndicators(ind, close, candle) : [];
  const r = (key: string) => readings.find((x) => x.key === key);
  const trend = r("trend");

  return (
    <>
      <Card label="Chỉ báo kỹ thuật">
        <div className="fx-card-head flex-wrap" style={{ minHeight: 0, marginBottom: 18 }}>
          <h2 className="fx-card-title">Chỉ báo kỹ thuật</h2>
          <span className="fx-caption">{pair} · {candle} · {ind ? `nến mở lúc ${dayTime(ind.open_time)} UTC` : "đang tải…"}</span>
        </div>
        <div className="fx-strip">
          <Metric label="Xu hướng" hint="So giá đóng cửa với đường EMA50 (trung bình 50 nến)" loading={isLoading}
            value={trend?.tone === "gain" ? "Tăng" : trend?.tone === "loss" ? "Giảm" : "—"} reading={trend} />
          <Metric label="RSI 14" hint="Chỉ số sức mạnh tương đối: trên 70 là quá mua, dưới 30 là quá bán" loading={isLoading}
            value={num(ind?.rsi_14, 1)} reading={r("rsi")} />
          <Metric label="MACD" hint="Histogram MACD: dương là động lượng tăng, âm là động lượng giảm" loading={isLoading}
            value={signedNum(ind?.macd_histogram)} reading={r("macd")} />
          <Metric label="Biến động (ATR 14)" hint="Biên độ dao động trung bình của một nến, tính theo % giá" loading={isLoading}
            value={pct(ind?.atr_percent, { d: 2 })} reading={r("atr")} />
          <Metric label="Khối lượng" hint="Khối lượng nến gần nhất so với trung bình 20 nến" loading={isLoading}
            value={ind?.volume_ratio == null ? "—" : `${num(ind.volume_ratio, 2)}×`} reading={r("vol")} />
        </div>
      </Card>

      <div className="fx-grid-bottom">
        <Card label="Đọc chỉ báo">
          <div className="fx-card-head" style={{ minHeight: 0 }}>
            <h2 className="fx-card-title">Đọc chỉ báo thế nào</h2>
          </div>
          {isLoading ? (
            <div className="mt-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[40px] w-full rounded-[12px]" />)}</div>
          ) : (
            <div className="fx-criteria">
              {readings.map((x) => (
                <div key={x.key} className="fx-criterion">
                  <span className="fx-check" style={{ background: "rgba(255,255,255,0.04)" }}><ToneIcon tone={x.tone} size={13} /></span>
                  <div>
                    <div className={TONE_CLS[x.tone]}>{x.title}</div>
                    <div className="fx-caption mt-0.5 leading-relaxed">{x.text}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="fx-caption mt-3 leading-relaxed">
            Chỉ để tham khảo. Chiến lược đang chạy có quy tắc riêng, không quyết định theo từng chỉ báo ở đây.{" "}
            <Link href="/replay" className="fx-link fx-caption">Xem vì sao bot vào hoặc không vào lệnh <ArrowRight size={12} strokeWidth={S} /></Link>
          </p>
        </Card>

        <Card label="Số liệu chi tiết">
          <div className="fx-card-head" style={{ minHeight: 0 }}>
            <h2 className="fx-card-title">Số liệu chi tiết</h2>
            <span className="fx-caption">USDT</span>
          </div>
          {isLoading ? (
            <div className="mt-4 space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[22px] w-full" />)}</div>
          ) : ind && (
            <div className="mt-2">
              <div className="fx-kv"><span>Giá đóng cửa</span><span className="num">{price(close)}</span></div>
              <div className="fx-kv"><span>EMA20 (ngắn hạn)</span><span className="num">{price(ind.ema_20)}</span></div>
              <div className="fx-kv"><span>EMA50 (trung hạn)</span><span className="num">{price(ind.ema_50)}</span></div>
              <div className="fx-kv"><span>EMA200 (dài hạn)</span><span className="num">{price(ind.ema_200)}</span></div>
              <div className="fx-kv"><span>RSI 14</span><span className="num">{num(ind.rsi_14, 1)}</span></div>
              <div className="fx-kv"><span>Đường MACD</span><span className="num">{signedNum(ind.macd_line)}</span></div>
              <div className="fx-kv"><span>Đường tín hiệu MACD</span><span className="num">{signedNum(ind.macd_signal)}</span></div>
              <div className="fx-kv"><span>Histogram MACD</span><span className={`num ${TONE_CLS[r("macd")?.tone ?? "neutral"]}`}>{signedNum(ind.macd_histogram)}</span></div>
              <div className="fx-kv"><span>ATR 14</span><span className="num">{price(ind.atr_14)}</span></div>
              <div className="fx-kv"><span>ATR theo % giá</span><span className="num">{pct(ind.atr_percent, { d: 2 })}</span></div>
              <div className="fx-kv"><span>Khối lượng / trung bình 20 nến</span><span className="num">{ind.volume_ratio == null ? "—" : `${num(ind.volume_ratio, 2)}×`}</span></div>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
