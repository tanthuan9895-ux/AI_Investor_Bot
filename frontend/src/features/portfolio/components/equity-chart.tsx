"use client";

import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART } from "@/lib/chart-theme";
import { dayTime, money, toneClass } from "@/lib/num";
import { chronological } from "@/lib/series";
import { Skeleton } from "@/components/ui/skeleton";
import { usePortfolioHistory, useTradingConfig } from "../hooks/use-portfolio";
import { rangeTicks } from "../model";
import { Card, Empty, Failed } from "./ui";

const AXIS = { fill: CHART.text, fontSize: 12 };

interface Point {
  t: string;
  equity: number;
  realized: number;
  open: number;
}

const shortDay = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

function EquityTip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="fx-tip num">
      <b>{money(d.equity, { sign: false })} USDT</b>
      Đã chốt <span className={toneClass(d.realized)}>{money(d.realized)}</span> · {d.open} vị thế mở
      <br />{dayTime(d.t)} UTC
    </div>
  );
}

/** Account equity over portfolio snapshots (backend values; oldest → newest). */
export function EquityChart() {
  const q = usePortfolioHistory();
  const cfg = useTradingConfig();
  const start = cfg.data?.paper_equity ?? null;

  const data: Point[] = useMemo(
    () => chronological(q.data?.snapshots, (s) => s.snapshot_at).map((s) => ({
      t: s.snapshot_at, equity: s.equity, realized: s.realized_pnl, open: s.open_positions,
    })),
    [q.data],
  );
  const vals = data.map((d) => d.equity).concat(start != null ? [start] : []);
  const ticks = vals.length ? rangeTicks(Math.min(...vals), Math.max(...vals)) : [];

  return (
    <Card className="flex flex-col" label="Vốn theo thời gian">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Vốn theo thời gian</h2>
        <span className="fx-caption">USDT · gồm cả lời/lỗ chưa chốt · giờ UTC</span>
      </div>
      {start != null && (
        <div className="fx-legend mt-2">
          <span><i />Vốn</span>
          <span><i className="dash" />Vốn ban đầu {money(start, { sign: false, d: 0 })}</span>
        </div>
      )}
      <div className="mt-4" style={{ height: 260 }}>
        {q.isLoading ? <Skeleton className="h-full w-full rounded-[18px]" /> :
          q.isError ? <Failed what="lịch sử vốn" retry={() => q.refetch()} /> :
          data.length === 0 ? (
            <Empty title="Chưa có lịch sử vốn"
              text="Biểu đồ sẽ hiện sau khi hệ thống ghi lại ảnh chụp danh mục đầu tiên." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" />
                <XAxis dataKey="t" tickFormatter={shortDay} tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} dy={8} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} ticks={ticks}
                  domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={(v: number) => money(v, { sign: false, d: 0 })} />
                {start != null && <ReferenceLine y={start} stroke={CHART.zero} strokeDasharray="4 4" />}
                <Tooltip cursor={{ stroke: CHART.crosshair, strokeDasharray: "3 4" }}
                  content={(p) => <EquityTip {...(p as object)} />} />
                <Line type="monotone" dataKey="equity" stroke="#f3f4f8" strokeWidth={2} dot={false}
                  activeDot={{ r: 6, fill: CHART.bg, stroke: "#f3f4f8", strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
      </div>
    </Card>
  );
}
