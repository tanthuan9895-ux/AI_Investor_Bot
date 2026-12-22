"use client";

import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Info } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { CHART } from "@/lib/chart-theme";
import { money, pct, rMultiple, toneClass } from "@/lib/num";
import { chronological } from "@/lib/series";
import { Skeleton } from "@/components/ui/skeleton";
import type { ForwardPaperSnapshot } from "@/types";
import { useForwardPaper, useGateReports, useStrategyConfig } from "../hooks/use-strategies";
import { regimeLabel, thresholdsFromCriteria } from "../lib/labels";
import { Card, Empty, Failed, niceTicks } from "./fx-bits";

const S = ICON_STROKE;
const AXIS = { fill: "#80869c", fontSize: 12 };
const PRIMARY = "#f3f4f8";
const BASELINE = "#80869c";

const day = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

function EquityTip({ active, payload }: { active?: boolean; payload?: { payload: ForwardPaperSnapshot }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="fx-tip num">
      <b>{money(d.equity, { sign: false })} USDT</b>
      {day(d.date)} · ngày thứ {d.days_running}{d.strategy_version != null && <> · v{d.strategy_version}</>}<br />
      {d.total_trades > 0
        ? <>Lời/lỗ ròng <span className={toneClass(d.net_pnl)}>{money(d.net_pnl)}</span> · {d.total_trades} lệnh</>
        : "Chưa có lệnh đóng"}
    </div>
  );
}

interface ForwardPaperChartProps {
  strategyVersion?: number;
  limit?: number;
}

/** Forward paper trial of the running strategy: daily virtual equity vs the starting balance. */
export function ForwardPaperChart({ strategyVersion, limit = 90 }: ForwardPaperChartProps) {
  const q = useForwardPaper(strategyVersion, limit);
  const cfg = useStrategyConfig();
  const gate = thresholdsFromCriteria(useGateReports(10).data?.reports[0]?.criteria);
  // API returns newest first; charts and "latest" need chronological order.
  const snaps = useMemo(() => chronological(q.data?.snapshots, (s) => s.date), [q.data]);
  const last = snaps.length ? snaps[snaps.length - 1] : null;
  const start = cfg.data?.paper_equity ?? null;
  const equities = snaps.map((s) => s.equity).filter((v): v is number => v != null);
  const ticks = niceTicks(start != null ? [...equities, start] : equities, 4, false);
  const regimes = useMemo(() => Array.from(new Set(snaps.flatMap((s) => s.regimes))), [snaps]);
  const hasTrades = !!last && last.total_trades > 0;

  const stats = last ? [
    { label: "Số ngày chạy thử", value: `${last.days_running}`, sub: `Cần tối thiểu ${gate.minForwardDays} ngày` },
    { label: "Lệnh đã đóng", value: String(last.total_trades), sub: `Cần ${gate.minTrades} lệnh để đánh giá` },
    { label: "Lời/lỗ ròng", value: hasTrades ? money(last.net_pnl) : "—", cls: hasTrades ? toneClass(last.net_pnl) : "",
      sub: hasTrades ? "USDT · sau phí" : "Chưa có lệnh đóng" },
    { label: "Tỉ lệ thắng", value: pct(last.win_rate), sub: last.win_rate == null ? "Chưa có lệnh đóng" : "Lệnh đã đóng" },
    { label: "Kỳ vọng mỗi lệnh", value: rMultiple(last.expectancy_r, true), cls: toneClass(last.expectancy_r),
      sub: last.expectancy_r == null ? "Chưa có lệnh đóng" : `Profit Factor ${money(last.profit_factor, { sign: false })}` },
    { label: "Sụt giảm lớn nhất", value: last.max_drawdown_pct == null ? "—" : pct(-Math.abs(last.max_drawdown_pct), { sign: true, d: 2 }),
      cls: last.max_drawdown_pct ? "c-loss" : "", sub: "Từ đỉnh vốn ảo xuống đáy" },
  ] : [];

  return (
    <Card className="flex flex-col" label="Chạy thử PAPER">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Chạy thử PAPER</h2>
        <div className="fx-legend">
          <span><i />Vốn ảo</span>
          <span><i className="dash" />Vốn ban đầu</span>
        </div>
      </div>
      <div className="fx-caption mt-2">
        Kết quả thật của chiến lược đang chạy trên dữ liệu mới, bằng tiền ảo — không phải mô phỏng quá khứ
        {last?.strategy_version != null && <> · phiên bản v{last.strategy_version}</>} · USDT · giờ UTC
      </div>

      {q.isLoading ? <Skeleton className="mt-4 h-[260px] w-full rounded-[18px]" /> :
        q.isError ? <Failed what="dữ liệu chạy thử" retry={() => q.refetch()} /> :
        !last ? (
          <div className="mt-4"><Empty title="Chưa có dữ liệu chạy thử"
            text="Hệ thống ghi lại vốn ảo mỗi ngày khi chiến lược chạy. Biểu đồ sẽ hiện sau lần ghi đầu tiên." /></div>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
              {stats.map((s) => (
                <div key={s.label}>
                  <div className="fx-metric-label">{s.label}</div>
                  <div className={`mt-1.5 text-[22px] num ${s.cls ?? ""}`}>{s.value}</div>
                  <div className="fx-metric-sub">{s.sub}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 min-h-[240px] flex-1" style={{ height: 240 }}>
              {snaps.length < 2 ? (
                <Empty title="Cần ít nhất hai lần ghi để vẽ đường vốn" text="Lần ghi tiếp theo diễn ra theo lịch hằng ngày." />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={snaps} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" />
                    <XAxis dataKey="date" tickFormatter={day} tick={AXIS} tickLine={false} axisLine={false} minTickGap={28} dy={8} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} ticks={ticks}
                      domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={(v: number) => money(v, { sign: false, d: 0 })} />
                    {start != null && <ReferenceLine y={start} stroke={BASELINE} strokeWidth={1.5} strokeDasharray="5 5" />}
                    <Tooltip cursor={{ stroke: "rgba(255,255,255,0.55)", strokeDasharray: "3 4" }}
                      content={(p) => <EquityTip {...(p as object)} />} />
                    <Line type="monotone" dataKey="equity" stroke={PRIMARY} strokeWidth={2} dot={false} connectNulls
                      activeDot={{ r: 6, fill: "#07080e", stroke: PRIMARY, strokeWidth: 2 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 fx-caption">
              <Info size={12} strokeWidth={S} />
              Trạng thái thị trường đã gặp: {regimes.length ? regimes.map(regimeLabel).join(", ") : "chưa có (cần lệnh đóng)"}
              {last.current_regime && <> · Hiện tại: {regimeLabel(last.current_regime)}</>}
              {last.uptime_pct != null && <> · Thời gian hoạt động {pct(last.uptime_pct, { d: 0 })}</>}
              {last.data_gaps > 0 && <> · {last.data_gaps} khoảng trống dữ liệu</>}
            </div>
          </>
        )}
    </Card>
  );
}
