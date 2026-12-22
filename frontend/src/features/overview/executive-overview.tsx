"use client";

import { CHART } from "@/lib/chart-theme";
import Link from "next/link";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useSystemStatus } from "@/features/system/hooks/use-system";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { COINS, coinLabel } from "@/features/owner-dashboard/model";
import {
  RANGES,
  bucketText,
  pct,
  profitFactorText,
  sampleNote,
  shortDay,
  signClass,
  usdt,
  type Overview,
  type PnlSeries,
  type RangeKey,
} from "./model";

const PROFIT = "var(--profit)";
const LOSS = "var(--loss)";
const CUMULATIVE = "var(--accent-blue)";
const GRID = CHART.grid;
const AXIS = { fontSize: 11, fill: "var(--text-muted)" };

/* ── data ──────────────────────────────────────────────── */

function useSeries(range: RangeKey, symbol: string) {
  return useQuery({
    queryKey: ["overview", "series", range, symbol],
    queryFn: () =>
      apiGet<PnlSeries>("/api/analytics/pnl-series", {
        range,
        scope: "current",
        ...(symbol ? { symbol } : {}),
      }),
    refetchInterval: 60_000,
  });
}

/** KPIs over the same window as the chart (the chart's start day, or everything). */
function useOverview(range: RangeKey, symbol: string, start: string | undefined) {
  return useQuery({
    queryKey: ["overview", "kpis", range, symbol, start],
    enabled: range === "all" || !!start,
    queryFn: () =>
      apiGet<Overview>("/api/analytics/overview", {
        scope: "current",
        ...(range !== "all" && start ? { start: start.slice(0, 10) } : {}),
        ...(symbol ? { symbol } : {}),
      }),
    refetchInterval: 60_000,
  });
}

export { useSystemStatus };

/* ── building blocks ───────────────────────────────────── */

