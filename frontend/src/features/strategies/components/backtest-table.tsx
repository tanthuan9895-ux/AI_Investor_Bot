"use client";

import { Fragment, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money, pct, rMultiple, toneClass } from "@/lib/num";
import { pairLabel } from "@/lib/trading-labels";
import { StatusBadge } from "@/components/common/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { BacktestRunWithCosts } from "../api/strategy-api";
import { useBacktests } from "../hooks/use-strategies";
import { intrabarLabel, scenarioLabel, splitLabel } from "../lib/labels";
import { Card, Empty, Failed } from "./fx-bits";

const S = ICON_STROKE;
/** Below this many trades a backtest result is too small to judge. */
export const MIN_BACKTEST_SAMPLE = 30;

const date = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
};

const Dash = () => <span className="fx-muted">—</span>;

function Detail({ bt }: { bt: BacktestRunWithCosts }) {
  const items: [string, React.ReactNode][] = [
    ["Lời/lỗ gộp (trước phí)", bt.gross_pnl == null ? "—" : <span className={toneClass(bt.gross_pnl)}>{money(bt.gross_pnl)} USDT</span>],
    ["Tổng chi phí", bt.total_costs == null ? "—" : `${money(bt.total_costs, { sign: false })} USDT`],
    ["Trong đó phí sàn", bt.total_fees == null ? "—" : `${money(bt.total_fees, { sign: false })} USDT`],
    ["Lợi nhuận ròng trên vốn", bt.net_return_pct == null ? "—" : <span className={toneClass(bt.net_return_pct)}>{pct(bt.net_return_pct, { sign: true, d: 2 })}</span>],
    ["Kịch bản chi phí", scenarioLabel(bt.cost_scenario)],
    ["Giả định trong nến", intrabarLabel(bt.intrabar_assumption)],
    ["Hoàn tất lúc (UTC)", bt.completed_at ? dayTime(bt.completed_at) : "Đang chạy"],
    ["Trạng thái", <StatusBadge key="s" status={bt.status} size="sm" />],
  ];
  return (
    <div className="grid gap-x-8 rounded-[18px] px-5 py-2 sm:grid-cols-2" style={{ background: "var(--fx-card-2)" }}>
      {items.map(([k, v]) => (
        <div key={k} className="fx-kv" style={{ borderTop: "1px solid var(--fx-line)" }}>
          <span>{k}</span><span className="num text-right">{v}</span>
        </div>
      ))}
    </div>
  );
}

function Row({ bt }: { bt: BacktestRunWithCosts }) {
  const [open, setOpen] = useState(false);
  const small = bt.total_trades < MIN_BACKTEST_SAMPLE;
  const none = bt.total_trades === 0;
  return (
    <Fragment>
      <tr className="cursor-pointer" onClick={() => setOpen((o) => !o)}>
        <td>
          <button type="button" className="flex items-center gap-2 text-left" aria-expanded={open}
            aria-label={`${open ? "Thu gọn" : "Xem chi tiết"} backtest #${bt.id}`} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
            {open ? <ChevronDown size={14} strokeWidth={S} className="fx-muted" /> : <ChevronRight size={14} strokeWidth={S} className="fx-muted" />}
            <span>
              <span className="block">{pairLabel(bt.symbol)}</span>
              <span className="fx-caption num">#{bt.id} · v{bt.strategy_version}</span>
            </span>
          </button>
        </td>
        <td>
          <div>{splitLabel(bt.data_split)}</div>
          <div className="fx-caption num">{date(bt.start_date)} – {date(bt.end_date)}</div>
        </td>
        <td className="num">
          {bt.total_trades}
          {small && <div className="fx-caption c-warn inline-flex items-center gap-1"><AlertTriangle size={11} strokeWidth={S} />dưới {MIN_BACKTEST_SAMPLE}</div>}
        </td>
        <td className="num fx-hide-sm">{none || bt.win_rate == null ? <Dash /> : pct(bt.win_rate)}</td>
        <td className="num">{none || bt.profit_factor == null ? <Dash /> : money(bt.profit_factor, { sign: false })}</td>
        <td className={`num fx-hide-sm ${toneClass(bt.expectancy_r)}`}>{none || bt.expectancy_r == null ? <Dash /> : rMultiple(bt.expectancy_r, true)}</td>
        <td className={`num ${toneClass(bt.net_pnl)}`}>{none || bt.net_pnl == null ? <Dash /> : money(bt.net_pnl)}</td>
        <td className="num fx-hide-sm">{bt.max_drawdown_pct == null || none ? <Dash /> : <span className="c-loss">{pct(-Math.abs(bt.max_drawdown_pct), { sign: true })}</span>}</td>
        <td className="fx-hide-sm"><StatusBadge status={bt.status} size="sm" /></td>
        <td className="fx-hide-sm fx-muted-2 num">{dayTime(bt.started_at)}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={10} style={{ borderTop: 0, paddingTop: 0 }}><Detail bt={bt} /></td>
        </tr>
      )}
    </Fragment>
  );
}

