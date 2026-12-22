"use client";

import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money, toneClass } from "@/lib/num";
import { Skeleton } from "@/components/ui/skeleton";
import { usePortfolio, useTradingConfig } from "../hooks/use-portfolio";
import { Card, Failed } from "./ui";

const usdt = (v: number | null | undefined, sign = false) =>
  v == null ? "—" : <>{money(v, { sign })}<span className="fx-caption"> USDT</span></>;

/** Summary strip for the open-positions page. Every value comes from /api/trading/portfolio. */
export function PortfolioSummary() {
  const pf = usePortfolio();
  const cfg = useTradingConfig();
  const p = pf.data;
  const maxOpen = cfg.data?.max_concurrent_positions ?? null;

  const items: { label: string; hint: string; value: ReactNode; sub: ReactNode; cls?: string }[] = [
    {
      label: "Số vị thế mở", hint: "Số vị thế giả lập đang mở / số tối đa chiến lược cho phép",
      value: p?.open_positions == null ? "—" : <>{p.open_positions}<span className="fx-caption"> / {maxOpen ?? "—"}</span></>,
      sub: "Tối đa theo chiến lược",
    },
    {
      label: "Vốn đang dùng", hint: "Tổng giá trị các vị thế đang mở (theo giá vào lệnh)",
      value: usdt(p?.open_notional_usdt),
      sub: p?.exposure_pct == null ? "—" : `${p.exposure_pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% vốn hiện tại`,
    },
    {
      label: "Lời/lỗ chưa chốt", hint: "Lời/lỗ tạm tính của các vị thế đang mở, chưa trừ phí khi đóng",
      value: usdt(p?.unrealized_pnl, true), cls: toneClass(p?.unrealized_pnl), sub: "Chưa trừ phí đóng lệnh",
    },
    {
      label: "Rủi ro đang chịu", hint: "Tổng số tiền có thể mất nếu mọi vị thế chạm dừng lỗ",
      value: usdt(p?.aggregate_risk_usdt), sub: "Nếu tất cả chạm dừng lỗ",
    },
    {
      label: "Tiền mặt", hint: "Tiền ảo chưa nằm trong vị thế nào",
      value: usdt(p?.cash), sub: "Có thể dùng cho lệnh mới",
    },
    {
      label: "Vốn hiện tại", hint: "Tổng tài sản ảo của tài khoản giả lập",
      value: usdt(p?.equity),
      sub: cfg.data ? `Vốn ban đầu ${money(cfg.data.paper_equity, { sign: false })} USDT` : "",
    },
  ];

  return (
    <Card label="Tóm tắt vị thế">
      <div className="fx-card-head" style={{ minHeight: 0, marginBottom: 18 }}>
        <h2 className="fx-card-title">Tóm tắt</h2>
        <span className="fx-caption">
          Tài khoản giả lập · {p?.snapshot_at ? `cập nhật ${dayTime(p.snapshot_at)} UTC` : "chưa có ảnh chụp danh mục"}
        </span>
      </div>
      {pf.isError ? <Failed what="tóm tắt danh mục" retry={() => pf.refetch()} /> : (
        <div className="fx-strip fx-strip-6">
          {items.map((it) => (
            <div key={it.label}>
              <div className="fx-metric-label">
                {it.label}
                <span title={it.hint} className="fx-muted inline-flex"><Info size={13} strokeWidth={ICON_STROKE} /></span>
              </div>
              {pf.isLoading ? <Skeleton className="mt-3 h-[30px] w-[90px]" /> :
                <div className={`fx-metric-value num ${it.cls ?? ""}`}>{it.value}</div>}
              <div className="fx-metric-sub">{it.sub}</div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