function Hint({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<button type="button" aria-label={text} className="text-[var(--text-muted)] hover:text-[var(--text-secondary)]" />}
      >
        <Info className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-[260px] bg-[var(--bg-elevated)] text-[12px] leading-snug text-[var(--text-primary)] border border-[var(--border-subtle)]">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

function Kpi({
  label,
  hint,
  value,
  valueClass,
  sub,
  warn,
}: {
  label: string;
  hint: string;
  value: string;
  valueClass?: string;
  sub?: string | null;
  warn?: string | null;
}) {
  return (
    <div className="glass-panel flex flex-col gap-1 p-4">
      <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
        {label}
        <Hint text={hint} />
      </div>
      <div className={cn("text-[22px] font-semibold tabular-nums", valueClass ?? "text-[var(--text-primary)]")}>
        {value}
      </div>
      {sub && <div className="text-[12px] text-[var(--text-muted)]">{sub}</div>}
      {warn && <div className="text-[11px] text-[var(--caution)]">{warn}</div>}
    </div>
  );
}

function NetPnlHero({ ov, series, rangeLabel }: { ov: Overview; series: PnlSeries; rangeLabel: string }) {
  const p = ov.performance;
  const prev = series.previous;
  return (
    <div className="glass-panel flex flex-col gap-2 p-5 sm:col-span-2 lg:col-span-2">
      <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
        Lời / lỗ ròng · {rangeLabel}
        <Hint text="Tổng lời trừ lỗ của các lệnh ĐÃ ĐÓNG trong khoảng thời gian, sau khi trừ mọi chi phí mô phỏng (phí, chênh lệch giá, trượt giá, funding). Lệnh đang mở không tính." />
      </div>
      <div className={cn("text-[36px] font-semibold leading-none tabular-nums", signClass(p.net_pnl))}>
        {p.net_pnl === null ? "—" : `${usdt(p.net_pnl, true)} USDT`}
      </div>
      <div className="text-[13px] text-[var(--text-secondary)]">
        {p.net_pnl === null
          ? "Chưa có lệnh nào đóng trong khoảng này"
          : `${pct(p.net_return_pct, 2, true)} so với vốn đầu kỳ ${usdt(p.starting_equity)} USDT`}
      </div>
      <div className="mt-auto text-[12px] text-[var(--text-muted)]">
        {prev
          ? `Kỳ trước cùng độ dài: ${prev.trades ? `${usdt(prev.net, true)} USDT (${prev.trades} lệnh)` : "không có lệnh đóng"}`
          : "Không có kỳ trước để so sánh (chiến lược mới bắt đầu)"}
      </div>
    </div>
  );
}

/* ── chart ─────────────────────────────────────────────── */

function ProfitChart({ series }: { series: PnlSeries }) {
  const rows = series.series.map((b) => ({
    label: series.bucket === "month" ? bucketText(b.bucket, "month") : shortDay(b.bucket),
    full: bucketText(b.bucket, series.bucket),
    net: b.net ?? 0,
    cumulative: b.cumulative,
    trades: b.trades,
    complete: b.complete,
  }));
  const unit = series.bucket === "day" ? "ngày" : series.bucket === "week" ? "tuần" : "tháng";
  const empty = series.totals.trades === 0;
  type Row = (typeof rows)[number];
  const tipBody = (r: Row) => (
    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px] shadow-lg">
      <div className="mb-1 text-[var(--text-muted)]">
        {r.full}
        {!r.complete && " · chưa kết thúc"}
      </div>
      <div className="flex justify-between gap-6">
        <span className="text-[var(--text-secondary)]">Ròng trong {unit}</span>
        <span className={cn("tabular-nums", signClass(r.net))}>{usdt(r.net, true)}</span>
      </div>
      <div className="flex justify-between gap-6">
        <span className="text-[var(--text-secondary)]">Cộng dồn</span>
        <span className="tabular-nums text-[var(--text-primary)]">{usdt(r.cumulative, true)}</span>
      </div>
      <div className="flex justify-between gap-6">
        <span className="text-[var(--text-secondary)]">Lệnh đóng</span>
        <span className="tabular-nums text-[var(--text-primary)]">{r.trades}</span>
      </div>
    </div>
  );

  return (
    <section className="glass-panel p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-medium text-[var(--text-primary)]">Lợi nhuận ròng theo thời gian</h2>
        <span className="text-[12px] text-[var(--text-muted)]">USDT · lệnh đã đóng · ngày theo giờ UTC</span>
      </div>
      {empty ? (
        <div className="flex h-[260px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--border-subtle)] text-center">
          <div className="text-[14px] text-[var(--text-secondary)]">Chưa có lệnh nào đóng trong khoảng này</div>
          <div className="max-w-md text-[12px] text-[var(--text-muted)]">
            Biểu đồ sẽ hiện khi chiến lược đóng lệnh đầu tiên. Lệnh đang mở không được tính vào lời/lỗ.
          </div>
        </div>
      ) : (
        <>
          <div className="mb-1 flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
            <span className="inline-block h-[2px] w-4" style={{ background: CUMULATIVE }} />
            Cộng dồn từ đầu khoảng
          </div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" hide />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} />
                <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.5} />
                <ChartTooltip content={({ active, payload }) => (active && payload?.length ? tipBody(payload[0].payload as Row) : null)} cursor={{ stroke: "var(--text-muted)", strokeDasharray: "3 3" }} />
                <Line dataKey="cumulative" stroke={CUMULATIVE} strokeWidth={2} dot={false} type="monotone" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mb-1 mt-4 flex items-center gap-3 text-[12px] text-[var(--text-secondary)]">
            Ròng từng {unit}
            <span className="inline-flex items-center gap-1"><span className="inline-block size-2.5 rounded-sm" style={{ background: PROFIT }} />lời</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block size-2.5 rounded-sm" style={{ background: LOSS }} />lỗ</span>
            <span className="text-[var(--text-muted)]">· cột mờ = {unit} chưa kết thúc</span>
          </div>
          <div className="h-[120px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} />
                <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.5} />
                <ChartTooltip content={({ active, payload }) => (active && payload?.length ? tipBody(payload[0].payload as Row) : null)} cursor={{ fill: CHART.cursor }} />
                <Bar dataKey="net" radius={[4, 4, 4, 4]} maxBarSize={24}>
                  {rows.map((r) => (
                    <Cell key={r.full} fill={r.net >= 0 ? PROFIT : LOSS} fillOpacity={r.complete ? 1 : 0.45} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}

/* ── page ──────────────────────────────────────────────── */

export function ExecutiveOverview() {
  const [range, setRange] = useState<RangeKey>("30d");
  const [symbol, setSymbol] = useState("");
  const series = useSeries(range, symbol);
  const ov = useOverview(range, symbol, series.data?.start);
  const status = useSystemStatus();
  const rangeLabel = RANGES.find((r) => r.value === range)?.label ?? "";
  const strat = status.data?.strategy;
  const p = ov.data?.performance;
  const pf = p ? profitFactorText(p) : null;
  const sample = p ? sampleNote(p.closed_trades) : null;
  const error = series.error ?? ov.error;

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold text-[var(--text-primary)]">Tổng quan</h1>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              {strat
                ? `Chiến lược v${strat.version} · ${strat.name}${strat.ledger_start ? ` · tính từ ${shortDay(strat.ledger_start)}/${new Date(strat.ledger_start).getUTCFullYear()}` : ""}`
                : "Chiến lược đang chạy"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] p-0.5" role="tablist" aria-label="Khoảng thời gian">
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  role="tab"
                  aria-selected={range === r.value}
                  onClick={() => setRange(r.value)}
                  className={cn(
                    "rounded-md px-3 py-1 text-[13px]",
                    range === r.value
                      ? "bg-[var(--accent-violet)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              aria-label="Chọn coin"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-2 py-1.5 text-[13px] text-[var(--text-primary)]"
            >
              <option value="">Tất cả coin</option>
              {COINS.map((c) => (
                <option key={c} value={c}>{coinLabel(c)}</option>
              ))}
            </select>
          </div>
        </div>

        {error && <ErrorState title="Không tải được dữ liệu" message={error.message} onRetry={() => { series.refetch(); ov.refetch(); }} />}

        {(!series.data || !ov.data) && !error ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
            <Skeleton className="h-36 sm:col-span-2" />
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-36" />)}
          </div>
        ) : null}

        {series.data && ov.data && p && pf && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
              <NetPnlHero ov={ov.data} series={series.data} rangeLabel={rangeLabel} />
              <Kpi
                label="Lệnh đã đóng"
                hint="Số lệnh đã đóng trong khoảng thời gian. Tín hiệu chưa thành lệnh không được tính; lệnh đang mở được ghi riêng."
                value={String(p.closed_trades)}
                sub={`Thắng ${p.wins} · Thua ${p.losses} · Đang mở ${ov.data.open_positions_excluded}`}
              />
              <Kpi
                label="Tỉ lệ thắng"
                hint="Phần trăm lệnh đã đóng có lời ròng (sau chi phí). Với ít lệnh, con số này chưa nói lên điều gì."
                value={pct(p.win_rate_pct)}
                warn={sample}
              />
              <Kpi
                label="Profit Factor"
                hint="Tổng tiền lời của lệnh thắng chia cho tổng tiền lỗ của lệnh thua. Trên 1 là có lời; chưa tính được khi chưa có lệnh thua."
                value={pf.value}
                sub={pf.note}
                warn={pf.note ? null : sample}
              />
              <Kpi
                label="Sụt giảm lớn nhất"
                hint="Mức giảm lớn nhất của vốn (tính trên lệnh đã đóng) so với đỉnh trước đó, trong khoảng thời gian."
                value={p.max_drawdown_pct === null ? "—" : `-${pct(p.max_drawdown_pct, 2)}`}
                valueClass={p.max_drawdown_pct ? "text-[var(--loss)]" : undefined}
                sub={p.max_drawdown_pct === null ? "Chưa có lệnh đóng" : null}
              />
              <Kpi
                label="Chi phí giao dịch"
                hint="Phí sàn + chênh lệch mua/bán + trượt giá + tác động giá, mô phỏng cho các lệnh đã đóng. Đã được trừ trong lời/lỗ ròng."
                value={ov.data.costs.total_costs === null ? "—" : `${usdt(ov.data.costs.total_costs)}`}
                sub={
                  ov.data.costs.avg_cost_per_trade === null
                    ? "Chưa có lệnh đóng"
                    : `TB ${usdt(ov.data.costs.avg_cost_per_trade)} USDT / lệnh`
                }
              />
            </div>

            <ProfitChart series={series.data} />
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
              <Link href="/performance" className="text-brand hover:underline">Xem báo cáo lời/lỗ chi tiết →</Link>
              <Link href="/analytics" className="text-brand hover:underline">Phân tích theo tháng →</Link>
            </div>
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
