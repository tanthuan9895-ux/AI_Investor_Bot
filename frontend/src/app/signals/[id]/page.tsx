"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Check, CircleCheck, CircleX, History, X } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApprovalDialog } from "@/features/signals/components/approval-dialog";
import { RejectDialog } from "@/features/signals/components/reject-dialog";
import { DirectionChip, ScoreCell, StatusBadge } from "@/features/signals/components/signal-ui";
import { useSignalDetail } from "@/features/signals/hooks/use-signals";
import { dayTime, money, price, rMultiple } from "@/lib/num";
import { directionLabel, isProposal, pairLabel, reasonLabel } from "@/lib/trading-labels";

const S = ICON_STROKE;

/** Score parts and their maximum points (strategy score weights). */
const PARTS: [keyof ScoreParts, string, number, string][] = [
  ["score_trend", "Xu hướng", 25, "Khung ngày cùng hướng với lệnh"],
  ["score_pullback", "Nhịp hồi", 25, "Giá đã hồi về vùng vào lệnh đẹp"],
  ["score_momentum", "Động lượng", 20, "MACD / RSI khung 1 giờ xác nhận"],
  ["score_volume", "Khối lượng", 15, "Khối lượng giao dịch đủ lớn"],
  ["score_rr", "Tỉ lệ lời/lỗ", 15, "Khoảng chốt lời so với dừng lỗ"],
];

interface ScoreParts {
  score_trend: number;
  score_pullback: number;
  score_momentum: number;
  score_volume: number;
  score_rr: number;
}

const TREND: Record<string, string> = { UP: "Tăng", DOWN: "Giảm", SIDEWAYS: "Đi ngang", NEUTRAL: "Trung tính" };

