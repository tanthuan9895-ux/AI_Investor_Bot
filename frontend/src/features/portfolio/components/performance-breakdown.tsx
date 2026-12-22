"use client";

import { AlertTriangle } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { money, pct, rMultiple, toneClass } from "@/lib/num";
import { Skeleton } from "@/components/ui/skeleton";
import { useAnalyticsOverview } from "@/features/analytics/hooks/use-analytics";
import { MIN_SAMPLE } from "../model";
import { Card, Empty, Failed } from "./ui";

const usdt = (v: number | null | undefined, sign = true) => (v == null ? "—" : `${money(v, { sign })} USDT`);

/** All-time closed-trade performance, computed by the backend (/api/analytics/overview). */
export function PerformanceBreakdown() {
  const q = useAnalyticsOverview();
  const p = q.data?.performance;
  const c = q.data?.costs;

  const pf = !p ? "—" : p.profit_factor != null ? money(p.profit_factor, { sign: false, d: 2 })
    : p.profit_factor_undefined_reason === "NO_LOSING_TRADES" ? "— (chưa có lệnh thua)" : "—";

  const rows: { label: string; value: string; cls?: string }[] = p && c ? [
    { label: "Lệnh đã đóng", value: `${p.closed_trades} (thắng ${p.wins} · thua ${p.losses})` },
    { label: "Tỉ lệ thắng", value: pct(p.win_rate_pct) },
    { label: "Profit Factor", value: pf, cls: p.profit_factor == null ? "" : p.profit_factor >= 1 ? "c-gain" : "c-loss" },
    { label: "Lời/lỗ gộp (trước phí)", value: usdt(p.gross_pnl), cls: toneClass(p.gross_pnl) },
    { label: "Chi phí giao dịch", value: usdt(c.total_costs, false) },
    { label: "Lời/lỗ ròng", value: usdt(p.net_pnl), cls: toneClass(p.net_pnl) },
    { label: "Lợi nhuận ròng", value: pct(p.net_return_pct, { sign: true, d: 2 }), cls: toneClass(p.net_return_pct) },
    { label: "Kỳ vọng mỗi lệnh", value: usdt(p.expectancy_quote), cls: toneClass(p.expectancy_quote) },
    { label: "Kỳ vọng mỗi lệnh (R)", value: rMultiple(p.expectancy_r, true), cls: toneClass(p.expectancy_r) },
    { label: "Sụt giảm lớn nhất", value: p.max_drawdown_pct == null ? "—" : pct(-Math.abs(p.max_drawdown_pct), { sign: true, d: 2 }), cls: p.max_drawdown_pct ? "c-loss" : "" },
    { label: "Chi phí trung bình mỗi lệnh", value: usdt(c.avg_cost_per_trade, false) },
  ] : [];

  return (
    <Card label="Hiệu quả từ trước đến nay">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Hiệu quả</h2>
        <span className="fx-caption">Từ trước đến nay · sau phí · chỉ lệnh đã đóng</span>
      </div>
      {q.isLoading ? (
        <div className="mt-4 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[32px] w-full rounded-[10px]" />)}</div>
      ) : q.isError ? (
        <Failed what="chỉ số hiệu quả" retry={() => q.refetch()} />
      ) : !p || !c || p.closed_trades === 0 ? (
        <div className="mt-4">
          <Empty title="Chưa có lệnh nào đóng"
            text="Các chỉ số sẽ hiện khi lệnh giả lập đầu tiên được đóng. Vị thế đang mở không được tính." />
        </div>
      ) : (
        <>
          {p.closed_trades < MIN_SAMPLE && (
            <div className="mt-3 inline-flex items-center gap-1.5 text-[12px] c-warn">
              <AlertTriangle size={13} strokeWidth={ICON_STROKE} />
              Mới có {p.closed_trades} lệnh đã đóng — cần ít nhất {MIN_SAMPLE} lệnh để các tỉ lệ có ý nghĩa.
            </div>
          )}
          <div className="mt-3">
            {rows.map((r) => (
              <div key={r.label} className="fx-kv">
                <span>{r.label}</span>
                <span className={`num ${r.cls ?? ""}`}>{r.value}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
