"use client";

import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { ICON_STROKE } from "@/config/icons";
import { CHART } from "@/lib/chart-theme";
import { dayTime, money, pct, toneClass } from "@/lib/num";
import { coinBase, exitReasonLabel } from "@/lib/trading-labels";
import { strategyLong } from "@/lib/strategy-label";
import { PageHeader } from "@/components/layout/page-header";
import { DirectionChip } from "@/components/common/direction-chip";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardHead, Dash, Empty, Failed, Rows, SampleWarn, Seg } from "@/features/learning/components/ui";
import { SelectPill } from "@/features/analytics/components/select-pill";
import {
  COINS, bucketLabel, bucketTitle, exitCode, isoDay, niceTicks, periodLabel, shift,
  type Period, type PnlMetrics, type PnlSummary, type Scope,
} from "./model";

const S = ICON_STROKE;
const AXIS = { fill: "#80869c", fontSize: 12 };
const NET_LINE = "#f3f4f8";
const CUM_LINE = CHART.line;
const PERIODS = [
  { value: "day", label: "Ngày" },
  { value: "month", label: "Tháng" },
  { value: "year", label: "Năm" },
] as const;
const SCOPES = [
  { value: "current", label: "Chiến lược hiện tại" },
  { value: "all", label: "Tất cả chiến lược" },
] as const;
const COIN_OPTIONS = [{ value: "", label: "Tất cả coin" }, ...COINS.map((c) => ({ value: c, label: coinBase(c) }))];
const BUCKET_NAME = { hour: "giờ", day: "ngày", month: "tháng" } as const;

type Q = ReturnType<typeof usePnl>;

function usePnl(period: Period, day: string, symbol: string, scope: Scope) {
  return useQuery({
    queryKey: ["analytics", "pnl", period, day, symbol, scope],
    queryFn: () =>
      apiGet<PnlSummary>("/api/analytics/pnl", { period, day, scope, ...(symbol ? { symbol } : {}) }),
    refetchInterval: 60_000,
  });
}

/* ---------- small pieces ---------- */

const usdt = (v: number | null | undefined, sign = true) => (v == null ? <Dash /> : <>{money(v, { sign })}<span className="fx-caption"> USDT</span></>);

/** A coin's metrics; missing (no trade in the period) shows "—", never 0. */
const has = (m: PnlMetrics | undefined): m is PnlMetrics => !!m && m.trades > 0;

function Hint({ text }: { text: string }) {
  return <span title={text} className="fx-muted inline-flex"><Info size={13} strokeWidth={S} /></span>;
}

function Swatch({ color, line }: { color: string; line?: boolean }) {
  return line
    ? <i style={{ background: color }} />
    : <i style={{ width: 10, height: 10, borderRadius: 3, background: color }} />;
}

function Tip({ title, rows }: { title: string; rows: [string, ReactNode, string?][] }) {
  return (
    <div className="fx-tip num">
      <b>{title}</b>
      {rows.map(([k, v, cls]) => (
        <div key={k} className="flex justify-between gap-4"><span>{k}</span><span className={cls}>{v}</span></div>
      ))}
    </div>
  );
}

/* ---------- filters ---------- */

function Filters({ period, setPeriod, day, setDay, scope, setScope, symbol, setSymbol, version }: {
  period: Period; setPeriod: (p: Period) => void; day: string; setDay: (d: string) => void;
  scope: Scope; setScope: (s: Scope) => void; symbol: string; setSymbol: (s: string) => void; version?: number;
}) {
  const today = isoDay(new Date());
  const atLatest = shift(day, period, 1) > today;
  const scopes = SCOPES.map((s) => (s.value === "current" && version ? { ...s, label: `${s.label} (v${version})` } : s));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Seg value={period} onChange={setPeriod} options={PERIODS} label="Kỳ báo cáo" />
      <div className="fx-seg sm items-center" aria-label="Chọn kỳ">
        <button type="button" aria-label="Kỳ trước" onClick={() => setDay(shift(day, period, -1))}>
          <ChevronLeft size={14} strokeWidth={S} />
        </button>
        <span className="min-w-[104px] px-1 text-center text-[12px] num">{periodLabel(day, period)}</span>
        <button type="button" aria-label="Kỳ sau" disabled={atLatest} className="disabled:opacity-30"
          onClick={() => setDay(shift(day, period, 1))}>
          <ChevronRight size={14} strokeWidth={S} />
        </button>
      </div>
      <button type="button" className="fx-select" onClick={() => setDay(today)}>Hôm nay</button>
      <SelectPill value={scope} onChange={setScope} options={scopes} label="Chọn chiến lược" />
      <SelectPill value={symbol} onChange={setSymbol} options={COIN_OPTIONS} label="Chọn coin" />
    </div>
  );
}

