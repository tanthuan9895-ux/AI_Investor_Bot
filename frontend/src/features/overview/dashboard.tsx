"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, CircleCheck, CircleDashed, CircleX, Clock, Database,
  Eye, EyeOff, FlaskConical, Info, ShieldAlert, Sparkles, TrendingUp, Zap, type LucideIcon,
} from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { CHART } from "@/lib/chart-theme";
import { dayTime, money, pct, toneClass } from "@/lib/num";
import { strategyLong } from "@/lib/strategy-label";
import { Skeleton } from "@/components/ui/skeleton";
import { useSystemStatus } from "@/features/system/hooks/use-system";
import {
  COIN_SYMBOLS, useActivity, useExperiments, useMarket, useOverview, usePortfolio, useSeries, useTradingConfig,
} from "./api";
import {
  VERDICT, criterionLabel, describeEvent, firstFailure, hypothesisOf, passed, type ActivityIcon, type Tone,
} from "./describe";
import { MIN_SAMPLE, RANGES, bucketText, profitFactorText, sampleNote, shortDay, type RangeKey, type SeriesBucket } from "./model";

const S = ICON_STROKE;
const AXIS = { fill: "#80869c", fontSize: 12 };
const COIN_NAMES: Record<string, string> = { BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB" };

/* ---------- small pieces ---------- */

function Card({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section className={`fx-card ${className}`} aria-label={label}>{children}</section>;
}

function Failed({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 py-6 text-[13px] fx-muted-2">
      <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được {what}</span>
      <button type="button" className="fx-select" onClick={retry}>Thử lại</button>
    </div>
  );
}

function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-1 rounded-[18px] px-6 text-center"
      style={{ background: "rgba(255,255,255,0.02)" }}>
      <div className="text-[14px]">{title}</div>
      {text && <div className="max-w-[420px] text-[12px] leading-relaxed fx-muted">{text}</div>}
    </div>
  );
}

/** round axis ticks that always include zero */
function niceTicks(values: number[], count = 4): number[] {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const raw = (hi - lo || 1) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 1e6; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

/** "> 0 (alpha 0.0083)" → "> 0 (α 0,0083)", ">=" → "≥" */
function requiredText(r: string | undefined): string {
  if (!r) return "—";
  return r.replace(/>=/g, "≥").replace(/<=/g, "≤").replace(/alpha /g, "α ").replace(/(\d)\.(\d)/g, "$1,$2");
}

/* ---------- title row ---------- */

function Meters({ open, maxOpen, closed }: { open: number | null; maxOpen: number | null; closed: number | null }) {
  const bar = (v: number | null, max: number | null) => (v == null || !max ? 0 : Math.min(100, (v / max) * 100));
  return (
    <div className="fx-meters" aria-label="Tóm tắt nhanh">
      <div className="fx-meter" title="Số vị thế giả lập đang mở / số tối đa chiến lược cho phép">
        <div className="fx-meter-top"><span>Vị thế mở</span><span className="num">{open ?? "—"} / {maxOpen ?? "—"}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${bar(open, maxOpen)}%` }} /></div>
      </div>
      <div className="fx-meter-sep" />
      <div className="fx-meter" title={`Kết quả chỉ đáng tin khi có từ ${MIN_SAMPLE} lệnh đã đóng trở lên`}>
        <div className="fx-meter-top"><span>Mẫu thống kê</span><span className="num">{closed ?? "—"} / {MIN_SAMPLE}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${bar(closed, MIN_SAMPLE)}%` }} /></div>
      </div>
    </div>
  );
}

/* ---------- balance + AI ---------- */

function Hero({ value, hidden }: { value: number | null; hidden: boolean }) {
  if (hidden) return <div className="fx-hero">••••••<span className="unit">USDT</span></div>;
  if (value == null) return <div className="fx-hero fx-muted">—</div>;
  const [int, dec] = money(value, { sign: false }).split(",");
  return <div className="fx-hero num">{int}<span className="dec">,{dec}</span><span className="unit">USDT</span></div>;
}

