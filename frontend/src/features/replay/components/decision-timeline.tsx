"use client";

import type { ReactNode } from "react";
import { Eye } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money, pct, price, rMultiple, toneClass } from "@/lib/num";
import { directionLabel, exitReasonLabel, isProposal, pairLabel } from "@/lib/trading-labels";
import { strategyLong } from "@/lib/strategy-label";
import { StatusBadge } from "@/components/common/status-badge";
import type { ReplayDetail } from "@/types/replay";
import {
  approvalStep, approverLabel, badgeStatus, classLabel, hasScoreParts, reasonText, regimeLabel, setupText, trendLabel,
  verdictOf, type Check,
} from "../lib/describe";
import { CheckMark, HindsightBox } from "./parts";

const S = ICON_STROKE;

const POPULATION: Record<string, string> = {
  EXECUTED: "Đã vào lệnh",
  WATCHLIST: "Tín hiệu chỉ theo dõi",
  REJECTED: "Tín hiệu bị loại",
};

const hours = (h: number | null | undefined) => (h == null ? "—" : `${money(h, { sign: false, d: 1 })} giờ`);
const usdt = (v: number | null | undefined, sign = false) => (v == null ? "—" : `${money(v, { sign })} USDT`);

function Kv({ k, children }: { k: string; children: ReactNode }) {
  return <div className="fx-kv"><span>{k}</span><span className="text-right num">{children}</span></div>;
}

function Step({ n, kind, title, time, last, children }: {
  n: number; kind: Check; title: string; time?: string | null; last?: boolean; children: ReactNode;
}) {
  return (
    <li className="relative flex gap-4">
      {!last && <span aria-hidden="true" className="absolute left-[10.5px] top-[30px] bottom-[6px] w-px" style={{ background: "var(--fx-line-2)" }} />}
      <div className="pt-[1px]"><CheckMark kind={kind} /></div>
      <div className="min-w-0 flex-1 pb-7">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="text-[15px] font-normal"><span className="fx-muted">Bước {n} · </span>{title}</h3>
          {time && <span className="fx-caption num">{dayTime(time)} UTC</span>}
        </div>
        <div className="mt-1 text-[13px] leading-relaxed fx-muted-2">{children}</div>
      </div>
    </li>
  );
}

function Reason({ raw }: { raw: string | null | undefined }) {
  const r = reasonText(raw);
  if (!r) return null;
  return (
    <p className="mt-1">
      Lý do: <span className="text-[color:var(--fx-fg)]">{r.text}</span>
      {!r.translated && <span className="fx-caption"> (nguyên văn từ hệ thống)</span>}
    </p>
  );
}