/* ---------- metric strip ---------- */

function Totals({ q }: { q: Q }) {
  const d = q.data;
  const t = d?.totals;
  const any = has(t);
  const none = "Chưa có lệnh đóng";
  const items: { label: string; hint: string; value: ReactNode; sub: ReactNode; cls?: string }[] = [
    { label: "Lệnh đã đóng", hint: "Lệnh giả lập đóng trong kỳ; lệnh đang mở không tính vào lời/lỗ",
      value: t ? String(t.trades) : "—",
      sub: t && d ? `Thắng ${t.wins} · Thua ${t.losses} · Đang mở ${d.open_positions.length}` : "" },
    { label: "Lợi nhuận", hint: "Tổng lời của các lệnh thắng, sau chi phí",
      value: any ? usdt(t.profit) : <Dash />, cls: any && t.profit ? "c-gain" : "", sub: any ? `Từ ${t.wins} lệnh thắng` : none },
    { label: "Lỗ", hint: "Tổng lỗ của các lệnh thua, sau chi phí",
      value: any ? usdt(t.loss) : <Dash />, cls: any && t.loss ? "c-loss" : "", sub: any ? `Từ ${t.losses} lệnh thua` : none },
    { label: "Chi phí", hint: "Phí sàn, chênh lệch giá, trượt giá và tác động giá ước tính",
      value: any ? usdt(t.costs.total, false) : <Dash />, sub: any ? `Phí sàn ${money(t.costs.fees, { sign: false })}` : none },
    { label: "Lời/lỗ ròng", hint: "Lời trừ lỗ, đã trừ toàn bộ chi phí mô phỏng",
      value: any ? usdt(t.net) : <Dash />, cls: any ? toneClass(t.net) : "",
      sub: any ? <>Tỉ lệ thắng {pct(t.win_rate_pct)}</> : none },
  ];
  return (
    <Card label="Kết quả trong kỳ">
      <div className="fx-card-head flex-wrap" style={{ minHeight: 0, marginBottom: 18 }}>
        <h2 className="fx-card-title">Kết quả trong kỳ</h2>
        <div className="flex flex-wrap items-center gap-3">
          {any && <SampleWarn trades={t.trades} />}
          {d && <span className="fx-caption">Mở trong kỳ: {d.opened_in_period} lệnh</span>}
        </div>
      </div>
      {q.isError ? <Failed what="kết quả" retry={() => q.refetch()} /> : (
        <div className="fx-strip">
          {items.map((it) => (
            <div key={it.label}>
              <div className="fx-metric-label">{it.label}<Hint text={it.hint} /></div>
              {q.isLoading ? <Skeleton className="mt-3 h-[30px] w-[90px]" /> :
                <div className={`fx-metric-value num ${it.cls ?? ""}`}>{it.value}</div>}
              <div className="fx-metric-sub">{it.sub}</div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ---------- profit / loss over time ---------- */

function OverTime({ q }: { q: Q }) {
  const d = q.data;
  const rows = (d?.series ?? []).map((b) => ({
    bucket: b.bucket,
    label: d ? bucketLabel(b.bucket, d.granularity) : "",
    profit: b.all.trades ? b.all.profit : null,
    loss: b.all.trades ? b.all.loss : null,
    net: b.all.trades ? b.all.net : null,
    cum: b.cumulative_net ?? null,
    m: b.all,
  }));
  const ticks = niceTicks(rows.flatMap((r) => [r.profit ?? 0, r.loss ?? 0, r.net ?? 0, r.cum ?? 0]));
  const unit = d ? BUCKET_NAME[d.granularity] : "kỳ";
  return (
    <Card className="flex flex-col" label="Lời và lỗ theo thời gian">
      <CardHead title={`Lời và lỗ theo ${unit}`}>
        <span className="fx-caption">USDT · lệnh đã đóng · giờ UTC</span>
      </CardHead>
      <div className="fx-legend mt-3 flex-wrap">
        <span><Swatch color={CHART.gain} />Lợi nhuận (lệnh thắng)</span>
        <span><Swatch color={CHART.loss} />Lỗ (lệnh thua)</span>
        <span><Swatch color={NET_LINE} line />Ròng</span>
        <span><Swatch color={CUM_LINE} line />Lũy kế trong kỳ</span>
      </div>
      <div className="mt-4" style={{ height: 260 }}>
        {q.isLoading ? <Skeleton className="h-full w-full rounded-[18px]" /> :
          q.isError ? <Failed what="biểu đồ lời/lỗ" retry={() => q.refetch()} /> :
          !d || d.totals.trades === 0 ? (
            <Empty title="Chưa có lệnh nào đóng trong kỳ này"
              text="Biểu đồ hiện khi có lệnh đóng. Lệnh đang mở không được tính vào lời/lỗ." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} stackOffset="sign" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" vertical={false} />
                <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={16} dy={8} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} ticks={ticks}
                  domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={(v: number) => money(v, { d: 0 })} />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const r = payload[0].payload as (typeof rows)[number];
                    const cum: [string, ReactNode, string?] =
                      ["Lũy kế", r.cum == null ? "—" : money(r.cum), r.cum == null ? undefined : toneClass(r.cum)];
                    if (!r.m.trades) return <Tip title={bucketTitle(r.bucket, d.granularity)} rows={[["Lệnh đóng", "0"], cum]} />;
                    return (
                      <Tip title={`${bucketTitle(r.bucket, d.granularity)} · ${r.m.trades} lệnh`} rows={[
                        ["Lợi nhuận", money(r.m.profit), "c-gain"],
                        ["Lỗ", money(r.m.loss), "c-loss"],
                        ["Ròng", money(r.m.net), toneClass(r.m.net)],
                        cum,
                      ]} />
                    );
                  }} />
                <Bar dataKey="profit" stackId="pl" fill={CHART.gain} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                <Bar dataKey="loss" stackId="pl" fill={CHART.loss} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                <Line dataKey="net" stroke={NET_LINE} strokeWidth={2} type="monotone" connectNulls
                  dot={{ r: 2.5, fill: NET_LINE, strokeWidth: 0 }} activeDot={{ r: 5, fill: "#07080e", stroke: NET_LINE, strokeWidth: 2 }}
                  isAnimationActive={false} />
                <Line dataKey="cum" stroke={CUM_LINE} strokeWidth={2} strokeDasharray="5 4" type="monotone"
                  dot={false} activeDot={{ r: 4, fill: "#07080e", stroke: CUM_LINE, strokeWidth: 2 }}
                  isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
      </div>
    </Card>
  );
}

/* ---------- costs ---------- */

function Costs({ q }: { q: Q }) {
  const t = q.data?.totals;
  const items = t ? [
    { name: "Phí sàn", hint: "Phí giao dịch theo biểu phí sàn", value: t.costs.fees },
    { name: "Chênh lệch giá", hint: "Chênh lệch giá mua – bán (spread) lúc vào và thoát lệnh", value: t.costs.spread },
    { name: "Trượt giá", hint: "Khớp lệnh lệch so với giá mong muốn", value: t.costs.slippage },
    { name: "Tác động giá", hint: "Ước tính giá bị đẩy đi do kích thước lệnh", value: t.costs.impact },
  ] : [];
  const max = Math.max(...items.map((i) => i.value), 0) || 1;
  return (
    <Card label="Chi phí">
      <CardHead title="Chi phí"><span className="fx-caption">USDT · trong kỳ</span></CardHead>
      {q.isLoading ? <Rows n={5} h={28} /> :
        q.isError ? <Failed what="chi phí" retry={() => q.refetch()} /> :
        !has(t) ? <div className="mt-4"><Empty title="Chưa có chi phí" text="Chi phí chỉ phát sinh khi có lệnh đóng trong kỳ." /></div> : (
          <div className="mt-4 space-y-4">
            {items.map((i) => (
              <div key={i.name} title={i.hint}>
                <div className="flex justify-between text-[13px]">
                  <span className="fx-muted-2">{i.name}</span>
                  <span className="num">{money(i.value, { sign: false })}</span>
                </div>
                <div className="fx-meter-track" style={{ marginTop: 8 }}>
                  <div className="fx-meter-fill" style={{ width: `${(i.value / max) * 100}%` }} />
                </div>
              </div>
            ))}
            <div>
              <div className="fx-kv"><span style={{ color: "var(--fx-fg)" }}>Tổng chi phí</span><span className="num">{money(t.costs.total, { sign: false })}</span></div>
              <div className="fx-kv">
                <span title="Tổng chi phí chia cho số lệnh đóng trong kỳ (hệ thống tính)">Chi phí trung bình mỗi lệnh</span>
                <span className="num">{t.avg_cost_per_trade == null ? <Dash /> : money(t.avg_cost_per_trade, { sign: false })}</span>
              </div>
              <div className="fx-kv">
                <span title="Phí funding của Short giả định: dương là nhận, âm là trả">Phí giữ vị thế (Short giả định)</span>
                <span className={`num ${toneClass(t.funding)}`}>{money(t.funding)}</span>
              </div>
              <div className="fx-kv"><span>Lời gộp trước chi phí</span><span className={`num ${toneClass(t.gross)}`}>{money(t.gross)}</span></div>
            </div>
          </div>
        )}
    </Card>
  );
}

/* ---------- by coin ---------- */

function CoinTable({ q, coins }: { q: Q; coins: readonly string[] }) {
  const d = q.data;
  const rows: [string, PnlMetrics | undefined, boolean][] = d ? coins.map((c) => [c, d.by_symbol[c], false]) : [];
  if (d && coins.length > 1) rows.push(["Tất cả", d.totals, true]);
  return (
    <Card label="Lời/lỗ theo coin">
      <CardHead title="Theo coin"><span className="fx-caption">USDT · lệnh đã đóng</span></CardHead>
      {q.isLoading ? <Rows n={4} /> :
        q.isError ? <Failed what="bảng theo coin" retry={() => q.refetch()} /> : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Coin</th><th className="num">Lệnh</th><th className="num fx-hide-sm">Thắng / Thua</th>
                  <th className="num">Tỉ lệ thắng</th><th className="num fx-hide-sm">Lợi nhuận</th><th className="num fx-hide-sm">Lỗ</th>
                  <th className="num fx-hide-sm">Chi phí</th><th className="num fx-hide-sm" title="Tổng chi phí chia cho số lệnh">Chi phí / lệnh</th>
                  <th className="num fx-hide-sm" title="Phí funding của Short giả định">Phí giữ vị thế</th>
                  <th className="num">Ròng</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, m, total]) => {
                  const ok = has(m);
                  return (
                    <tr key={name}>
                      <td>
                        {total ? <span className="text-[13px] fx-muted-2">Tất cả</span> : (
                          <span className="inline-flex items-center gap-3">
                            <span className="fx-coin-mark" style={{ width: 30, height: 30, fontSize: 10 }}>{coinBase(name)}</span>
                            {coinBase(name)}
                          </span>
                        )}
                      </td>
                      <td className="num">{m ? m.trades : <Dash />}</td>
                      <td className="num fx-hide-sm">{ok ? `${m.wins} / ${m.losses}` : <Dash />}</td>
                      <td className="num">{ok ? pct(m.win_rate_pct) : <Dash />}</td>
                      <td className={`num fx-hide-sm ${ok ? toneClass(m.profit) : ""}`}>{ok ? money(m.profit) : <Dash />}</td>
                      <td className={`num fx-hide-sm ${ok ? toneClass(m.loss) : ""}`}>{ok ? money(m.loss) : <Dash />}</td>
                      <td className="num fx-hide-sm">{ok ? money(m.costs.total, { sign: false }) : <Dash />}</td>
                      <td className="num fx-hide-sm">{ok && m.avg_cost_per_trade != null ? money(m.avg_cost_per_trade, { sign: false }) : <Dash />}</td>
                      <td className={`num fx-hide-sm ${ok ? toneClass(m.funding) : ""}`}>{ok ? money(m.funding) : <Dash />}</td>
                      <td className={`num ${ok ? toneClass(m.net) : ""}`}>{ok ? money(m.net) : <Dash />}</td>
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

function CoinBars({ q, coins }: { q: Q; coins: readonly string[] }) {
  const d = q.data;
  const rows = coins.map((c) => {
    const m = d?.by_symbol[c];
    const ok = has(m);
    return { coin: coinBase(c), profit: ok ? m.profit : null, loss: ok ? m.loss : null, m };
  });
  const ticks = niceTicks(rows.flatMap((r) => [r.profit ?? 0, r.loss ?? 0]));
  return (
    <Card className="flex flex-col" label="Lợi nhuận và lỗ theo coin">
      <CardHead title="Lợi nhuận và lỗ theo coin" />
      <div className="fx-legend mt-3">
        <span><Swatch color={CHART.gain} />Lợi nhuận</span>
        <span><Swatch color={CHART.loss} />Lỗ</span>
      </div>
      <div className="mt-4" style={{ height: 220 }}>
        {q.isLoading ? <Skeleton className="h-full w-full rounded-[18px]" /> :
          q.isError ? <Failed what="biểu đồ theo coin" retry={() => q.refetch()} /> :
          !d || d.totals.trades === 0 ? <Empty title="Chưa có lệnh nào đóng trong kỳ này" /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} layout="vertical" stackOffset="sign" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" horizontal={false} />
                <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} ticks={ticks}
                  domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={(v: number) => money(v, { d: 0 })} />
                <YAxis type="category" dataKey="coin" tick={AXIS} tickLine={false} axisLine={false} width={40} />
                <ReferenceLine x={0} stroke="rgba(255,255,255,0.22)" />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const r = payload[0].payload as (typeof rows)[number];
                    if (!has(r.m)) return <Tip title={r.coin} rows={[["Lệnh đóng", "0"]]} />;
                    return (
                      <Tip title={`${r.coin} · ${r.m.trades} lệnh`} rows={[
                        ["Lợi nhuận", money(r.m.profit), "c-gain"],
                        ["Lỗ", money(r.m.loss), "c-loss"],
                        ["Ròng", money(r.m.net), toneClass(r.m.net)],
                      ]} />
                    );
                  }} />
                <Bar dataKey="profit" stackId="c" fill={CHART.gain} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
                <Bar dataKey="loss" stackId="c" fill={CHART.loss} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          )}
      </div>
    </Card>
  );
}

/* ---------- trades ---------- */

function Trades({ q }: { q: Q }) {
  const d = q.data;
  return (
    <Card label="Danh sách lệnh">
      <CardHead title="Danh sách lệnh">
        {d && <span className="fx-caption">{d.open_positions.length} đang mở · {d.trades.length} đã đóng trong kỳ · giờ UTC</span>}
      </CardHead>
      {q.isLoading ? <Rows n={4} /> :
        q.isError ? <Failed what="danh sách lệnh" retry={() => q.refetch()} /> :
        !d || d.open_positions.length + d.trades.length === 0 ? (
          <div className="mt-4"><Empty title="Không có lệnh nào trong kỳ này" /></div>
        ) : (
          <div className="max-h-[520px] overflow-auto">
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Coin</th><th>Hướng</th><th className="fx-hide-sm">Vào lệnh</th><th className="fx-hide-sm">Đóng lệnh</th>
                  <th>Kết quả</th><th className="num fx-hide-sm">Giá trị lệnh</th><th className="num fx-hide-sm">Chi phí</th><th className="num">Ròng</th>
                </tr>
              </thead>
              <tbody>
                {d.open_positions.map((t) => (
                  <tr key={t.trade_uid}>
                    <td>{coinBase(t.symbol)}<div className="fx-caption fx-show-sm">{dayTime(t.entry_time)}</div></td>
                    <td><DirectionChip direction={t.direction} /></td>
                    <td className="fx-hide-sm whitespace-nowrap fx-muted-2">{dayTime(t.entry_time)}</td>
                    <td className="fx-hide-sm"><Dash /></td>
                    <td><span className="fx-chip">Đang mở</span></td>
                    <td className="num fx-hide-sm">{money(t.notional, { sign: false })}</td>
                    <td className="num fx-hide-sm"><Dash /></td>
                    <td className="num"><Dash /></td>
                  </tr>
                ))}
                {d.trades.map((t) => (
                  <tr key={t.trade_uid}>
                    <td>{coinBase(t.symbol)}<div className="fx-caption fx-show-sm">{dayTime(t.exit_time)}</div></td>
                    <td><DirectionChip direction={t.direction} /></td>
                    <td className="fx-hide-sm whitespace-nowrap fx-muted-2">{dayTime(t.entry_time)}</td>
                    <td className="fx-hide-sm whitespace-nowrap fx-muted-2">{dayTime(t.exit_time)}</td>
                    <td className="fx-muted-2">{exitReasonLabel(exitCode(t.exit_reason))}</td>
                    <td className="num fx-hide-sm">{money(t.notional, { sign: false })}</td>
                    <td className="num fx-hide-sm">{money(t.costs, { sign: false })}</td>
                    <td className={`num ${toneClass(t.net)}`}>{money(t.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </Card>
  );
}

/* ---------- page ---------- */

export function PnlDashboard() {
  const [period, setPeriod] = useState<Period>("month");
  const [day, setDay] = useState(() => isoDay(new Date()));
  const [symbol, setSymbol] = useState("");
  const [scope, setScope] = useState<Scope>("current");
  const q = usePnl(period, day, symbol, scope);
  const ledger = q.data?.strategy;
  const coins = symbol ? [symbol] : COINS;

  const subtitle = [
    "Giao dịch giả lập · giờ UTC",
    scope === "current" && ledger ? `v${ledger.version} · ${strategyLong(ledger.name)}` : scope === "all" ? "tất cả chiến lược" : null,
    scope === "current" && ledger?.ledger_start ? `tính từ ${dayTime(ledger.ledger_start).split(" · ")[0]}/${ledger.ledger_start.slice(0, 4)}` : null,
    ledger ? `vốn ban đầu ${money(ledger.initial_equity, { sign: false, d: 0 })} USDT` : null,
  ].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader title="Báo cáo lời/lỗ" subtitle={subtitle} />
      <Filters period={period} setPeriod={setPeriod} day={day} setDay={setDay} scope={scope} setScope={setScope}
        symbol={symbol} setSymbol={setSymbol} version={ledger?.version} />
      <Totals q={q} />
      <div className="fx-grid-bottom">
        <OverTime q={q} />
        <Costs q={q} />
      </div>
      {coins.length > 1 ? (
        <div className="fx-grid-bottom">
          <CoinTable q={q} coins={coins} />
          <CoinBars q={q} coins={coins} />
        </div>
      ) : <CoinTable q={q} coins={coins} />}
      <Trades q={q} />
    </>
  );
}
