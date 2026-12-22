"use client";

import { useState } from "react";
import { dayTime, money, price } from "@/lib/num";
import type { ReplayFeatureSnapshot, ReplayTimeframeIndicators } from "@/types/replay";
import { regimeLabel } from "../lib/describe";
import { Card } from "./parts";

const TF = [
  { key: "d1", label: "1 ngày" },
  { key: "h4", label: "4 giờ" },
  { key: "h1", label: "1 giờ" },
] as const;
type TfKey = (typeof TF)[number]["key"];

const plain = (v: number | null | undefined, d: number) => (v == null || !Number.isFinite(v) ? "—" : money(v, { sign: false, d }));
const signed = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : money(v, { d: Math.abs(v) >= 1 ? 2 : 4 }));

/** Close vs EMA in words; null when either side is missing. */
function side(close: number | null | undefined, ema: number | null | undefined, name: string): string | null {
  if (close == null || ema == null) return null;
  return close > ema ? `giá trên ${name}` : close < ema ? `giá dưới ${name}` : `giá bằng ${name}`;
}

function Rows({ ind }: { ind: Partial<ReplayTimeframeIndicators> }) {
  const rows: [string, string, string | null][] = [
    ["Giá đóng cửa", price(ind.close), null],
    ["EMA20", price(ind.ema_20), side(ind.close, ind.ema_20, "EMA20")],
    ["EMA50", price(ind.ema_50), side(ind.close, ind.ema_50, "EMA50")],
    ["EMA200", price(ind.ema_200), side(ind.close, ind.ema_200, "EMA200")],
    ["RSI", plain(ind.rsi, 1), ind.rsi == null ? null : ind.rsi >= 70 ? "quá mua" : ind.rsi <= 30 ? "quá bán" : "trung tính"],
    ["ATR (biên độ trung bình)", price(ind.atr), null],
    ["Histogram MACD", signed(ind.macd_hist), ind.macd_hist == null ? null : ind.macd_hist > 0 ? "động lượng tăng" : ind.macd_hist < 0 ? "động lượng giảm" : null],
    ["Khối lượng / trung bình", ind.volume_ratio == null ? "—" : `${plain(ind.volume_ratio, 2)}×`, null],
  ];
  return (
    <div className="mt-2">
      {rows.map(([k, v, note]) => (
        <div key={k} className="fx-kv">
          <span>{k}</span>
          <span className="text-right">
            <span className="num">{v}</span>
            {note && <span className="fx-caption block">{note}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Indicators exactly as the bot knew them when the signal was made. */
export function ReplayFeaturePanel({ snapshot }: { snapshot: ReplayFeatureSnapshot | null }) {
  const [tf, setTf] = useState<TfKey>("d1");

  return (
    <Card label="Chỉ báo lúc ra tín hiệu">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title">Chỉ báo lúc ra tín hiệu</h2>
        {snapshot && (
          <div className="fx-seg sm" role="tablist" aria-label="Khung thời gian">
            {TF.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tf === t.key} data-active={tf === t.key}
                onClick={() => setTf(t.key)}>{t.label}</button>
            ))}
          </div>
        )}
      </div>
      {snapshot ? (
        <>
          <div className="fx-caption mt-1">
            Ảnh chụp lúc {dayTime(snapshot.snapshot_time)} UTC · chế độ thị trường: {regimeLabel(snapshot.market_regime)} · không chứa dữ liệu tương lai
          </div>
          {/* the backend stores a different set of fields per timeframe: missing ones show "—" */}
          <Rows ind={snapshot[tf] ?? {}} />
        </>
      ) : (
        <p className="mt-3 text-[13px] fx-muted-2">Không có ảnh chụp chỉ báo được lưu cho tín hiệu này.</p>
      )}
    </Card>
  );
}