interface BacktestTableProps {
  strategyVersion?: number;
  limit?: number;
}

export function BacktestTable({ strategyVersion, limit = 20 }: BacktestTableProps) {
  const [max, setMax] = useState(limit);
  const [split, setSplit] = useState<string>("ALL");
  const { data, isLoading, isError, error, refetch, isFetching } = useBacktests(strategyVersion, max);
  const all = useMemo(() => data?.backtests ?? [], [data]);
  const splits = useMemo(() => Array.from(new Set(all.map((b) => b.data_split))), [all]);
  const rows = split === "ALL" ? all : all.filter((b) => b.data_split === split);

  return (
    <Card label="Kết quả backtest">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Kết quả backtest</h2>
        {splits.length > 1 && (
          <div className="fx-seg sm" role="tablist" aria-label="Lọc theo phần dữ liệu">
            {["ALL", ...splits].map((s) => (
              <button key={s} type="button" role="tab" aria-selected={split === s} data-active={split === s}
                onClick={() => setSplit(s)}>{s === "ALL" ? "Tất cả" : splitLabel(s)}</button>
            ))}
          </div>
        )}
      </div>
      <div className="fx-caption mt-2">
        Mô phỏng trên dữ liệu quá khứ · lời/lỗ ròng đã trừ phí và trượt giá · USDT · giờ UTC · bấm một dòng để xem chi phí.
        Dưới {MIN_BACKTEST_SAMPLE} lệnh thì kết quả chưa đủ tin cậy.
      </div>

      {isLoading ? <div className="mt-4 space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[48px] w-full rounded-[12px]" />)}</div> :
        isError ? <Failed what="kết quả backtest" message={error instanceof Error ? error.message : undefined} retry={() => refetch()} /> :
        all.length === 0 ? (
          <div className="mt-4"><Empty title="Chưa có backtest nào" text="Chạy backtest ở trên để xem kết quả mô phỏng trên dữ liệu quá khứ tại đây." /></div>
        ) : (
          <>
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="fx-table">
                <thead>
                  <tr>
                    <th>Cặp · lần chạy</th><th>Phần dữ liệu · giai đoạn</th><th className="num">Lệnh</th>
                    <th className="num fx-hide-sm">Tỉ lệ thắng</th><th className="num">Profit Factor</th>
                    <th className="num fx-hide-sm">Kỳ vọng mỗi lệnh</th><th className="num">Lời/lỗ ròng</th>
                    <th className="num fx-hide-sm">Sụt giảm lớn nhất</th><th className="fx-hide-sm">Trạng thái</th>
                    <th className="fx-hide-sm">Chạy lúc (UTC)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr><td colSpan={10} className="fx-muted" style={{ padding: "28px 0", textAlign: "center" }}>Không có backtest nào ở phần dữ liệu này</td></tr>
                  )}
                  {rows.map((bt) => <Row key={bt.id} bt={bt} />)}
                </tbody>
              </table>
            </div>
            {all.length >= max && max < 100 && (
              <div className="mt-4 flex justify-center">
                <button type="button" className="fx-select" disabled={isFetching} onClick={() => setMax(Math.min(100, max + 30))}>
                  {isFetching ? "Đang tải…" : "Xem thêm"}
                </button>
              </div>
            )}
          </>
        )}
    </Card>
  );
}
