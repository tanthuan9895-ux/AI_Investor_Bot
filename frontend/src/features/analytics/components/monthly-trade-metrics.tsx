"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { money, pct, rMultiple, toneClass } from "@/lib/num";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardHead, Chip, Dash, Failed, Rows, SampleWarn } from "@/features/learning/components/ui";
import { Hint } from "./monthly-signal-metrics";
import type { MonthlySummary } from "@/types";

/** "45 phút", "5,0 giờ", "2 ngày 3 giờ" (display of an API duration only). */
export function holdText(hours: number | null | undefined): string {
  if (hours == null || !Number.isFinite(hours)) return "—";
  if (hours < 1) return `${Math.round(hours * 60)} phút`;
  if (hours < 24) return `${money(hours, { sign: false, d: 1 })} giờ`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours % 24);
  return rest > 0 ? `${days} ngày ${rest} giờ` : `${days} ngày`;
}

const usdt = (v: number | null | undefined, sign = true) =>
  v == null ? <Dash /> : <>{money(v, { sign })}<span className="fx-caption"> USDT</span></>;

function Group({ title, rows }: { title: string; rows: [string, ReactNode, string?, string?][] }) {
  return (
    <div className="rounded-[18px] px-[18px] py-2" style={{ background: "var(--fx-card-2)" }}>
      <div className="pb-1 pt-2 text-[12px] fx-muted">{title}</div>
      <div>
        {rows.map(([k, v, cls, hint]) => (
          <div key={k} className="fx-kv" title={hint}>
            <span>{k}</span><span className={`num text-right ${cls ?? ""}`}>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Closed paper trades of the UTC month: results, costs and pace, exactly as /api/analytics/monthly returns them. */
export function MonthlyTradeMetrics({ data, loading, error, retry }: {
  data: MonthlySummary | undefined; loading: boolean; error: boolean; retry: () => void;
}) {
  const d = data;
  const closed = d?.trades_closed ?? 0;
  const none = "Chưa có lệnh đóng";
  const inProgress = d?.period_status === "IN_PROGRESS";

  const strip: { label: string; hint: string; value: ReactNode; sub: ReactNode; cls?: string }[] = [
    { label: "Lệnh đã đóng", hint: "Lệnh giả lập đóng trong tháng (UTC)",
      value: d ? String(d.trades_closed) : "—",
      sub: d ? `Thắng ${d.winning_trades} · Thua ${d.losing_trades} · Mở trong tháng ${d.trades_opened}` : "" },
    { label: "Tỉ lệ thắng", hint: "Số lệnh thắng / số lệnh đã đóng",
      value: pct(d?.win_rate), sub: closed ? <SampleWarn trades={closed} short /> : none },
    { label: "Lời/lỗ ròng", hint: "Sau phí sàn, chênh lệch giá, trượt giá và tác động giá ước tính",
      value: usdt(d?.net_pnl), cls: toneClass(d?.net_pnl),
      sub: d?.net_return_pct != null ? <span className={toneClass(d.net_return_pct)}>{pct(d.net_return_pct, { sign: true, d: 2 })} vốn</span> : closed ? "" : none },
    { label: "Profit Factor", hint: "Tổng lời / tổng lỗ, sau chi phí. Trên 1 là có lời.",
      value: d?.profit_factor == null ? "—" : money(d.profit_factor, { sign: false }),
      sub: d?.profit_factor == null && closed > 0 && d?.losing_trades === 0 ? "Chưa có lệnh thua" : closed ? "Tổng lời / tổng lỗ" : none },
    { label: "Sụt giảm lớn nhất", hint: "Từ đỉnh xuống đáy của vốn, tính theo lệnh đã đóng",
      value: d?.max_drawdown_pct == null ? "—" : pct(-Math.abs(d.max_drawdown_pct), { sign: true, d: 2 }),
      cls: d?.max_drawdown_pct ? "c-loss" : "", sub: closed ? "Theo vốn sau lệnh đóng" : none },
  ];

  return (
    <Card label="Kết quả giao dịch và chi phí">
      <CardHead title="Kết quả giao dịch và chi phí">
        <div className="flex flex-wrap items-center gap-2">
          {inProgress && <Chip tone="warn">Tháng đang diễn ra</Chip>}
          <span className="fx-caption">USDT · lệnh đã đóng · đã trừ chi phí mô phỏng</span>
        </div>
      </CardHead>

      {error ? <Failed what="số liệu giao dịch" retry={retry} /> : (
        <>
          <div className="fx-strip mt-4">
            {strip.map((it) => (
              <div key={it.label}>
                <div className="fx-metric-label">{it.label}<Hint text={it.hint} /></div>
                {loading ? <Skeleton className="mt-3 h-[30px] w-[90px]" /> :
                  <div className={`fx-metric-value num ${it.cls ?? ""}`}>{it.value}</div>}
                <div className="fx-metric-sub">{loading ? "" : it.sub}</div>
              </div>
            ))}
          </div>

          {loading ? <Rows n={3} h={120} /> : d && (
            <div className="mt-6 grid gap-4 lg:grid-cols-3">
              <Group title="Kết quả" rows={[
                ["Lời gộp trước chi phí", usdt(d.gross_pnl), toneClass(d.gross_pnl)],
                ["Kỳ vọng mỗi lệnh", usdt(d.expectancy_per_trade), toneClass(d.expectancy_per_trade), "Lời/lỗ ròng trung bình mỗi lệnh"],
                ["Kỳ vọng theo R", rMultiple(d.expectancy_r, true), toneClass(d.expectancy_r), "Lời/lỗ trung bình mỗi lệnh, tính bằng số lần rủi ro (R)"],
                ["R trung bình", rMultiple(d.avg_r_multiple, true), toneClass(d.avg_r_multiple)],
              ]} />
              <Group title="Chi phí" rows={[
                ["Tổng chi phí", usdt(d.total_costs, false)],
                ["Phí sàn", usdt(d.total_fees, false)],
                ["Chênh lệch giá", usdt(d.spread_cost, false), undefined, "Chênh lệch giá mua – bán (spread)"],
                ["Trượt giá", usdt(d.slippage_cost, false)],
                ["Tác động giá (ước tính)", usdt(d.market_impact_estimate, false)],
                ["Chi phí mỗi lệnh", usdt(d.cost_per_trade, false)],
                ["Trượt giá trung bình", d.avg_slippage_bps == null ? <Dash /> : `${money(d.avg_slippage_bps, { sign: false })} bps`],
              ]} />
              <Group title="Nhịp độ và rủi ro" rows={[
                ["Lệnh mở mỗi tuần", d.trades_opened_per_week == null ? <Dash /> : money(d.trades_opened_per_week, { sign: false }),
                  undefined, inProgress ? "Tính đến hiện tại của tháng đang diễn ra" : undefined],
                ["Thời gian giữ trung bình", holdText(d.avg_hold_duration_hours)],
                ["Rủi ro trung bình mỗi lệnh", usdt(d.avg_risk_per_trade, false), undefined, "Số tiền chấp nhận mất nếu chạm cắt lỗ, theo tín hiệu"],
                ["Vị thế đang mở", String(d.open_positions), undefined, "Không tính vào các số liệu lệnh đã đóng"],
              ]} />
            </div>
          )}

          {!loading && d && closed > 0 && d.cost_breakdown_trades < closed && (
            <p className="mt-4 inline-flex items-center gap-2 text-[12px] c-warn">
              <AlertTriangle size={13} strokeWidth={ICON_STROKE} />
              {closed - d.cost_breakdown_trades} lệnh có trước bộ tính chi phí: chỉ biết phí sàn của các lệnh này.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
