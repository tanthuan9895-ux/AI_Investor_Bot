"use client";

import { CHART } from "@/lib/chart-theme";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  COINS,
  COIN_COLOR,
  bucketLabel,
  coinLabel,
  cumulative,
  isoDay,
  money,
  periodLabel,
  shift,
  type PnlMetrics,
  type PnlSummary,
  type Scope,
  type Period,
} from "./model";

const PROFIT = "var(--profit)";
const LOSS = "var(--loss)";
const NET = "var(--text-primary)";
const GRID = CHART.grid;
const AXIS = { fontSize: 11, fill: "var(--text-muted)" };
const PERIOD_TABS: { value: Period; label: string }[] = [
  { value: "day", label: "Ngày" },
  { value: "month", label: "Tháng" },
  { value: "year", label: "Năm" },
];
const BUCKET_NAME = { hour: "giờ", day: "ngày", month: "tháng" } as const;

function usePnl(period: Period, day: string, symbol: string, scope: Scope) {
  return useQuery({
    queryKey: ["analytics", "pnl", period, day, symbol, scope],
    queryFn: () =>
      apiGet<PnlSummary>("/api/analytics/pnl", {
        period,
        day,
        scope,
        ...(symbol ? { symbol } : {}),
      }),
    refetchInterval: 60_000,
  });
}

