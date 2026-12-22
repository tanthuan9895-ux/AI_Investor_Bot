"use client";

import { dayTime, money, pct, rMultiple } from "@/lib/num";
import { Skeleton } from "@/components/ui/skeleton";
import type { QualityGateReport } from "@/types";
import { decisionLabel } from "../lib/labels";
import { Card, Empty, Failed } from "./fx-bits";
import { VerdictChip } from "./quality-gate-panel";

interface Props {
  reports: QualityGateReport[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
}

/** History of quality gate reports; a row opens that report in the panel above. */
export function GateHistoryTable({ reports, selectedId, onSelect, isLoading, isError, retry }: Props) {
  return (
    <Card label="Lịch sử báo cáo">
      <div className="fx-card-head">
        <h2 className="fx-card-title">Lịch sử báo cáo</h2>
        <span className="fx-caption fx-hide-sm">Bấm một dòng để xem chi tiết</span>
      </div>
      {isLoading ? <div className="mt-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[44px] w-full rounded-[12px]" />)}</div> :
        isError ? <Failed what="lịch sử báo cáo" retry={retry} /> :
        reports.length === 0 ? <div className="mt-4"><Empty title="Chưa có báo cáo nào" text="Chạy đánh giá để tạo báo cáo đầu tiên." /></div> : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Báo cáo</th><th>Kết luận</th><th className="fx-hide-sm">Hệ thống</th><th className="fx-hide-sm">Giao dịch</th>
                  <th className="num">Lệnh</th><th className="num fx-hide-sm">Profit Factor</th><th className="num fx-hide-sm">Kỳ vọng</th>
                  <th className="num fx-hide-sm">Sụt giảm</th>
                  <th className="num fx-hide-sm" title="Số điều kiện của cổng đã đạt, theo hệ thống">Điều kiện đạt</th>
                  <th className="fx-hide-sm">Quyết định</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => {
                  const none = r.closed_trades === 0;
                  const sel = r.id === selectedId;
                  return (
                    <tr key={r.id} onClick={() => onSelect(r.id)} className="cursor-pointer"
                      style={sel ? { background: "rgba(255,255,255,0.03)" } : undefined} aria-selected={sel}>
                      <td>
                        <button type="button" className="text-left" onClick={(e) => { e.stopPropagation(); onSelect(r.id); }}>
                          <span className="block">#{r.id} · v{r.strategy_version}{sel && <span className="fx-caption"> · đang xem</span>}</span>
                          <span className="fx-caption num">{dayTime(r.created_at)} UTC</span>
                        </button>
                      </td>
                      <td><VerdictChip status={r.overall_status} /></td>
                      <td className="fx-hide-sm"><VerdictChip status={r.system_status} /></td>
                      <td className="fx-hide-sm"><VerdictChip status={r.trading_status} /></td>
                      <td className="num">{r.closed_trades}</td>
                      <td className="num fx-hide-sm">{r.profit_factor == null ? <span className="fx-muted">—</span> : money(r.profit_factor, { sign: false })}</td>
                      <td className="num fx-hide-sm">{none || r.expectancy_r == null ? <span className="fx-muted">—</span> : rMultiple(r.expectancy_r, true)}</td>
                      <td className="num fx-hide-sm">{none || r.max_drawdown_pct == null ? <span className="fx-muted">—</span> : <span className="c-loss">{pct(-Math.abs(r.max_drawdown_pct), { sign: true })}</span>}</td>
                      <td className="num fx-hide-sm">{r.criteria?.length
                        ? `${r.criteria.filter((c) => c.met === true).length} / ${r.criteria.length}` : <span className="fx-muted">—</span>}</td>
                      <td className="fx-hide-sm fx-muted-2">{r.review_decision ? decisionLabel(r.review_decision) : "Chưa xem xét"}</td>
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
