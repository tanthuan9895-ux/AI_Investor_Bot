"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CircleCheck, CircleDashed, Info } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { ApiError } from "@/lib/api/errors";
import { dayTime, money, toneClass } from "@/lib/num";
import { directionLabel, pairLabel } from "@/lib/trading-labels";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, Empty, Failed } from "@/features/replay/components/parts";
import { DecisionTimeline } from "@/features/replay/components/decision-timeline";
import { ReplayChart } from "@/features/replay/components/replay-chart";
import { ReplayFeaturePanel } from "@/features/replay/components/replay-feature-panel";
import { useReplayDetail } from "@/features/replay/hooks/use-replay";
import { badgeStatus, verdictOf } from "@/features/replay/lib/describe";
import type { ReplayDetail } from "@/types/replay";

const S = ICON_STROKE;

const BackLink = () => (
  <Link href="/replay" className="fx-select"><ArrowLeft size={12} strokeWidth={S} />Tất cả tín hiệu</Link>
);

function Metric({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="fx-metric-label">
        {label}
        {hint && <span title={hint} className="fx-muted inline-flex"><Info size={13} strokeWidth={S} /></span>}
      </div>
      <div className="mt-3 text-[18px] num">{children}</div>
    </div>
  );
}

/** Top card: did the signal become a paper trade, and why (not). */
function VerdictCard({ data }: { data: ReplayDetail }) {
  const v = verdictOf(data);
  const { signal, decision, execution, outcome } = data;
  const Icon = v.traded ? CircleCheck : CircleDashed;
  const pnl = execution?.net_pnl ?? null;

  return (
    <Card label="Kết luận">
      <div className="flex items-start gap-3">
        <span className={`fx-row-icon ${v.traded ? "" : "dim"}`}><Icon size={18} strokeWidth={S} /></span>
        <div className="min-w-0">
          <h2 className={`fx-card-title lg ${v.traded ? "c-gain" : ""}`}>{v.title}</h2>
          <p className="mt-1 text-[14px] leading-relaxed fx-muted-2">{v.reason}</p>
        </div>
      </div>
      <div className="fx-strip mt-6">
        <Metric label="Hướng">{directionLabel(signal.direction)}</Metric>
        <Metric label="Phân loại" hint="Bot xếp loại thiết lập: chỉ nhóm Đề xuất mới được đưa đi duyệt">
          <StatusBadge status={badgeStatus(signal.status)} />
        </Metric>
        <Metric label="Duyệt"><StatusBadge status={decision.approval_status} /></Metric>
        <Metric label="Điểm">{signal.score.total == null ? "—" : `${money(signal.score.total, { sign: false, d: 0 })}/100`}</Metric>
        <Metric label={execution ? "Lời/lỗ ròng" : "Lời/lỗ giả định"}
          hint={execution ? "Lời/lỗ sau phí của lệnh giả lập" : "Nếu đã vào lệnh thì ra sao (chỉ để nhìn lại, không phải tiền đã lời/lỗ)"}>
          {execution ? (
            execution.exit_price == null ? <span className="fx-muted">Đang mở</span>
              : <span className={toneClass(pnl)}>{pnl == null ? "—" : `${money(pnl)} USDT`}</span>
          ) : outcome?.is_hypothetical && outcome.net_pnl != null ? (
            <span className={toneClass(outcome.net_pnl)}>{money(outcome.net_pnl)} USDT</span>
          ) : <span className="fx-muted">—</span>}
        </Metric>
      </div>
    </Card>
  );
}

function LoadingView() {
  return (
    <>
      <Card><Skeleton className="h-[28px] w-[220px]" /><Skeleton className="mt-3 h-[16px] w-full max-w-[520px]" /><Skeleton className="mt-6 h-[52px] w-full" /></Card>
      <div className="fx-grid-bottom">
        <Card><Skeleton className="h-[340px] w-full rounded-[18px]" /></Card>
        <Card><div className="space-y-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[56px] w-full rounded-[12px]" />)}</div></Card>
      </div>
    </>
  );
}

/** One signal replayed step by step: what the bot saw, what it decided and why. */
export default function ReplayDetailPage() {
  const params = useParams<{ signalId: string }>();
  const uid = params.signalId ?? "";
  const q = useReplayDetail(uid);
  const data = q.data;
  const notFound = q.error instanceof ApiError && q.error.status === 404;

  return (
    <>
      <PageHeader
        title="Xem lại quyết định"
        subtitle={data
          ? `${pairLabel(data.signal.symbol)} · ${directionLabel(data.signal.direction)} · ${dayTime(data.signal.created_at)} UTC · chiến lược v${data.signal.strategy_version} · PAPER`
          : "Đang tải tín hiệu…"}
        actions={<BackLink />}
      />

      {q.isLoading ? <LoadingView /> : notFound ? (
        <Card><Empty title="Không tìm thấy tín hiệu này" text="Tín hiệu có thể đã bị xoá hoặc đường dẫn không đúng. Quay lại danh sách để chọn tín hiệu khác." /></Card>
      ) : q.isError || !data ? (
        <Card><Failed what="chi tiết tín hiệu" retry={() => q.refetch()} /></Card>
      ) : (
        <>
          <VerdictCard data={data} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-6">
              <ReplayChart
                candlesAtSignal={data.candles_at_signal_time}
                subsequentCandles={data.subsequent_price_evolution?.candles ?? []}
                tradePlan={data.signal.trade_plan}
                actualEntry={data.execution?.actual_entry}
              />
              <ReplayFeaturePanel snapshot={data.feature_snapshot} />
            </div>
            <Card label="Từng bước ra quyết định">
              <div className="fx-card-head">
                <h2 className="fx-card-title">Từng bước ra quyết định</h2>
              </div>
              <p className="fx-caption mt-1">Tín hiệu không phải là lệnh: mỗi bước dưới đây phải đạt thì bot mới vào lệnh giả lập.</p>
              <DecisionTimeline data={data} />
            </Card>
          </div>
        </>
      )}
    </>
  );
}