/** Step-by-step: what the bot saw, how it scored the setup, the approval, the paper trade and the hindsight view. */
export function DecisionTimeline({ data }: { data: ReplayDetail }) {
  const { signal, decision, feature_snapshot: snap, execution, outcome, subsequent_price_evolution, strategy_config: cfg } = data;
  const verdict = verdictOf(data);
  const proposal = isProposal(signal.status);
  const approval = approvalStep(decision.approval_status);
  const setup = setupText(signal.setup_description);
  const plan = signal.trade_plan;
  const parts = hasScoreParts(signal.score);
  const after = subsequent_price_evolution?.candles?.length ?? 0;
  const hindsight = !!outcome || after > 0;
  const closed = execution?.exit_price != null;

  return (
    <ol className="mt-4">
      <Step n={1} kind={data.candles_at_signal_time.length > 0 ? "pass" : "info"} title="Đọc thị trường" time={signal.created_at}>
        <p>Bot đọc giá {pairLabel(signal.symbol)} và xu hướng ở các khung thời gian.</p>
        <div className="mt-1">
          <Kv k="Chế độ thị trường">{regimeLabel(snap?.market_regime)}</Kv>
          <Kv k="Xu hướng khung ngày">{trendLabel(signal.trend_1d)}</Kv>
          <Kv k="Xu hướng khung 4 giờ">{trendLabel(signal.trend_4h)}</Kv>
          <Kv k="Nến 1 giờ có sẵn">{data.candles_at_signal_time.length}</Kv>
        </div>
      </Step>

      <Step n={2} kind={snap ? "pass" : "info"} title="Tính chỉ báo" time={snap?.snapshot_time}>
        {snap ? (
          <>
            <p>Chỉ báo được chụp lại đúng lúc ra quyết định, không có dữ liệu tương lai. Xem đủ ở bảng &quot;Chỉ báo lúc ra tín hiệu&quot;.</p>
            <div className="mt-1">
              <Kv k="Giá đóng cửa ngày">{price(snap.d1?.close)}</Kv>
              <Kv k="RSI khung ngày">{snap.d1?.rsi == null ? "—" : money(snap.d1.rsi, { sign: false, d: 1 })}</Kv>
            </div>
          </>
        ) : <p>Không có ảnh chụp chỉ báo được lưu cho tín hiệu này.</p>}
      </Step>

      <Step n={3} kind={proposal ? "pass" : "fail"} title="Chấm điểm và phân loại" time={signal.created_at}>
        <p>
          {proposal
            ? <>Thiết lập đủ điều kiện: bot đề xuất vào lệnh <b className="font-normal text-[color:var(--fx-fg)]">{directionLabel(signal.direction)}</b>.</>
            : <>Thiết lập chưa đủ điều kiện: bot chỉ xếp vào nhóm &quot;{classLabel(signal.status)}&quot;, không đề xuất vào lệnh.</>}
        </p>
        {setup && (
          <p className="mt-1">
            {setup.text}
            {!setup.translated && <span className="fx-caption"> (mô tả nguyên văn từ hệ thống)</span>}
          </p>
        )}
        <div className="mt-1">
          <Kv k="Chiến lược">v{signal.strategy_version}{cfg?.name ? ` · ${strategyLong(cfg.name)}` : ""}</Kv>
          <Kv k="Hướng">{directionLabel(signal.direction)}</Kv>
          <Kv k="Phân loại"><StatusBadge status={badgeStatus(signal.status)} size="sm" /></Kv>
          <Kv k="Điểm">{signal.score.total == null ? "—" : `${money(signal.score.total, { sign: false, d: 0 })}/100`}</Kv>
          {parts && (
            <>
              <Kv k="· Xu hướng">{money(signal.score.trend, { sign: false, d: 1 })}/25</Kv>
              <Kv k="· Nhịp hồi">{money(signal.score.pullback, { sign: false, d: 1 })}/25</Kv>
              <Kv k="· Động lượng">{money(signal.score.momentum, { sign: false, d: 1 })}/20</Kv>
              <Kv k="· Khối lượng">{money(signal.score.volume, { sign: false, d: 1 })}/15</Kv>
              <Kv k="· Tỉ lệ lời/lỗ">{money(signal.score.rr, { sign: false, d: 1 })}/15</Kv>
              {cfg && <Kv k="Ngưỡng">dưới {cfg.reject_below} loại · dưới {cfg.watchlist_below} theo dõi · từ {cfg.strong_above} đề xuất mạnh</Kv>}
            </>
          )}
          <Kv k="Giá vào dự kiến">{price(plan.entry_price)}</Kv>
          <Kv k="Cắt lỗ">{plan.stop_loss == null ? "Không đặt" : price(plan.stop_loss)}</Kv>
          <Kv k="Chốt lời">{plan.take_profit == null ? "Không đặt" : price(plan.take_profit)}</Kv>
          <Kv k="Lời/lỗ kỳ vọng">{plan.planned_rr ? rMultiple(plan.planned_rr) : "—"}</Kv>
          <Kv k="Quy mô vị thế">{usdt(plan.position_size_usdt)}</Kv>
          <Kv k="Rủi ro tối đa">{usdt(plan.risk_usdt)}</Kv>
        </div>
        {!parts && <p className="fx-caption mt-2">Chiến lược này không chia điểm thành phần: tín hiệu được tạo khi đủ điều kiện của quy tắc.</p>}
      </Step>

      <Step n={4} kind={approval.check} title="Duyệt tín hiệu" time={decision.approved_at}>
        <p className={approval.check === "fail" ? "c-loss" : approval.check === "pass" ? "c-gain" : undefined}>{approval.text}.</p>
        <Reason raw={decision.rejection_reason} />
        <div className="mt-1">
          <Kv k="Trạng thái duyệt"><StatusBadge status={decision.approval_status} size="sm" /></Kv>
          <Kv k="Người duyệt">{approverLabel(decision.approved_by)}</Kv>
        </div>
        {decision.approval_note && <p className="mt-2">Ghi chú: {decision.approval_note}</p>}
      </Step>

      <Step n={5} kind={execution ? "pass" : verdict.title === "Chưa vào lệnh" ? "wait" : "fail"}
        title={execution ? "Vào lệnh giả lập" : verdict.title} time={execution?.entry_time} last={!execution && !hindsight}>
        {execution ? (
          <>
            <p>Lệnh giả lập (PAPER) đã khớp. Không có tiền thật nào được dùng.</p>
            <div className="mt-1">
              <Kv k="Trạng thái"><StatusBadge status={execution.status} size="sm" /></Kv>
              <Kv k="Giá vào thực tế">{price(execution.actual_entry)}</Kv>
              <Kv k="Trượt giá so với dự kiến">{execution.entry_slippage == null ? "—" : `${price(execution.entry_slippage)} USDT/đơn vị`}</Kv>
              <Kv k="Phí vào lệnh">{usdt(execution.entry_fee)}</Kv>
            </div>
          </>
        ) : (
          <p><span className="text-[color:var(--fx-fg)]">{verdict.title}.</span> {verdict.reason}</p>
        )}
      </Step>

      {execution && (
        <Step n={6} kind={closed ? "info" : "wait"} title="Kết quả lệnh" time={execution.exit_time} last={!hindsight}>
          {closed ? (
            <>
              <p>
                Lệnh đã đóng ({exitReasonLabel(execution.exit_reason).toLowerCase()}) với lời/lỗ ròng{" "}
                <span className={toneClass(execution.net_pnl)}>{usdt(execution.net_pnl, true)}</span>.
              </p>
              <div className="mt-1">
                <Kv k="Giá thoát">{price(execution.exit_price)}</Kv>
                <Kv k="Lý do thoát">{exitReasonLabel(execution.exit_reason)}</Kv>
                <Kv k="Lời/lỗ ròng"><span className={toneClass(execution.net_pnl)}>{usdt(execution.net_pnl, true)}</span></Kv>
                <Kv k="Lời/lỗ ròng (%)"><span className={toneClass(execution.net_pnl_pct)}>{pct(execution.net_pnl_pct, { sign: true, d: 2 })}</span></Kv>
                <Kv k="Kết quả theo R"><span className={toneClass(execution.realized_rr)}>{rMultiple(execution.realized_rr, true)}</span></Kv>
                <Kv k="Tổng phí">{usdt(execution.total_fees)}</Kv>
                <Kv k="Thời gian giữ">{hours(execution.hold_duration_hours)}</Kv>
              </div>
            </>
          ) : <p>Lệnh đang mở, chưa có kết quả.</p>}
        </Step>
      )}

      {hindsight && (
        <Step n={execution ? 7 : 6} kind="info" title="Nhìn lại sau quyết định" last>
          <HindsightBox className="mt-1">
            <p className="c-warn inline-flex items-center gap-2"><Eye size={14} strokeWidth={S} />Chỉ để nhìn lại: bot KHÔNG biết những dữ liệu này khi ra quyết định.</p>
            {outcome?.is_hypothetical && (
              <>
                <p className="mt-2">Nếu đã vào lệnh theo kế hoạch (giả định, lệnh này không được thực hiện):</p>
                <div className="mt-1">
                  <Kv k="Nhóm">{POPULATION[outcome.population] ?? outcome.population}</Kv>
                  <Kv k="Giá thoát">{price(outcome.exit_price)}</Kv>
                  <Kv k="Lý do thoát">{exitReasonLabel(outcome.exit_reason)}</Kv>
                  <Kv k="Lời/lỗ ròng giả định"><span className={toneClass(outcome.net_pnl)}>{usdt(outcome.net_pnl, true)}</span></Kv>
                  <Kv k="Kết quả theo R"><span className={toneClass(outcome.r_multiple)}>{rMultiple(outcome.r_multiple, true)}</span></Kv>
                  <Kv k="Chế độ thị trường">{regimeLabel(outcome.market_regime)}</Kv>
                  <Kv k="Thời gian giữ">{hours(outcome.hold_duration_hours)}</Kv>
                </div>
              </>
            )}
            {outcome && !outcome.is_hypothetical && (
              <div className="mt-2">
                <Kv k="Kết quả đã ghi nhận theo R"><span className={toneClass(outcome.r_multiple)}>{rMultiple(outcome.r_multiple, true)}</span></Kv>
                <Kv k="Chế độ thị trường khi đóng">{regimeLabel(outcome.market_regime)}</Kv>
              </div>
            )}
            {after > 0 && <p className="mt-2 fx-caption">{after} nến 1 giờ sau tín hiệu: xem phần &quot;Diễn biến giá sau đó&quot; ở biểu đồ.</p>}
          </HindsightBox>
        </Step>
      )}
    </ol>
  );
}