export default function SignalDetailPage({ params }: { params: { id: string } }) {
  const { data: s, isLoading, isError, error, refetch } = useSignalDetail(params.id);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  if (isLoading) {
    return (
      <>
        <Skeleton className="h-[56px] w-[320px] rounded-[12px]" />
        <div className="fx-grid-top"><Skeleton className="h-[360px] rounded-[24px]" /><Skeleton className="h-[360px] rounded-[24px]" /></div>
      </>
    );
  }

  if (isError || !s) {
    return (
      <div className="fx-card flex flex-col items-start gap-2 text-[13px]">
        <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được tín hiệu{error?.message ? `: ${error.message}` : ""}</span>
        <button type="button" className="fx-select" onClick={() => refetch()}>Thử lại</button>
      </div>
    );
  }

  const noParts = PARTS.every(([k]) => !s[k]);
  const actionable = s.approval_status === "PENDING" && isProposal(s.status);
  const plan: [string, string, string?][] = [
    ["Giá vào dự kiến", price(s.entry_price)],
    ["Dừng lỗ", s.stop_loss ? price(s.stop_loss) : "Không đặt"],
    ["Chốt lời", s.take_profit ? price(s.take_profit) : "Không đặt"],
    ["Lời/lỗ dự kiến", s.planned_rr > 0 ? rMultiple(s.planned_rr) : "—"],
    ["Giá trị lệnh", `${money(s.position_size_usdt, { sign: false })} USDT`],
    ["Khối lượng", money(s.position_size_qty, { sign: false, d: 4 })],
    ["Rủi ro tối đa", `${money(s.risk_usdt, { sign: false })} USDT`, "c-loss"],
  ];

  return (
    <>
      <Link href="/signals" className="fx-link fx-muted-2 -mb-2 self-start"><ArrowLeft size={14} strokeWidth={S} />Tất cả tín hiệu</Link>
      <PageHeader
        title={`${pairLabel(s.symbol)} · ${directionLabel(s.direction)}`}
        subtitle={`Tạo lúc ${dayTime(s.created_at)} UTC${s.expires_at ? ` · hết hạn ${dayTime(s.expires_at)} UTC` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DirectionChip direction={s.direction} />
            <StatusBadge status={s.status} />
            <Link href={`/replay/${s.signal_uid}`} className="fx-select h-[36px] px-4 text-[13px]"><History size={14} strokeWidth={S} />Xem lại quyết định</Link>
          </div>
        }
      />

      <div className="fx-grid-top">
        <section className="fx-card" aria-label="Điểm chiến lược">
          <div className="fx-card-head">
            <h2 className="fx-card-title">Điểm chiến lược</h2>
            <ScoreCell score={s.score_total} />
          </div>
          {noParts ? (
            <p className="mt-2 text-[13px] leading-relaxed fx-muted">
              Chiến lược này (SMA50 / RS-1) vào lệnh theo luật cố định, không chấm điểm thành phần. Điểm chỉ cho biết tín hiệu đạt đủ điều kiện.
            </p>
          ) : (<>
          <p className="mt-1 text-[13px] fx-muted">Từ 60 điểm là đề xuất vào lệnh, từ 80 là đề xuất mạnh.</p>
          <div className="mt-4 space-y-4">
            {PARTS.map(([k, label, max, hint]) => {
              const v = s[k];
              return (
                <div key={k}>
                  <div className="flex justify-between text-[13px]">
                    <span title={hint}>{label}</span>
                    <span className="num fx-muted-2">{v == null ? "—" : `${money(v, { sign: false, d: v % 1 ? 1 : 0 })} / ${max}`}</span>
                  </div>
                  <div className="fx-meter-track mt-2">
                    <div className="fx-meter-fill" style={{ width: `${v == null ? 0 : Math.min(100, (v / max) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          </>)}
          {(s.setup_description || s.trend_1d) && (
            <div className="mt-6 rounded-[16px] bg-surface-2 p-4">
              <div className="text-[13px]">Bối cảnh khi tín hiệu xuất hiện</div>
              {s.trend_1d && <div className="mt-1 text-[13px] fx-muted-2">Xu hướng khung ngày: {TREND[s.trend_1d] ?? s.trend_1d}</div>}
              {s.setup_description && (
                <ul className="mt-2 space-y-1 text-[12px] leading-relaxed fx-muted" title="Chi tiết kỹ thuật từ chiến lược">
                  {s.setup_description.split("\n").map((l) => <li key={l} className="num">{l}</li>)}
                </ul>
              )}
            </div>
          )}
        </section>

        <div className="flex flex-col gap-6">
          <section className="fx-card" aria-label="Kế hoạch lệnh">
            <div className="fx-card-head">
              <h2 className="fx-card-title">Kế hoạch lệnh</h2>
              <span className="fx-chip warn">PAPER</span>
            </div>
            <div className="mt-2">
              {plan.map(([k, v, cls]) => (
                <div key={k} className="fx-kv"><span>{k}</span><span className={`num ${cls ?? ""}`}>{v}</span></div>
              ))}
            </div>
          </section>

          <section className="fx-card" aria-label="Quyết định">
            <div className="fx-card-head">
              <h2 className="fx-card-title">Quyết định</h2>
              <StatusBadge status={s.approval_status} />
            </div>
            {actionable && (
              <>
                <p className="mt-2 text-[13px] fx-muted-2">Tín hiệu đang chờ bạn quyết định. Duyệt thì hệ thống kiểm tra rủi ro rồi mở lệnh giả lập.</p>
                <div className="mt-4 flex gap-2">
                  <Button variant="destructive" size="sm" onClick={() => setRejectOpen(true)}><X />Bỏ qua</Button>
                  <Button size="sm" onClick={() => setApproveOpen(true)}><Check />Duyệt</Button>
                </div>
              </>
            )}
            {s.approval_status === "APPROVED" && (
              <p className="mt-2 inline-flex items-center gap-2 text-[13px] c-gain">
                <CircleCheck size={14} strokeWidth={S} />Đã duyệt{s.approved_at && ` lúc ${dayTime(s.approved_at)} UTC`}
              </p>
            )}
            {s.approval_status !== "APPROVED" && !actionable && (
              <div className="mt-2 text-[13px]">
                <p className="inline-flex items-center gap-2 fx-muted-2">
                  <CircleX size={14} strokeWidth={S} />
                  {isProposal(s.status) ? "Tín hiệu này không thành lệnh." : "Điểm chưa đủ để đề xuất vào lệnh — không vào lệnh."}
                </p>
                {s.rejection_reason && <p className="mt-2 fx-muted" title={s.rejection_reason}>Lý do: {reasonLabel(s.rejection_reason, s.rejection_code)}</p>}
              </div>
            )}
          </section>
        </div>
      </div>

      <ApprovalDialog signal={s} open={approveOpen} onOpenChange={setApproveOpen} onSuccess={() => refetch()} />
      <RejectDialog signal={s} open={rejectOpen} onOpenChange={setRejectOpen} onSuccess={() => refetch()} />
    </>
  );
}