function BalanceCard() {
  const [hidden, setHidden] = useState(false);
  const pf = usePortfolio();
  const cfg = useTradingConfig();
  const all = useOverview("all", undefined);
  const perf = all.data?.performance;
  const p = pf.data;

  return (
    <Card label="Số dư danh mục ảo">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="fx-label">
            Số dư danh mục ảo
            <button type="button" className="fx-ghost-btn" onClick={() => setHidden((h) => !h)} aria-label={hidden ? "Hiện số dư" : "Ẩn số dư"}>
              {hidden ? <EyeOff size={16} strokeWidth={S} /> : <Eye size={16} strokeWidth={S} />}
            </button>
          </div>
          {pf.isLoading ? <Skeleton className="mt-4 h-[48px] w-[260px] rounded-[12px]" /> :
            pf.isError ? <Failed what="số dư" retry={() => pf.refetch()} /> : <Hero value={p?.equity ?? null} hidden={hidden} />}
          <div className="fx-caption mt-2">
            Vốn ban đầu {cfg.data ? `${money(cfg.data.paper_equity, { sign: false })} USDT` : "—"}
            {p && p.open_positions > 0 && p.unrealized_pnl != null && !hidden &&
              <> · Chưa chốt <span className={toneClass(p.unrealized_pnl)}>{money(p.unrealized_pnl)}</span></>}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[13px] fx-muted-2">Lời/lỗ ròng</div>
          {all.isLoading ? <Skeleton className="ml-auto mt-2 h-[20px] w-[110px]" /> : perf?.net_pnl == null ? (
            <div className="mt-1 text-[13px] fx-muted">Chưa có lệnh đóng</div>
          ) : (
            <>
              <div className={`mt-1 text-[15px] num ${toneClass(perf.net_pnl)}`}>{hidden ? "••••" : `${money(perf.net_pnl)} USDT`}</div>
              <div className={`text-[13px] num ${toneClass(perf.net_return_pct)}`}>{pct(perf.net_return_pct, { sign: true, d: 2 })}</div>
            </>
          )}
        </div>
      </div>
      <AiCard />
    </Card>
  );
}

function OrbitArt() {
  const rings = [0, 30, 60, 90, 120, 150];
  return (
    <svg viewBox="0 0 260 220" className="fx-ai-art" aria-hidden="true">
      <defs>
        <linearGradient id="ai-orbit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#9aa2ff" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#4b56c8" stopOpacity="0.15" />
        </linearGradient>
        <radialGradient id="ai-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#c9ceff" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#6f7aff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#6f7aff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="130" cy="110" r="70" fill="url(#ai-core)" opacity="0.55" />
      <g transform="translate(130 110)" fill="none" stroke="url(#ai-orbit)">
        {rings.map((deg, i) => (
          <ellipse key={deg} rx={96 - i * 4} ry={34 + i * 3} transform={`rotate(${deg})`}
            strokeWidth={i % 2 ? 1 : 1.75} opacity={0.9 - i * 0.08} />
        ))}
      </g>
      <circle cx="130" cy="110" r="5" fill="#ffffff" />
      <circle cx="214" cy="86" r="3" fill="#ffffff" opacity="0.85" />
    </svg>
  );
}

