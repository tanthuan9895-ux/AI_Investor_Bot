"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, CircleCheck, CircleDashed, CircleMinus, CircleX, Clock,
  Eye, EyeOff, FlaskConical, Info, Sparkles, TrendingUp,
} from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { money, pct } from "@/features/design-system/primitives";
import { FxFrame } from "./frame";
import { OrbitArt } from "./orbit-art";
import {
  SAMPLE_ACTIVITY, SAMPLE_AI, SAMPLE_LABEL, SAMPLE_MARKET, SAMPLE_METRICS, SAMPLE_PORTFOLIO, samplePnl,
  type ActivityKind,
} from "./sample";

const RANGES = [
  { key: "7", label: "7 ngày", days: 7 },
  { key: "30", label: "30 ngày", days: 30 },
  { key: "90", label: "90 ngày", days: 90 },
  { key: "365", label: "1 năm", days: 365 },
  { key: "all", label: "Toàn bộ", days: 30 },
] as const;

const S = ICON_STROKE;

/** round axis ticks (0, ±50, ±100 …) that always include zero */
function niceTicks(values: number[], count = 4): number[] {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const raw = (hi - lo || 1) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + 1e-9; v += step) out.push(Math.round(v));
  return out;
}
const tone = (v: number | null) => (v == null || v === 0 ? "" : v > 0 ? "c-gain" : "c-loss");

function Hero({ value, hidden }: { value: number; hidden: boolean }) {
  if (hidden) return <div className="fx-hero">••••••<span className="unit">USDT</span></div>;
  const [int, dec] = money(value, { sign: false }).split(",");
  return (
    <div className="fx-hero num">
      {int}<span className="dec">,{dec}</span><span className="unit">USDT</span>
    </div>
  );
}

function Meters() {
  const p = SAMPLE_PORTFOLIO;
  return (
    <div className="fx-meters">
      <div className="fx-meter">
        <div className="fx-meter-top"><span>Vốn đang dùng</span><span className="num">{p.exposurePct}%</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${p.exposurePct}%` }} /></div>
      </div>
      <div className="fx-meter-sep" />
      <div className="fx-meter">
        <div className="fx-meter-top"><span>Vị thế mở</span><span className="num">{p.openPositions} / {p.maxPositions}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${(p.openPositions / p.maxPositions) * 100}%` }} /></div>
      </div>
    </div>
  );
}

function BalanceCard() {
  const [hidden, setHidden] = useState(false);
  const p = SAMPLE_PORTFOLIO;
  return (
    <section className="fx-card" aria-labelledby="bal">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="fx-label" id="bal">
            Số dư danh mục ảo
            <button type="button" className="fx-ghost-btn" onClick={() => setHidden((h) => !h)}
              aria-label={hidden ? "Hiện số dư" : "Ẩn số dư"}>
              {hidden ? <EyeOff size={16} strokeWidth={S} /> : <Eye size={16} strokeWidth={S} />}
            </button>
          </div>
          <Hero value={p.equity} hidden={hidden} />
          <div className="fx-caption mt-2">Vốn ban đầu {money(p.initial, { sign: false })} USDT</div>
        </div>
        <div className="text-right">
          <div className="text-[13px] fx-muted-2">Lời/lỗ ròng</div>
          <div className={`mt-1 text-[15px] num ${tone(p.netPnl)}`}>{hidden ? "••••" : `${money(p.netPnl)} USDT`}</div>
          <div className={`text-[13px] num ${tone(p.netPnlPct)}`}>{pct(p.netPnlPct, { sign: true, d: 2 })}</div>
        </div>
      </div>

      <div className="fx-ai-card">
        <OrbitArt className="fx-ai-art" />
        <div className="fx-ai-content">
          <div className="fx-label"><Sparkles size={16} strokeWidth={S} className="c-ai" />Trí tuệ AI</div>
          <div className="fx-ai-stat num">
            <FlaskConical size={22} strokeWidth={S} />
            {SAMPLE_AI.beatBaseline}/{SAMPLE_AI.experiments}
          </div>
          <div className="fx-ai-text">
            thí nghiệm vượt chiến lược gốc. Gần nhất: {SAMPLE_AI.latest} bị loại — {SAMPLE_AI.latestReason}.
          </div>
          <Link href="/design-system/prototype/experiments" className="fx-link mt-4">
            Xem thí nghiệm <ArrowRight size={14} strokeWidth={S} />
          </Link>
        </div>
      </div>
    </section>
  );
}

function PnlTooltip({ active, payload, mode }: { active?: boolean; payload?: { payload: { label: string; cum: number; day: number } }[]; mode: "cum" | "day" }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="fx-tip num">
      <b className={mode === "day" ? tone(d.day) : undefined}>{money(mode === "cum" ? d.cum : d.day)} USDT</b>
      {mode === "cum" ? <>Trong ngày <span className={tone(d.day)}>{money(d.day)}</span></> : <>Tích lũy {money(d.cum)}</>}
      <br />{d.label} · giờ UTC
    </div>
  );
}

