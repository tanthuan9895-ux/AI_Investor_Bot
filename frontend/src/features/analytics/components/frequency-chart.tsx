"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART } from "@/lib/chart-theme";
import { money, pct } from "@/lib/num";
import { coinBase } from "@/lib/trading-labels";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardHead, Dash, Empty, Failed } from "@/features/learning/components/ui";
import { Hint } from "./monthly-signal-metrics";
import type { TradingFrequency } from "@/types";
import { frequencyNote } from "../model";

const AXIS = { fill: "#80869c", fontSize: 12 };
const SIGNALS = "#80869c";
const TRADES = "#f3f4f8";

/** How often the strategy trades: signals vs trades per UTC month (GET /api/analytics/frequency). */
export function FrequencyChart({ data, loading, error, retry }: {
  data: TradingFrequency | undefined; loading: boolean; error: boolean; retry: () => void;
}) {
  const rows = (data?.monthly_breakdown ?? [])
    .slice()
    .sort((a, b) => a.year - b.year || a.month - b.month)
    .map((m) => ({
      label: `T${m.month}/${String(m.year).slice(2)}`,
      title: `Tháng ${m.month}/${m.year}`,
      complete: m.period_status !== "IN_PROGRESS",
      signals: m.signals_generated,
      opened: m.trades_opened,
      closed: m.trades_closed,
      rate: m.signal_to_execution_rate ?? null,
    }));
  const note = frequencyNote(data?.note_code);
  const monthsDesc = rows.slice().reverse();
  const symbols = Object.entries(data?.frequency_by_symbol ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const excluded = data?.months_excluded_before_first_activity ?? 0;

  const strip = [
    { label: "Lệnh trung bình / tháng", hint: "Số lệnh mở trung bình mỗi tháng hoạt động",
      value: data?.avg_trades_per_month == null ? "—" : money(data.avg_trades_per_month, { sign: false, d: 1 }) },
    { label: "Tổng số lệnh", hint: "Lệnh mở trong các tháng hoạt động", value: data ? String(data.total_trades) : "—" },
    { label: "Tháng hoạt động", hint: "Số tháng kể từ hoạt động đầu tiên của hệ thống (tối đa 12)",
      value: data ? String(data.months_analyzed) : "—" },
    { label: "Tháng không có lệnh", hint: "Tháng hoạt động nhưng không mở lệnh nào",
      value: data ? String(data.months_with_zero_trades) : "—" },
    { label: "Tín hiệu thành lệnh", hint: "Tỉ lệ tín hiệu được thực thi thành lệnh, toàn giai đoạn",
      value: pct(data?.signal_to_execution_rate) },
  ];

  return (
    <Card label="Tần suất giao dịch">
      <CardHead title="Tần suất giao dịch">
        <span className="fx-caption">12 tháng gần nhất · giờ UTC</span>
      </CardHead>
      {error ? <Failed what="tần suất giao dịch" retry={retry} /> : (
        <>
          <div className="fx-strip mt-4">
            {strip.map((it) => (
              <div key={it.label}>
                <div className="fx-metric-label">{it.label}<Hint text={it.hint} /></div>
                {loading ? <Skeleton className="mt-3 h-[30px] w-[70px]" /> : <div className="fx-metric-value num">{it.value}</div>}
                              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="fx-legend">
                  <span><i style={{ width: 10, height: 10, borderRadius: 3, background: SIGNALS }} />Tín hiệu đã tạo</span>
                  <span><i style={{ width: 10, height: 10, borderRadius: 3, background: TRADES }} />Lệnh đã mở</span>
                </div>
                <span className="fx-caption">Cột mờ: tháng đang diễn ra</span>
              </div>
              <div className="mt-3" style={{ height: 240 }}>
                {loading ? <Skeleton className="h-full w-full rounded-[18px]" /> :
                  rows.length === 0 ? <Empty title="Chưa có dữ liệu tần suất" text="Số liệu hiện sau tháng hoạt động đầu tiên của hệ thống." /> : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={4}>
                        <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" vertical={false} />
                        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={8} dy={8} />
                        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={36} />
                        <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const r = payload[0].payload as (typeof rows)[number];
                            return (
                              <div className="fx-tip num">
                                <b>{r.title}{!r.complete && " · đang diễn ra"}</b>
                                <div className="flex justify-between gap-4"><span>Tín hiệu đã tạo</span><span>{r.signals}</span></div>
                                <div className="flex justify-between gap-4"><span>Lệnh đã mở</span><span>{r.opened}</span></div>
                                <div className="flex justify-between gap-4"><span>Lệnh đã đóng</span><span>{r.closed}</span></div>
                                <div className="flex justify-between gap-4"><span>Tín hiệu thành lệnh</span><span>{pct(r.rate)}</span></div>
                              </div>
                            );
                          }} />
                        <Bar dataKey="signals" fill={SIGNALS} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false}>
                          {rows.map((r) => <Cell key={r.label} fillOpacity={r.complete ? 1 : 0.5} />)}
                        </Bar>
                        <Bar dataKey="opened" fill={TRADES} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false}>
                          {rows.map((r) => <Cell key={r.label} fillOpacity={r.complete ? 1 : 0.5} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
              </div>
            </div>

            <div className="space-y-6">
              <div>
              <div className="fx-label text-[14px]">Theo coin</div>
              {loading ? <Skeleton className="mt-3 h-[160px] w-full rounded-[18px]" /> :
                symbols.length === 0 ? <div className="mt-3"><Empty title="Chưa có lệnh theo coin" /></div> : (
                  <div className="overflow-x-auto" tabIndex={0}>
                    <table className="fx-table">
                      <thead><tr><th>Coin</th><th className="num">Tổng lệnh</th><th className="num">Trung bình / tháng</th></tr></thead>
                      <tbody>
                        {symbols.map(([s, f]) => (
                          <tr key={s}>
                            <td>{coinBase(s)}</td>
                            <td className="num">{f.total_trades}</td>
                            <td className="num">{f.avg_per_month == null ? <Dash /> : money(f.avg_per_month, { sign: false, d: 1 })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div>
                <div className="fx-label text-[14px]">Tín hiệu thành lệnh theo tháng</div>
                {loading ? <Skeleton className="mt-3 h-[120px] w-full rounded-[18px]" /> :
                  monthsDesc.length === 0 ? <div className="mt-3"><Empty title="Chưa có tháng hoạt động" /></div> : (
                    <div className="max-h-[220px] overflow-auto" tabIndex={0}>
                      <table className="fx-table">
                        <thead><tr><th>Tháng</th><th className="num">Tín hiệu</th><th className="num">Lệnh mở</th><th className="num">Tỉ lệ</th></tr></thead>
                        <tbody>
                          {monthsDesc.map((r) => (
                            <tr key={r.label}>
                              <td>{r.title}{!r.complete && <span className="fx-caption"> · đang diễn ra</span>}</td>
                              <td className="num">{r.signals}</td>
                              <td className="num">{r.opened}</td>
                              <td className="num">{r.rate == null ? <Dash /> : pct(r.rate)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
              </div>
            </div>
          </div>

          <p className="fx-caption mt-4 leading-relaxed">
            Tính từ hoạt động đầu tiên của hệ thống
            {excluded > 0 && <> ({excluded} tháng trước đó không tính vì hệ thống chưa chạy)</>}.
            {note && <> {note}</>}
          </p>
        </>
      )}
    </Card>
  );
}