function AiCard() {
  const q = useExperiments();
  const list = q.data?.experiments ?? [];
  const latest = list[0];
  const fail = latest ? firstFailure(latest) : null;
  const verdict = latest?.verdict ? VERDICT[latest.verdict] : null;

  return (
    <div className="fx-ai-card">
      <OrbitArt />
      <div className="fx-ai-content">
        <div className="fx-label"><Sparkles size={16} strokeWidth={S} className="c-ai" />Trí tuệ AI</div>
        {q.isLoading ? <Skeleton className="mt-8 h-[40px] w-[120px] rounded-[10px]" /> :
          q.isError ? <Failed what="kết quả học máy" retry={() => q.refetch()} /> :
          list.length === 0 ? (
            <div className="fx-ai-text mt-auto pt-8">Chưa có thí nghiệm nào. AI sẽ tự chạy thí nghiệm theo lịch học hằng tuần.</div>
          ) : (
            <>
              <div className="fx-ai-stat num"><FlaskConical size={22} strokeWidth={S} />{list.filter(passed).length}/{list.length}</div>
              <div className="fx-ai-text">
                thí nghiệm vượt chiến lược gốc.
                {latest && <> Gần nhất: {hypothesisOf(latest)} {verdict ? verdict.label.toLowerCase() : "đang chạy"}
                  {fail?.criterion && <> — {criterionLabel(fail.criterion)}: {fail.value != null ? money(fail.value, { sign: false, d: fail.value % 1 ? 2 : 0 }) : "—"}, cần {requiredText(fail.required)}</>}.</>}
              </div>
            </>
          )}
        <Link href="/strategy-lab/experiments" className="fx-link mt-4">Xem thí nghiệm <ArrowRight size={14} strokeWidth={S} /></Link>
      </div>
    </div>
  );
}

/* ---------- PnL chart ---------- */

function PnlTooltip({ active, payload, mode, bucket }: {
  active?: boolean; payload?: { payload: SeriesBucket }[]; mode: "cum" | "period"; bucket: "day" | "week" | "month";
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="fx-tip num">
      <b className={mode === "period" ? toneClass(d.net) : undefined}>{money(mode === "cum" ? d.cumulative : d.net)} USDT</b>
      {mode === "cum" ? <>Trong kỳ <span className={toneClass(d.net)}>{money(d.net)}</span></> : <>Tích lũy {money(d.cumulative)}</>}
      <br />{bucketText(d.bucket, bucket)} · {d.trades} lệnh{!d.complete && " · chưa hết kỳ"}
    </div>
  );
}

