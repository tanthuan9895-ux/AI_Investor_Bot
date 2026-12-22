"use client";

import { DirectionChip } from "@/components/common/direction-chip";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, ArrowUpDown } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money, price, rMultiple, toneClass } from "@/lib/num";
import { coinBase, directionLabel, exitReasonLabel } from "@/lib/trading-labels";
import { Skeleton } from "@/components/ui/skeleton";
import { useClosedTrades } from "../hooks/use-portfolio";
import {
  MIN_SAMPLE, closedAt, coinsOf, filterTrades, holdTime, type DirFilter, type ResultFilter,
} from "../model";
import { Card, CoinCell, Dash, Empty, Failed } from "./ui";

const S = ICON_STROKE;
const PAGE = 50;

type SortField = "closed" | "net_pnl";
type SortDir = "asc" | "desc";

function Seg<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="fx-seg sm" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} data-active={value === o.value}
          onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Closed paper trades with coin / direction / result filters (filters applied on the loaded list). */
export function ClosedTradesTable({ limit = 200 }: { limit?: number }) {
  const q = useClosedTrades(limit);
  const [coin, setCoin] = useState("all");
  const [dir, setDir] = useState<DirFilter>("all");
  const [result, setResult] = useState<ResultFilter>("all");
  const [sortField, setSortField] = useState<SortField>("closed");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [shown, setShown] = useState(PAGE);

  const all = useMemo(() => q.data?.pages.flatMap((p) => p.trades) ?? [], [q.data]);
  const total = q.data?.pages[0]?.total ?? null;
  const coins = useMemo(() => coinsOf(all), [all]);

  const trades = useMemo(() => {
    const list = filterTrades(all, { coin, dir, result });
    const k = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortField === "closed") return k * (closedAt(a) - closedAt(b));
      // Missing PnL always sorts last, it is not treated as 0.
      if (a.net_pnl == null) return b.net_pnl == null ? 0 : 1;
      if (b.net_pnl == null) return -1;
      return k * (a.net_pnl - b.net_pnl);
    });
  }, [all, coin, dir, result, sortField, sortDir]);

  const filtered = coin !== "all" || dir !== "all" || result !== "all";
  const reset = () => { setCoin("all"); setDir("all"); setResult("all"); setShown(PAGE); };
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setShown(PAGE); };

  function toggleSort(field: SortField) {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("desc"); }
  }

  function SortHead({ field, children, className = "" }: { field: SortField; children: string; className?: string }) {
    const active = sortField === field;
    const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className={className} aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" onClick={() => toggleSort(field)}
          className={`inline-flex items-center gap-1 hover:text-[var(--fx-fg)] ${active ? "fx-muted-2" : ""}`}>
          {children}<Icon size={12} strokeWidth={S} />
        </button>
      </th>
    );
  }

  return (
    <Card label="Lệnh đã đóng">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Lệnh đã đóng</h2>
        <span className="fx-caption">
          {q.data ? `${trades.length}${filtered ? ` / ${all.length}` : ""} lệnh · ` : ""}USDT · sau phí · giờ UTC
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Seg label="Lọc theo coin" value={coin} onChange={pick(setCoin)}
          options={[{ value: "all", label: "Tất cả coin" }, ...coins.map((s) => ({ value: s, label: coinBase(s) }))]} />
        <Seg label="Lọc theo hướng" value={dir} onChange={pick(setDir)}
          options={[{ value: "all", label: "Mọi hướng" }, { value: "LONG", label: "Long" }, { value: "SHORT", label: "Short giả định" }]} />
        <Seg label="Lọc theo kết quả" value={result} onChange={pick(setResult)}
          options={[{ value: "all", label: "Mọi kết quả" }, { value: "win", label: "Thắng" }, { value: "loss", label: "Thua" }]} />
      </div>

      {q.data && all.length > 0 && all.length < MIN_SAMPLE && (
        <div className="mt-3 inline-flex items-center gap-1.5 text-[12px] c-warn">
          <AlertTriangle size={13} strokeWidth={S} />
          Mới có {all.length} lệnh đã đóng — chưa đủ {MIN_SAMPLE} lệnh để rút ra kết luận về chiến lược.
        </div>
      )}

      {q.isLoading ? (
        <div className="mt-4 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[52px] w-full rounded-[12px]" />)}</div>
      ) : q.isError ? (
        <Failed what="lịch sử lệnh" retry={() => q.refetch()} />
      ) : all.length === 0 ? (
        <div className="mt-4">
          <Empty title="Chưa có lệnh nào đóng"
            text="Khi một lệnh giả lập chạm chốt lời, dừng lỗ, hết thời gian giữ hoặc được đóng tay, nó sẽ hiện ở đây cùng lời/lỗ sau phí." />
        </div>
      ) : trades.length === 0 ? (
        <div className="mt-4">
          <Empty title="Không có lệnh nào khớp bộ lọc" text="Thử bỏ bớt điều kiện lọc.">
            <button type="button" className="fx-select mt-2" onClick={reset}>Bỏ lọc</button>
          </Empty>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <SortHead field="closed">Thời gian đóng</SortHead>
                  <th>Coin</th>
                  <th className="fx-hide-sm">Hướng</th>
                  <th className="num fx-hide-sm">Giá vào → giá ra</th>
                  <th className="fx-hide-sm">Lý do đóng</th>
                  <th className="num">R thực tế</th>
                  <SortHead field="net_pnl" className="num">Lời/lỗ ròng</SortHead>
                  <th className="num fx-hide-sm">Thời gian giữ</th>
                  <th><span className="sr-only">Xem lại</span></th>
                </tr>
              </thead>
              <tbody>
                {trades.slice(0, shown).map((t) => (
                  <tr key={t.trade_uid}>
                    <td className="whitespace-nowrap fx-muted-2">{dayTime(t.exit_time)}</td>
                    <td>
                      <CoinCell symbol={t.symbol}
                        sub={<span className="fx-show-sm">{directionLabel(t.direction)} · {exitReasonLabel(t.exit_reason)}</span>} />
                    </td>
                    <td className="fx-hide-sm whitespace-nowrap">
                      <DirectionChip direction={t.direction} />
                    </td>
                    <td className="num fx-hide-sm">
                      {price(t.actual_entry)} <span className="fx-muted">→</span> {t.exit_price == null ? <Dash /> : price(t.exit_price)}
                    </td>
                    <td className="fx-hide-sm whitespace-nowrap">{t.exit_reason ? exitReasonLabel(t.exit_reason) : <Dash />}</td>
                    <td className={`num ${toneClass(t.realized_rr)}`}>{t.realized_rr == null ? <Dash /> : rMultiple(t.realized_rr, true)}</td>
                    <td className={`num ${toneClass(t.net_pnl)}`}>
                      {t.net_pnl == null ? <Dash /> : <>{money(t.net_pnl)}<span className="fx-caption"> USDT</span></>}
                    </td>
                    <td className="num fx-hide-sm fx-muted-2">{holdTime(t.hold_duration_hours)}</td>
                    <td>
                      <Link href={`/replay/${t.signal_uid}`} className="fx-link fx-muted-2 whitespace-nowrap">
                        Xem lại <ArrowRight size={13} strokeWidth={S} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span className="fx-caption">
              Đang hiện {Math.min(shown, trades.length)} / {trades.length} lệnh
              {q.hasNextPage && total != null && ` · đã tải ${all.length} / ${total} lệnh (bộ lọc chỉ áp dụng trên lệnh đã tải)`}
            </span>
            <span className="flex flex-wrap gap-2">
              {shown < trades.length && (
                <button type="button" className="fx-select" onClick={() => setShown((n) => n + PAGE)}>Hiện thêm {PAGE} lệnh</button>
              )}
              {q.hasNextPage && (
                <button type="button" className="fx-select" disabled={q.isFetchingNextPage}
                  onClick={() => q.fetchNextPage()}>
                  {q.isFetchingNextPage ? "Đang tải…" : `Tải thêm ${limit} lệnh cũ hơn`}
                </button>
              )}
            </span>
          </div>
        </>
      )}
    </Card>
  );
}