function PnlCard() {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("30");
  const [mode, setMode] = useState<"cum" | "day">("cum");
  const data = useMemo(() => samplePnl(Math.min(RANGES.find((r) => r.key === range)!.days, 90)), [range]);
  const axis = { fill: "#80869c", fontSize: 12 };
  const fmt = (v: number) => money(v, { d: 0 });
  const ticks = niceTicks(data.map((d) => (mode === "cum" ? d.cum : d.day)));

  return (
    <section className="fx-card flex flex-col" aria-labelledby="pnl">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg" id="pnl">Lời/lỗ ròng</h2>
        <div className="fx-seg" role="tablist" aria-label="Khoảng thời gian">
          {RANGES.map((r) => (
            <button key={r.key} type="button" role="tab" aria-selected={range === r.key} data-active={range === r.key}
              onClick={() => setRange(r.key)}>{r.label}</button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="fx-seg sm" role="tablist" aria-label="Kiểu hiển thị">
          <button type="button" role="tab" aria-selected={mode === "cum"} data-active={mode === "cum"} onClick={() => setMode("cum")}>Tích lũy</button>
          <button type="button" role="tab" aria-selected={mode === "day"} data-active={mode === "day"} onClick={() => setMode("day")}>Từng ngày</button>
        </div>
        <span className="fx-caption">USDT · chỉ lệnh đã đóng · ngày theo giờ UTC</span>
      </div>
      <div className="mt-4 min-h-[248px] flex-1" style={{ height: 248 }}>
        <ResponsiveContainer width="100%" height="100%">
          {mode === "cum" ? (
            <LineChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="2 6" />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} minTickGap={24} dy={8} />
              <YAxis tick={axis} tickLine={false} axisLine={false} width={52} tickFormatter={fmt} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" />
              <Tooltip cursor={{ stroke: "rgba(255,255,255,0.55)", strokeDasharray: "3 4" }}
                content={(p) => <PnlTooltip {...(p as object)} mode="cum" />} />
              <Line type="monotone" dataKey="cum" stroke="#f3f4f8" strokeWidth={2} dot={false}
                activeDot={{ r: 6, fill: "#07080e", stroke: "#f3f4f8", strokeWidth: 2 }} isAnimationActive={false} />
            </LineChart>
          ) : (
            <BarChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="2 6" vertical={false} />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} minTickGap={24} dy={8} />
              <YAxis tick={axis} tickLine={false} axisLine={false} width={52} tickFormatter={fmt} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" />
              <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={(p) => <PnlTooltip {...(p as object)} mode="day" />} />
              <Bar dataKey="day" radius={[4, 4, 4, 4]} maxBarSize={14} isAnimationActive={false}>
                {data.map((d, i) => <Cell key={i} fill={d.day >= 0 ? "#0fa57a" : "#f0605d"} />)}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function MetricsStrip() {
  const m = SAMPLE_METRICS;
  const items = [
    { label: "Lệnh đã đóng", value: String(m.closed), sub: `Thắng ${m.wins} · Thua ${m.losses}`, hint: "Chỉ tính lệnh đã đóng" },
    { label: "Tỉ lệ thắng", value: pct(m.winRate), sub: <span className="c-warn inline-flex items-center gap-1"><AlertTriangle size={12} strokeWidth={S} />Mẫu nhỏ: cần ≥ 30 lệnh</span>, hint: "Số lệnh thắng / số lệnh đã đóng" },
    { label: "Profit Factor", value: money(m.profitFactor, { sign: false }), sub: "Tổng lời / tổng lỗ, sau phí", hint: "Trên 1 là có lời sau phí" },
    { label: "Sụt giảm lớn nhất", value: pct(m.maxDrawdownPct, { sign: true }), sub: "Từ đỉnh vốn xuống đáy", hint: "Mức giảm lớn nhất từ đỉnh vốn", cls: "c-loss" },
    { label: "Chi phí giao dịch", value: <>{money(m.costs, { sign: false })}<span className="fx-caption"> USDT</span></>, sub: `${m.costShareOfGross}% lời gộp · phí + trượt giá`, hint: "Phí sàn và trượt giá ước tính" },
  ];
  return (
    <section className="fx-card" aria-label="Hiệu quả giao dịch">
      <div className="fx-card-head" style={{ minHeight: 0, marginBottom: 18 }}>
        <h2 className="fx-card-title">Hiệu quả giao dịch</h2>
        <span className="fx-caption">30 ngày · chiến lược v12</span>
      </div>
      <div className="fx-strip">
        {items.map((it) => (
          <div key={it.label}>
            <div className="fx-metric-label">{it.label}<span title={it.hint} className="fx-muted inline-flex"><Info size={13} strokeWidth={S} /></span></div>
            <div className={`fx-metric-value num ${it.cls ?? ""}`}>{it.value}</div>
            <div className="fx-metric-sub">{it.sub}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

const ACT_ICON: Record<ActivityKind, typeof TrendingUp> = {
  close: CircleCheck, open: TrendingUp, skip: CircleMinus, experiment: FlaskConical, warning: AlertTriangle,
};
const STATUS_ICON = { gain: CircleCheck, loss: CircleX, warn: AlertTriangle, muted: CircleDashed, neutral: Clock };
const STATUS_CLS = { gain: "c-gain", loss: "c-loss", warn: "c-warn", muted: "fx-muted", neutral: "fx-muted-2" };

function ActivityCard() {
  return (
    <section className="fx-card" aria-labelledby="act">
      <div className="fx-card-head">
        <h2 className="fx-card-title" id="act">Hoạt động gần đây</h2>
        <button type="button" className="fx-select">Tuần này<span aria-hidden>▾</span></button>
      </div>
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="fx-table">
          <thead>
            <tr><th>Hoạt động</th><th className="fx-hide-sm">Thời gian</th><th className="num">Giá trị</th><th className="fx-hide-sm">Trạng thái</th></tr>
          </thead>
          <tbody>
            {SAMPLE_ACTIVITY.map((a) => {
              const Icon = ACT_ICON[a.kind];
              const SIcon = STATUS_ICON[a.tone];
              return (
                <tr key={a.title + a.time}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className={`fx-row-icon ${a.kind === "close" || a.kind === "open" ? "" : "dim"}`}><Icon size={16} strokeWidth={S} /></span>
                      <div>
                        <div>{a.title}</div>
                        <div className="fx-caption">{a.detail}</div>
                        <span className={`fx-status fx-show-sm mt-1 ${STATUS_CLS[a.tone]}`}><SIcon size={13} strokeWidth={S} />{a.status} · {a.time}</span>
                      </div>
                    </div>
                  </td>
                  <td className="fx-muted-2 fx-hide-sm num whitespace-nowrap">{a.time}</td>
                  <td className={`num ${tone(a.value)}`}>{a.value == null ? <span className="fx-muted">—</span> : `${money(a.value)} USDT`}</td>
                  <td className="fx-hide-sm"><span className={`fx-status ${STATUS_CLS[a.tone]}`}><SIcon size={14} strokeWidth={S} />{a.status}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MarketCard() {
  const [view, setView] = useState<"price" | "bot">("price");
  return (
    <section className="fx-card" aria-labelledby="mkt">
      <div className="fx-card-head">
        <h2 className="fx-card-title" id="mkt">Thị trường</h2>
        <div className="fx-seg sm" role="tablist" aria-label="Chế độ xem">
          <button type="button" role="tab" aria-selected={view === "price"} data-active={view === "price"} onClick={() => setView("price")}>Giá 24h</button>
          <button type="button" role="tab" aria-selected={view === "bot"} data-active={view === "bot"} onClick={() => setView("bot")}>Lời/lỗ bot</button>
        </div>
      </div>
      <div className="mt-2">
        {SAMPLE_MARKET.map((c) => {
          const v = view === "price" ? c.chg24h : c.botPnl;
          const Arrow = v >= 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <div key={c.base} className="fx-coin">
              <span className="fx-coin-mark">{c.base}</span>
              <div className="fx-coin-name">{c.base}<small>{c.name}</small></div>
              <div className="fx-coin-price num">{money(c.price, { sign: false })}</div>
              <div className={`fx-coin-chg num inline-flex items-center justify-end gap-0.5 ${tone(v)}`}>
                <Arrow size={13} strokeWidth={S} />
                {view === "price" ? pct(c.chg24h, { sign: true, d: 2 }) : money(c.botPnl, { d: 0 })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="fx-caption mt-1">{view === "price" ? "Giá USDT từ Binance · đổi so với 24h trước" : "USDT · lệnh đã đóng trong 30 ngày"}</div>
    </section>
  );
}

export function PrototypeDashboard() {
  return (
    <FxFrame section="overview">
      <span className="fx-sample"><Info size={13} strokeWidth={S} />{SAMPLE_LABEL}</span>
      <div className="fx-title-row">
        <div>
          <h1 className="fx-title">Tổng quan</h1>
          <div className="fx-subtitle">Chiến lược v12 · SMA50 theo xu hướng + Short RS-1 khi thị trường giảm · tính từ 22/12/2026</div>
        </div>
        <Meters />
      </div>
      <div className="fx-grid-top">
        <BalanceCard />
        <PnlCard />
      </div>
      <MetricsStrip />
      <div className="fx-grid-bottom">
        <ActivityCard />
        <MarketCard />
      </div>
    </FxFrame>
  );
}