function PnlCard({ range, setRange }: { range: RangeKey; setRange: (r: RangeKey) => void }) {
  const [mode, setMode] = useState<"cum" | "period">("cum");
  const q = useSeries(range);
  const s = q.data;
  const data = s?.series ?? [];
  const vals = data.map((d) => (mode === "cum" ? d.cumulative : d.net ?? 0));
  const ticks = niceTicks(vals);
  const fmt = (v: number) => money(v, { d: 0 });
  const unit = s?.bucket === "week" ? "tuần" : s?.bucket === "month" ? "tháng" : "ngày";
  const label = (iso: string) => (s?.bucket === "month" ? bucketText(iso, "month") : shortDay(iso));

  return (
    <Card className="flex flex-col" label="Lời/lỗ ròng theo thời gian">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Lời/lỗ ròng</h2>
        <div className="fx-seg" role="tablist" aria-label="Khoảng thời gian">
          {RANGES.map((r) => (
            <button key={r.value} type="button" role="tab" aria-selected={range === r.value} data-active={range === r.value}
              onClick={() => setRange(r.value)}>{r.label}</button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="fx-seg sm" role="tablist" aria-label="Kiểu hiển thị">
          <button type="button" role="tab" aria-selected={mode === "cum"} data-active={mode === "cum"} onClick={() => setMode("cum")}>Tích lũy</button>
          <button type="button" role="tab" aria-selected={mode === "period"} data-active={mode === "period"} onClick={() => setMode("period")}>Theo {unit}</button>
        </div>
        <span className="fx-caption">USDT · chỉ lệnh đã đóng · giờ UTC</span>
      </div>
      <div className="mt-4 min-h-[248px] flex-1" style={{ height: 248 }}>
        {q.isLoading ? <Skeleton className="h-full w-full rounded-[18px]" /> :
          q.isError ? <Failed what="biểu đồ lời/lỗ" retry={() => q.refetch()} /> :
          !s || s.totals.trades === 0 ? (
            <Empty title="Chưa có lệnh nào đóng trong khoảng này"
              text="Biểu đồ sẽ hiện khi chiến lược đóng lệnh đầu tiên. Lệnh đang mở không được tính vào lời/lỗ." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {mode === "cum" ? (
                <LineChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" />
                  <XAxis dataKey="bucket" tickFormatter={label} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} dy={8} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={fmt} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} />
                  <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" />
                  <Tooltip cursor={{ stroke: "rgba(255,255,255,0.55)", strokeDasharray: "3 4" }}
                    content={(p) => <PnlTooltip {...(p as object)} mode="cum" bucket={s.bucket} />} />
                  <Line type="monotone" dataKey="cumulative" stroke="#f3f4f8" strokeWidth={2} dot={false}
                    activeDot={{ r: 6, fill: "#07080e", stroke: "#f3f4f8", strokeWidth: 2 }} isAnimationActive={false} />
                </LineChart>
              ) : (
                <BarChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" vertical={false} />
                  <XAxis dataKey="bucket" tickFormatter={label} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} dy={8} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={fmt} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} />
                  <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" />
                  <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    content={(p) => <PnlTooltip {...(p as object)} mode="period" bucket={s.bucket} />} />
                  <Bar dataKey="net" radius={[4, 4, 4, 4]} maxBarSize={14} isAnimationActive={false}>
                    {data.map((d) => (
                      <Cell key={d.bucket} fill={(d.net ?? 0) >= 0 ? CHART.gain : CHART.loss} fillOpacity={d.complete ? 1 : 0.5} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
      </div>
    </Card>
  );
}

/* ---------- metric strip ---------- */

function MetricsStrip({ range }: { range: RangeKey }) {
  const series = useSeries(range);
  const start = range === "all" ? undefined : series.data?.start.slice(0, 10);
  const q = useOverview(range, start, range === "all" || !!start);
  const m = q.data?.performance;
  const c = q.data?.costs;
  const rangeLabel = RANGES.find((r) => r.value === range)?.label ?? "";
  const note = m ? sampleNote(m.closed_trades) : null;
  const pf = m ? profitFactorText(m) : null;
  const noTrades = !m || m.closed_trades === 0;

  const items: { label: string; hint: string; value: ReactNode; sub: ReactNode; cls?: string }[] = [
    { label: "Lệnh đã đóng", hint: "Chỉ tính lệnh đã đóng trong khoảng đã chọn",
      value: m ? String(m.closed_trades) : "—", sub: m ? `Thắng ${m.wins} · Thua ${m.losses}` : "" },
    { label: "Tỉ lệ thắng", hint: "Số lệnh thắng / số lệnh đã đóng",
      value: pct(m?.win_rate_pct ?? null),
      sub: note && m && m.closed_trades > 0 ? <span className="c-warn inline-flex items-center gap-1"><AlertTriangle size={12} strokeWidth={S} />{note}</span> : note ?? "" },
    { label: "Profit Factor", hint: "Tổng lời / tổng lỗ, sau phí. Trên 1 là có lời.",
      value: pf?.value ?? "—", sub: pf?.note ?? "Tổng lời / tổng lỗ, sau phí" },
    { label: "Sụt giảm lớn nhất", hint: "Mức giảm lớn nhất của vốn từ đỉnh xuống đáy, theo lệnh đã đóng",
      value: m?.max_drawdown_pct == null ? "—" : pct(-Math.abs(m.max_drawdown_pct), { sign: true }),
      cls: m?.max_drawdown_pct ? "c-loss" : "", sub: noTrades ? "Chưa có lệnh đóng" : "Từ đỉnh vốn xuống đáy" },
    { label: "Chi phí giao dịch", hint: "Phí sàn, chênh lệch giá và trượt giá ước tính",
      value: c?.total_costs == null ? "—" : <>{money(c.total_costs, { sign: false })}<span className="fx-caption"> USDT</span></>,
      sub: c?.costs_pct_of_gross != null ? `${pct(c.costs_pct_of_gross, { d: 0 })} lời gộp` : noTrades ? "Chưa có lệnh đóng" : "" },
  ];

  return (
    <Card label="Hiệu quả giao dịch">
      <div className="fx-card-head" style={{ minHeight: 0, marginBottom: 18 }}>
        <h2 className="fx-card-title">Hiệu quả giao dịch</h2>
        <span className="fx-caption">{rangeLabel} · chiến lược đang chạy</span>
      </div>
      {q.isError ? <Failed what="chỉ số giao dịch" retry={() => q.refetch()} /> : (
        <div className="fx-strip">
          {items.map((it) => (
            <div key={it.label}>
              <div className="fx-metric-label">{it.label}<span title={it.hint} className="fx-muted inline-flex"><Info size={13} strokeWidth={S} /></span></div>
              {q.isLoading || series.isLoading ? <Skeleton className="mt-3 h-[30px] w-[90px]" /> :
                <div className={`fx-metric-value num ${it.cls ?? ""}`}>{it.value}</div>}
              <div className="fx-metric-sub">{it.sub}</div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ---------- activity ---------- */

const ACT_ICON: Record<ActivityIcon, LucideIcon> = {
  close: CircleCheck, open: TrendingUp, signal: Zap, blocked: ShieldAlert, experiment: FlaskConical, data: Database, error: AlertTriangle,
};
const STATUS_ICON: Record<Tone, LucideIcon> = {
  gain: CircleCheck, loss: CircleX, warn: AlertTriangle, muted: CircleDashed, neutral: Clock, ai: Sparkles,
};
const STATUS_CLS: Record<Tone, string> = { gain: "c-gain", loss: "c-loss", warn: "c-warn", muted: "fx-muted", neutral: "fx-muted-2", ai: "c-ai" };

function ActivityCard() {
  const q = useActivity(6);
  const rows = (q.data?.events ?? []).map(describeEvent);
  return (
    <Card label="Hoạt động gần đây">
      <div className="fx-card-head">
        <h2 className="fx-card-title">Hoạt động gần đây</h2>
        <Link href="/system/audit" className="fx-select">Xem nhật ký <ArrowRight size={12} strokeWidth={S} /></Link>
      </div>
      {q.isLoading ? <div className="mt-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[44px] w-full rounded-[12px]" />)}</div> :
        q.isError ? <Failed what="hoạt động" retry={() => q.refetch()} /> :
        rows.length === 0 ? <div className="mt-4"><Empty title="Chưa có hoạt động nào" /></div> : (
          <div className="overflow-x-auto">
            <table className="fx-table">
              <thead><tr><th>Hoạt động</th><th className="fx-hide-sm">Thời gian (UTC)</th><th className="num">Giá trị</th><th className="fx-hide-sm">Trạng thái</th></tr></thead>
              <tbody>
                {rows.map((a) => {
                  const Icon = ACT_ICON[a.icon];
                  const SIcon = STATUS_ICON[a.tone];
                  return (
                    <tr key={a.id} title={a.raw}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className={`fx-row-icon ${a.icon === "close" || a.icon === "open" ? "" : "dim"}`}><Icon size={16} strokeWidth={S} /></span>
                          <div>
                            <div>{a.title}</div>
                            <div className="fx-caption">{a.detail}</div>
                            <span className={`fx-status fx-show-sm mt-1 ${STATUS_CLS[a.tone]}`}><SIcon size={13} strokeWidth={S} />{a.status} · {dayTime(a.time)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="fx-muted-2 fx-hide-sm num whitespace-nowrap">{dayTime(a.time)}</td>
                      <td className={`num ${toneClass(a.value)}`}>{a.value == null ? <span className="fx-muted">—</span> : `${money(a.value)} USDT`}</td>
                      <td className="fx-hide-sm"><span className={`fx-status ${STATUS_CLS[a.tone]}`}><SIcon size={14} strokeWidth={S} />{a.status}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
    </Card>
  );
}

/* ---------- market ---------- */

function MarketCard({ range }: { range: RangeKey }) {
  const [view, setView] = useState<"price" | "bot">("price");
  const market = useMarket();
  const series = useSeries(range);
  const start = range === "all" ? undefined : series.data?.start.slice(0, 10);
  const ov = useOverview(range, start, range === "all" || !!start);
  const rangeLabel = RANGES.find((r) => r.value === range)?.label.toLowerCase() ?? "";

  return (
    <Card label="Thị trường">
      <div className="fx-card-head">
        <h2 className="fx-card-title">Thị trường</h2>
        <div className="fx-seg sm" role="tablist" aria-label="Chế độ xem">
          <button type="button" role="tab" aria-selected={view === "price"} data-active={view === "price"} onClick={() => setView("price")}>Giá 24h</button>
          <button type="button" role="tab" aria-selected={view === "bot"} data-active={view === "bot"} onClick={() => setView("bot")}>Lời/lỗ bot</button>
        </div>
      </div>
      <div className="mt-2">
        {COIN_SYMBOLS.map((sym, i) => {
          const base = sym.replace("USDT", "");
          const candles = market[i].data?.candles ?? [];
          const price = candles[0]?.close ?? null;
          const ago = candles.length >= 25 ? candles[24].open : null;
          const chg = price != null && ago ? ((price - ago) / ago) * 100 : null;
          const coin = ov.data?.by_symbol?.[sym];
          const v = view === "price" ? chg : coin?.net_pnl ?? null;
          const Arrow = (v ?? 0) >= 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <Link key={sym} href={`/market/${sym}`} className="fx-coin hover:opacity-90">
              <span className="fx-coin-mark">{base}</span>
              <div className="fx-coin-name">{base}<small>{COIN_NAMES[base]}</small></div>
              <div className="fx-coin-price num">
                {market[i].isLoading ? <Skeleton className="h-[18px] w-[80px]" /> : price == null ? "—" : money(price, { sign: false, d: price < 10 ? 4 : 2 })}
              </div>
              <div className={`fx-coin-chg num inline-flex items-center justify-end gap-0.5 ${toneClass(v)}`}>
                {v == null ? (
                  <span className="fx-muted text-[12px]">{view === "bot" ? (coin?.closed_trades === 0 ? "0 lệnh" : "—") : "—"}</span>
                ) : (
                  <><Arrow size={13} strokeWidth={S} />{view === "price" ? pct(v, { sign: true, d: 2 }) : money(v, { d: 0 })}</>
                )}
              </div>
            </Link>
          );
        })}
      </div>
      <div className="fx-caption mt-1">
        {view === "price" ? "Giá USDT từ Binance · so với 24 giờ trước"
          : `USDT · lệnh đã đóng · ${rangeLabel} · chọn khoảng ở biểu đồ lời/lỗ`}
      </div>
    </Card>
  );
}

/* ---------- page ---------- */

export function Dashboard() {
  const [range, setRange] = useState<RangeKey>("30d");
  const status = useSystemStatus();
  const pf = usePortfolio();
  const cfg = useTradingConfig();
  const all = useOverview("all", undefined);
  const st = status.data?.strategy;
  const since = st?.ledger_start ? shortDay(st.ledger_start) + "/" + st.ledger_start.slice(0, 4) : null;

  return (
    <>
      <div className="fx-title-row">
        <div>
          <h1 className="fx-title">Tổng quan</h1>
          <div className="fx-subtitle">
            {st ? <>Chiến lược v{st.version} · {strategyLong(st.name)}{since && <> · tính từ {since}</>}</> : "Đang tải chiến lược…"}
          </div>
        </div>
        <Meters open={pf.data?.open_positions ?? null} maxOpen={cfg.data?.max_concurrent_positions ?? null}
          closed={all.data?.performance.closed_trades ?? null} />
      </div>
      <div className="fx-grid-top">
        <BalanceCard />
        <PnlCard range={range} setRange={setRange} />
      </div>
      <MetricsStrip range={range} />
      <div className="fx-grid-bottom">
        <ActivityCard />
        <MarketCard range={range} />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
        <Link href="/performance" className="fx-link fx-muted-2">Báo cáo lời/lỗ chi tiết <ArrowRight size={14} strokeWidth={S} /></Link>
        <Link href="/analytics" className="fx-link fx-muted-2">Phân tích theo tháng <ArrowRight size={14} strokeWidth={S} /></Link>
      </div>
    </>
  );
}