/* ── small building blocks ─────────────────────────────── */

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="glass-panel p-5">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h2 className="text-[13px] font-medium text-[var(--text-primary)]">{title}</h2>
        {note && <span className="text-[11px] text-[var(--text-muted)]">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Tile({ label, value, tone, sub }: { label: string; value: string; tone?: "profit" | "loss"; sub?: string }) {
  return (
    <div className="glass-panel p-4">
      <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">{label}</div>
      <div
        className={cn(
          "mt-1 text-[22px] font-semibold font-mono tabular-nums",
          tone === "profit" && "text-[var(--profit)]",
          tone === "loss" && "text-[var(--loss)]",
          !tone && "text-[var(--text-primary)]",
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{sub}</div>}
    </div>
  );
}

function Swatch({ color, label, line }: { color: string; label: string; line?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
      <span
        className={line ? "inline-block h-[2px] w-3" : "inline-block size-2.5 rounded-sm"}
        style={{ background: color }}
      />
      {label}
    </span>
  );
}

function TipBox({ title, rows }: { title: string; rows: [string, string, string?][] }) {
  return (
    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[11px] shadow-lg">
      <div className="mb-1 text-[var(--text-muted)]">{title}</div>
      {rows.map(([k, v, color]) => (
        <div key={k} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            {color && <span className="inline-block size-2 rounded-sm" style={{ background: color }} />}
            {k}
          </span>
          <span className="font-mono text-[var(--text-primary)]">{v}</span>
        </div>
      ))}
    </div>
  );
}

const signTone = (x: number) => (x > 0 ? "profit" : x < 0 ? "loss" : undefined);
const toneClass = (x: number) =>
  x > 0 ? "text-[var(--profit)]" : x < 0 ? "text-[var(--loss)]" : "text-[var(--text-secondary)]";

/* ── charts ────────────────────────────────────────────── */

function PnlOverTime({ data }: { data: PnlSummary }) {
  const rows = data.series.map((b) => ({
    label: bucketLabel(b.bucket, data.granularity),
    profit: b.all.profit,
    loss: b.all.loss,
    net: b.all.net,
    trades: b.all.trades,
  }));
  return (
    <Panel title={`Lợi nhuận và lỗ theo ${BUCKET_NAME[data.granularity]}`} note="USDT, lệnh đã đóng">
      <div className="mb-2 flex gap-4">
        <Swatch color={PROFIT} label="Lợi nhuận (lệnh thắng)" />
        <Swatch color={LOSS} label="Lỗ (lệnh thua)" />
        <Swatch color={NET} label="Ròng" line />
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} stackOffset="sign" barCategoryGap="20%">
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} />
            <ReferenceLine y={0} stroke="var(--text-muted)" />
            <Tooltip
              cursor={{ fill: CHART.cursor }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TipBox
                    title={`${label} · ${payload[0].payload.trades} lệnh`}
                    rows={[
                      ["Lợi nhuận", money(payload[0].payload.profit, true), PROFIT],
                      ["Lỗ", money(payload[0].payload.loss, true), LOSS],
                      ["Ròng", money(payload[0].payload.net, true)],
                    ]}
                  />
                ) : null
              }
            />
            <Bar dataKey="profit" stackId="pl" fill={PROFIT} radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar dataKey="loss" stackId="pl" fill={LOSS} radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Line dataKey="net" stroke={NET} strokeWidth={2} dot={false} type="monotone" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function CumulativeByCoin({ data, coins }: { data: PnlSummary; coins: readonly string[] }) {
  const rows = useMemo(() => cumulative(data, coins), [data, coins]);
  const showAll = coins.length > 1;
  return (
    <Panel title="Lãi/lỗ ròng cộng dồn" note="USDT">
      <div className="mb-2 flex flex-wrap gap-4">
        {showAll && <Swatch color={NET} label="Tất cả" line />}
        {coins.map((c) => (
          <Swatch key={c} color={COIN_COLOR[c]} label={coinLabel(c)} line />
        ))}
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} />
            <ReferenceLine y={0} stroke="var(--text-muted)" />
            <Tooltip
              cursor={{ stroke: "var(--text-muted)", strokeDasharray: "3 3" }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TipBox
                    title={String(label)}
                    rows={payload.map((p) => [
                      p.dataKey === "ALL" ? "Tất cả" : coinLabel(String(p.dataKey)),
                      money(Number(p.value), true),
                      p.dataKey === "ALL" ? undefined : COIN_COLOR[String(p.dataKey)],
                    ])}
                  />
                ) : null
              }
            />
            {coins.map((c) => (
              <Line key={c} dataKey={c} stroke={COIN_COLOR[c]} strokeWidth={2} dot={false} type="monotone" />
            ))}
            {showAll && <Line dataKey="ALL" stroke={NET} strokeWidth={2.5} dot={false} type="monotone" />}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function ByCoinBars({ data, coins }: { data: PnlSummary; coins: readonly string[] }) {
  const rows = coins.map((c) => ({
    coin: coinLabel(c),
    profit: data.by_symbol[c]?.profit ?? 0,
    loss: data.by_symbol[c]?.loss ?? 0,
    net: data.by_symbol[c]?.net ?? 0,
    trades: data.by_symbol[c]?.trades ?? 0,
  }));
  return (
    <Panel title="Lợi nhuận và lỗ theo coin" note="USDT">
      <div className="mb-2 flex gap-4">
        <Swatch color={PROFIT} label="Lợi nhuận" />
        <Swatch color={LOSS} label="Lỗ" />
      </div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" stackOffset="sign" barCategoryGap="30%">
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="coin" tick={AXIS} tickLine={false} axisLine={false} width={40} />
            <ReferenceLine x={0} stroke="var(--text-muted)" />
            <Tooltip
              cursor={{ fill: CHART.cursor }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TipBox
                    title={`${payload[0].payload.coin} · ${payload[0].payload.trades} lệnh`}
                    rows={[
                      ["Lợi nhuận", money(payload[0].payload.profit, true), PROFIT],
                      ["Lỗ", money(payload[0].payload.loss, true), LOSS],
                      ["Ròng", money(payload[0].payload.net, true)],
                    ]}
                  />
                ) : null
              }
            />
            <Bar dataKey="profit" stackId="c" fill={PROFIT} radius={[0, 4, 4, 0]} maxBarSize={22} />
            <Bar dataKey="loss" stackId="c" fill={LOSS} radius={[0, 4, 4, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function CostsPanel({ m }: { m: PnlMetrics }) {
  const items = [
    { name: "Phí giao dịch", value: m.costs.fees },
    { name: "Spread", value: m.costs.spread },
    { name: "Trượt giá", value: m.costs.slippage },
    { name: "Tác động giá", value: m.costs.impact },
  ];
  const max = Math.max(...items.map((i) => i.value), 0.01);
  return (
    <Panel title="Chi phí" note="USDT">
      <div className="space-y-2.5">
        {items.map((i) => (
          <div key={i.name}>
            <div className="flex justify-between text-[12px]">
              <span className="text-[var(--text-secondary)]">{i.name}</span>
              <span className="font-mono text-[var(--text-primary)]">{money(i.value)}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-[var(--glass-bg)]">
              <div
                className="h-1.5 rounded-full bg-[var(--accent-violet)]"
                style={{ width: `${(i.value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
        <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 text-[12px]">
          <span className="font-medium text-[var(--text-primary)]">Tổng chi phí</span>
          <span className="font-mono font-medium text-[var(--text-primary)]">{money(m.costs.total)}</span>
        </div>
        <div className="flex justify-between text-[12px]">
          <span className="text-[var(--text-secondary)]">Funding (lệnh SHORT, + nhận / − trả)</span>
          <span className={cn("font-mono", toneClass(m.funding))}>{money(m.funding, true)}</span>
        </div>
        {m.trades > 0 && (
          <div className="flex justify-between text-[12px]">
            <span className="text-[var(--text-secondary)]">Chi phí trung bình mỗi lệnh</span>
            <span className="font-mono text-[var(--text-primary)]">{money(m.costs.total / m.trades)}</span>
          </div>
        )}
      </div>
    </Panel>
  );
}

/* ── tables ────────────────────────────────────────────── */

function SummaryTable({ data, coins }: { data: PnlSummary; coins: readonly string[] }) {
  const rows: [string, PnlMetrics][] = coins.map((c) => [coinLabel(c), data.by_symbol[c]]);
  if (coins.length > 1) rows.push(["Tất cả", data.totals]);
  return (
    <Panel title="Tổng hợp lời lỗ">
      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="text-left text-[11px] text-[var(--text-muted)]">
              {["Coin", "Lệnh", "Thắng / Thua", "Lợi nhuận", "Lỗ", "Chi phí", "Funding", "Ròng"].map((h, i) => (
                <th key={h} className={cn("pb-2 font-normal", i > 0 && "text-right")}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, m]) => (
              <tr
                key={name}
                className={cn(
                  "border-t border-[var(--border-subtle)]",
                  name === "Tất cả" && "font-medium",
                )}
              >
                <td className="py-2">
                  <span className="inline-flex items-center gap-2">
                    {name !== "Tất cả" && (
                      <span className="inline-block size-2 rounded-sm" style={{ background: COIN_COLOR[`${name}USDT`] }} />
                    )}
                    {name}
                  </span>
                </td>
                <td className="py-2 text-right font-mono">{m?.trades ?? 0}</td>
                <td className="py-2 text-right font-mono">
                  {m?.wins ?? 0} / {m?.losses ?? 0}
                  {m?.win_rate_pct != null && (
                    <span className="text-[var(--text-muted)]"> ({m.win_rate_pct}%)</span>
                  )}
                </td>
                <td className="py-2 text-right font-mono text-[var(--profit)]">{money(m?.profit ?? 0, true)}</td>
                <td className="py-2 text-right font-mono text-[var(--loss)]">{money(m?.loss ?? 0, true)}</td>
                <td className="py-2 text-right font-mono">{money(m?.costs.total ?? 0)}</td>
                <td className={cn("py-2 text-right font-mono", toneClass(m?.funding ?? 0))}>
                  {money(m?.funding ?? 0, true)}
                </td>
                <td className={cn("py-2 text-right font-mono", toneClass(m?.net ?? 0))}>
                  {money(m?.net ?? 0, true)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

const dt = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")} ${String(
    d.getUTCHours(),
  ).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

function TradesTable({ data }: { data: PnlSummary }) {
  return (
    <Panel
      title="Danh sách lệnh"
      note={`${data.open_positions.length} đang mở · ${data.trades.length} đã đóng trong kỳ`}
    >
      <div className="max-h-80 overflow-auto">
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 bg-[var(--bg-raised)]">
            <tr className="text-left text-[11px] text-[var(--text-muted)]">
              {["Coin", "Hướng", "Vào lệnh", "Đóng lệnh", "Kết quả", "Giá trị", "Chi phí", "Ròng"].map((h, i) => (
                <th key={h} className={cn("pb-2 font-normal", i >= 5 && "text-right")}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.open_positions.map((t) => (
              <tr key={t.trade_uid} className="border-t border-[var(--border-subtle)]">
                <td className="py-1.5">{coinLabel(t.symbol)}</td>
                <td className="py-1.5">{t.direction}</td>
                <td className="py-1.5 font-mono">{dt(t.entry_time)}</td>
                <td className="py-1.5 text-[var(--accent-blue)]">Đang mở</td>
                <td className="py-1.5 text-[var(--text-muted)]">—</td>
                <td className="py-1.5 text-right font-mono">{money(t.notional)}</td>
                <td className="py-1.5 text-right text-[var(--text-muted)]">—</td>
                <td className="py-1.5 text-right text-[var(--text-muted)]">—</td>
              </tr>
            ))}
            {data.trades.map((t) => (
              <tr key={t.trade_uid} className="border-t border-[var(--border-subtle)]">
                <td className="py-1.5">{coinLabel(t.symbol)}</td>
                <td className="py-1.5">{t.direction}</td>
                <td className="py-1.5 font-mono">{dt(t.entry_time)}</td>
                <td className="py-1.5 font-mono">{dt(t.exit_time)}</td>
                <td className="py-1.5">{t.exit_reason.replace("CLOSED_", "")}</td>
                <td className="py-1.5 text-right font-mono">{money(t.notional)}</td>
                <td className="py-1.5 text-right font-mono">{money(t.costs)}</td>
                <td className={cn("py-1.5 text-right font-mono", toneClass(t.net))}>{money(t.net, true)}</td>
              </tr>
            ))}
            {data.open_positions.length + data.trades.length === 0 && (
              <tr>
                <td colSpan={8} className="py-6 text-center text-[var(--text-muted)]">
                  Không có lệnh nào trong kỳ này.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ── page ──────────────────────────────────────────────── */

export function PnlDashboard() {
  const [period, setPeriod] = useState<Period>("month");
  const [day, setDay] = useState(() => isoDay(new Date()));
  const [symbol, setSymbol] = useState("");
  const [scope, setScope] = useState<Scope>("current");
  const { data, isLoading, isError, error, refetch } = usePnl(period, day, symbol, scope);
  const ledger = data?.strategy;
  const coins = symbol ? [symbol] : COINS;
  const today = isoDay(new Date());
  const atLatest = shift(day, period, 1) > today;

  return (
    <div className="flex flex-col gap-5">
      {/* header + filters in one row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold text-[var(--text-primary)]">Tổng quan giao dịch</h1>
          <p className="text-[12px] text-[var(--text-muted)]">
            Giao dịch giấy (tiền ảo) · giờ UTC
            {scope === "current" && ledger?.ledger_start
              ? ` · v${ledger.version} từ ${ledger.ledger_start.slice(0, 10)}, vốn đầu ${money(ledger.initial_equity)}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] p-0.5">
            {PERIOD_TABS.map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={cn(
                  "rounded-md px-3 py-1 text-[12px]",
                  period === p.value
                    ? "bg-[var(--accent-violet)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)]">
            <button aria-label="Kỳ trước" className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              onClick={() => setDay(shift(day, period, -1))}>
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-[110px] text-center text-[12px] font-medium text-[var(--text-primary)]">
              {periodLabel(day, period)}
            </span>
            <button aria-label="Kỳ sau" disabled={atLatest}
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
              onClick={() => setDay(shift(day, period, 1))}>
              <ChevronRight className="size-4" />
            </button>
          </div>
          <button onClick={() => setDay(today)}
            className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Hôm nay
          </button>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
            aria-label="Chọn chiến lược"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-2 py-1 text-[12px] text-[var(--text-primary)]"
          >
            <option value="current">Chiến lược hiện tại{ledger ? ` (v${ledger.version})` : ""}</option>
            <option value="all">Tất cả chiến lược</option>
          </select>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            aria-label="Chọn coin"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-2 py-1 text-[12px] text-[var(--text-primary)]"
          >
            <option value="">Tất cả coin</option>
            {COINS.map((c) => (
              <option key={c} value={c}>{coinLabel(c)}</option>
            ))}
          </select>
        </div>
      </div>

      {isError && <ErrorState title="Không tải được dữ liệu" message={error?.message} onRetry={() => refetch()} />}

      {isLoading && (
        <div className="grid gap-4 md:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Tile
              label="Lệnh đã đóng"
              value={String(data.totals.trades)}
              sub={`Thắng ${data.totals.wins} · Thua ${data.totals.losses} · Đang mở ${data.open_positions.length}`}
            />
            <Tile label="Lợi nhuận" value={money(data.totals.profit, true)} tone="profit"
              sub={`Từ ${data.totals.wins} lệnh thắng`} />
            <Tile label="Lỗ" value={money(data.totals.loss, true)} tone="loss"
              sub={`Từ ${data.totals.losses} lệnh thua`} />
            <Tile label="Chi phí" value={money(data.totals.costs.total)}
              sub={`Phí ${money(data.totals.costs.fees)} · Spread + trượt ${money(
                data.totals.costs.spread + data.totals.costs.slippage + data.totals.costs.impact)}`} />
            <Tile label="Lãi/lỗ ròng" value={money(data.totals.net, true)} tone={signTone(data.totals.net)}
              sub={data.totals.win_rate_pct != null ? `Tỉ lệ thắng ${data.totals.win_rate_pct}%` : "Chưa có lệnh đóng"} />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <PnlOverTime data={data} />
            <CumulativeByCoin data={data} coins={coins} />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              {coins.length > 1 ? <ByCoinBars data={data} coins={coins} /> : <SummaryTable data={data} coins={coins} />}
            </div>
            <CostsPanel m={data.totals} />
          </div>

          {coins.length > 1 && <SummaryTable data={data} coins={coins} />}
          <TradesTable data={data} />
        </>
      )}
    </div>
  );
}
