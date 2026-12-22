"use client";

import { useState } from "react";
import { CircleCheck, CircleHelp, CircleX, Loader2, Lock, MessageSquare, ShieldCheck } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money, pct, rMultiple, toneClass } from "@/lib/num";
import { formatRelativeTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { QualityGateDetail } from "@/types";
import { useGateReportDetail, useReviewGateReport } from "../hooks/use-strategies";
import {
  assessmentLabel, categoryLabel, checkDetailLabel, checkNameLabel, decisionLabel, parseReportText, regimeLabel,
} from "../lib/labels";
import { Card, Criterion, Empty, Failed, type CheckState } from "./fx-bits";

const S = ICON_STROKE;

type Verdict = "PASS" | "FAIL" | "INCONCLUSIVE";
const VERDICT: Record<string, { label: string; cls: string; chip: string; Icon: typeof CircleCheck; text: string }> = {
  PASS: { label: "Đạt", cls: "c-gain", chip: "gain", Icon: CircleCheck, text: "Mọi kiểm tra đều đạt ngưỡng tạm thời." },
  FAIL: { label: "Không đạt", cls: "c-loss", chip: "loss", Icon: CircleX, text: "Có ít nhất một kiểm tra không đạt." },
  INCONCLUSIVE: { label: "Chưa kết luận", cls: "c-warn", chip: "warn", Icon: CircleHelp, text: "Chưa đủ bằng chứng để kết luận đạt hay không đạt." },
};
const verdictOf = (s: string | null | undefined) => VERDICT[(s ?? "").toUpperCase()] ?? VERDICT.INCONCLUSIVE;

export function VerdictChip({ status }: { status: string | null | undefined }) {
  const v = verdictOf(status);
  return <span className={`fx-chip ${v.chip}`}><v.Icon size={13} strokeWidth={S} />{v.label}</span>;
}

/* ---------- trading track ---------- */

function TradingCard({ r }: { r: QualityGateDetail }) {
  const tm = r.trading_metrics;
  const { thresholds: t } = parseReportText(r.report_text);
  const regimes = tm.regimes_covered ? tm.regimes_covered.split(",").map((x) => x.trim()).filter(Boolean) : [];
  const noTrades = tm.closed_trades === 0;
  const st = (ok: boolean | null): CheckState => (ok == null ? "open" : ok ? "pass" : "fail");
  const nd = "Chưa có lệnh đóng";

  const rows: { label: string; state: CheckState; value: string; required: string; reason?: string }[] = [
    { label: "Lệnh đã đóng", state: st(tm.closed_trades >= t.minTrades), value: String(tm.closed_trades),
      required: `cần ≥ ${t.minTrades}`, reason: tm.closed_trades < t.minTrades ? `Thiếu ${t.minTrades - tm.closed_trades} lệnh để mẫu đủ lớn` : undefined },
    { label: "Profit Factor", state: st(tm.profit_factor == null ? null : tm.profit_factor >= t.minProfitFactor),
      value: money(tm.profit_factor, { sign: false }), required: `cần ≥ ${money(t.minProfitFactor, { sign: false, d: 1 })}`,
      reason: tm.profit_factor == null ? nd : undefined },
    { label: "Sụt giảm lớn nhất", state: st(tm.max_drawdown_pct == null || noTrades ? null : Math.abs(tm.max_drawdown_pct) <= t.maxDrawdownPct),
      value: tm.max_drawdown_pct == null || noTrades ? "—" : pct(Math.abs(tm.max_drawdown_pct), { d: 2 }),
      required: `cần ≤ ${pct(t.maxDrawdownPct, { d: 0 })}`, reason: tm.max_drawdown_pct == null || noTrades ? nd : undefined },
    { label: "Kỳ vọng mỗi lệnh", state: st(tm.expectancy_r == null || noTrades ? null : tm.expectancy_r > 0),
      value: noTrades ? "—" : rMultiple(tm.expectancy_r, true), required: "cần > 0R", reason: noTrades ? nd : undefined },
    { label: "Số ngày chạy thử PAPER", state: st(tm.forward_paper_days >= t.minForwardDays), value: `${tm.forward_paper_days} ngày`,
      required: `cần ≥ ${t.minForwardDays} ngày` },
    { label: "Trạng thái thị trường đã gặp", state: st(regimes.length >= t.minRegimes), value: String(regimes.length),
      required: `cần ≥ ${t.minRegimes}`, reason: regimes.length ? regimes.map(regimeLabel).join(", ") : undefined },
    { label: "Mẫu đủ lớn", state: tm.sample_sufficient ? "pass" : "fail", value: tm.sample_sufficient ? "Có" : "Không",
      required: "theo đánh giá của hệ thống" },
  ];

  return (
    <Card label="Hiệu quả giao dịch PAPER">
      <div className="fx-card-head">
        <h2 className="fx-card-title">Hiệu quả giao dịch PAPER</h2>
        <VerdictChip status={r.trading_status} />
      </div>
      <div className="fx-caption mt-1">Lệnh giả lập đã đóng của v{r.strategy_version} · ngưỡng tạm thời của hệ thống</div>
      <div className="fx-criteria" role="list" aria-label="Điều kiện giao dịch">
        {rows.map((x) => <Criterion key={x.label} {...x} />)}
      </div>
      <div className="mt-3">
        <div className="fx-kv"><span>Tỉ lệ thắng</span><span className="num">{noTrades || tm.win_rate == null ? "—" : pct(tm.win_rate)}</span></div>
        <div className="fx-kv"><span>Lời/lỗ ròng sau phí</span>
          <span className={`num ${toneClass(tm.net_pnl)}`}>{noTrades || tm.net_pnl == null ? "—" : `${money(tm.net_pnl)} USDT`}</span></div>
      </div>
    </Card>
  );
}

/* ---------- system track ---------- */

const ORDER: Record<string, number> = { FAIL: 0, SKIP: 1, PASS: 2 };

function SystemCard({ r }: { r: QualityGateDetail }) {
  const checks = [...r.system_checks].sort((a, b) =>
    (ORDER[a.status.toUpperCase()] ?? 1) - (ORDER[b.status.toUpperCase()] ?? 1) || a.category.localeCompare(b.category));
  const passed = checks.filter((c) => c.status.toUpperCase() === "PASS").length;
  const failed = checks.filter((c) => c.status.toUpperCase() === "FAIL").length;
  return (
    <Card label="Kiểm tra hệ thống">
      <div className="fx-card-head">
        <h2 className="fx-card-title">Kiểm tra hệ thống</h2>
        <VerdictChip status={r.system_status} />
      </div>
      <div className="mt-3 fx-meter" style={{ width: "100%" }}>
        <div className="fx-meter-top text-[13px]"><span>Đạt</span><span className="num">{passed} / {checks.length}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${checks.length ? (passed / checks.length) * 100 : 0}%` }} /></div>
      </div>
      {failed > 0 && <div className="mt-2 text-[13px] c-loss">{failed} kiểm tra không đạt — xem lý do bên dưới</div>}
      {checks.length === 0 ? <div className="mt-4"><Empty title="Báo cáo này không có kiểm tra hệ thống" /></div> : (
        <div className="fx-criteria" role="list" aria-label="Kiểm tra hệ thống">
          {checks.map((c, i) => {
            const s = c.status.toUpperCase();
            const state: CheckState = s === "PASS" ? "pass" : s === "FAIL" ? "fail" : "open";
            return (
              <Criterion key={`${c.check_name}-${i}`} state={state} label={checkNameLabel(c.check_name)}
                reason={checkDetailLabel(c.details) ?? undefined}
                value={s === "PASS" ? "Đạt" : s === "FAIL" ? "Không đạt" : s === "SKIP" ? "Bỏ qua" : c.status}
                required={categoryLabel(c.category)} />
            );
          })}
        </div>
      )}
    </Card>
  );
}

/* ---------- review ---------- */

const DECISIONS = [
  { value: "CONTINUE_PAPER", desc: "Giữ chạy thử bằng tiền ảo để thu thêm dữ liệu.", tone: "warn" },
  { value: "CONSIDER_LIVE", desc: "Chỉ đánh dấu để xem xét. Không tự chuyển sang giao dịch thật.", tone: "gain" },
  { value: "REJECT", desc: "Chiến lược không đạt yêu cầu.", tone: "loss" },
] as const;
const TONE_TEXT = { warn: "text-warn", gain: "text-gain", loss: "text-loss" } as const;

function ReviewDialog({ gateId, open, onOpenChange }: { gateId: number; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");
  const review = useReviewGateReport();

  function submit() {
    if (!decision) return;
    review.mutate(
      { gateId, body: { decision, reviewed_by: "ui_operator", note: note || undefined } },
      { onSuccess: () => { onOpenChange(false); setDecision(""); setNote(""); } },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Xem xét báo cáo #{gateId}</DialogTitle>
          <DialogDescription>Chọn quyết định. Không có thao tác nào tự động triển khai hay đặt lệnh thật.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Quyết định">
          {DECISIONS.map((d) => (
            <button key={d.value} type="button" role="radio" aria-checked={decision === d.value} onClick={() => setDecision(d.value)}
              className={cn("w-full rounded-[12px] border p-3 text-left transition-colors",
                decision === d.value ? "border-fg bg-surface-2" : "border-line hover:bg-surface-2")}>
              <span className={`text-[13px] font-medium ${TONE_TEXT[d.tone]}`}>{decisionLabel(d.value)}</span>
              <p className="text-[12px] text-fg-2">{d.desc}</p>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="gate-note" className="text-[13px] text-fg-2">Ghi chú (không bắt buộc)</label>
          <Input id="gate-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lý do hoặc bối cảnh…" className="h-[36px] text-[13px]" />
        </div>
        {review.isError && <p role="alert" className="text-[13px] text-loss">Không gửi được quyết định. Hãy thử lại.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Huỷ</Button>
          <Button onClick={submit} disabled={!decision || review.isPending}>
            {review.isPending ? <><Loader2 className="size-4 animate-spin" />Đang gửi…</> : "Gửi quyết định"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReviewCard({ r, onReview }: { r: QualityGateDetail; onReview: () => void }) {
  const d = r.review?.decision;
  return (
    <Card label="Quyết định của chủ sở hữu">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title">Quyết định của chủ sở hữu</h2>
        {!d && <Button size="sm" onClick={onReview}><MessageSquare size={14} strokeWidth={S} />Xem xét</Button>}
      </div>
      {d ? (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`fx-chip ${d === "CONSIDER_LIVE" ? "gain" : d === "REJECT" ? "loss" : "warn"}`}>{decisionLabel(d)}</span>
            <span className="fx-caption">
              {r.review.reviewed_by ?? "—"} · {r.review.reviewed_at ? `${dayTime(r.review.reviewed_at)} UTC` : "—"}
            </span>
          </div>
          {r.review.note && <p className="mt-3 border-l-2 pl-3 text-[13px] fx-muted-2" style={{ borderColor: "var(--fx-line-2)" }}>{r.review.note}</p>}
        </div>
      ) : (
        <p className="mt-2 text-[13px] fx-muted-2">Chưa có quyết định. Bạn cần xem báo cáo và chọn bước tiếp theo.</p>
      )}
    </Card>
  );
}

/* ---------- panel ---------- */

interface QualityGatePanelProps {
  gateId: number | null;
}

export function QualityGatePanel({ gateId }: QualityGatePanelProps) {
  const { data: r, isLoading, isError, refetch } = useGateReportDetail(gateId);
  const [reviewOpen, setReviewOpen] = useState(false);

  if (gateId === null) {
    return <Card><Empty title="Chưa có báo cáo cổng chất lượng" text="Chạy đánh giá để tạo báo cáo đầu tiên, hoặc chọn một báo cáo trong lịch sử." /></Card>;
  }
  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-[150px] w-full rounded-[24px]" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-[420px] w-full rounded-[24px]" /><Skeleton className="h-[420px] w-full rounded-[24px]" />
        </div>
      </div>
    );
  }
  if (isError || !r) return <Card><Failed what={`báo cáo #${gateId}`} retry={() => refetch()} /></Card>;

  const v = verdictOf(r.overall_status as Verdict);
  const { assessment } = parseReportText(r.report_text);

  return (
    <div className="flex flex-col gap-6">
      <Card label={`Báo cáo #${r.id}`}>
        <div className="fx-card-head flex-wrap">
          <div className="fx-label"><ShieldCheck size={16} strokeWidth={S} className="c-ai" />Báo cáo #{r.id} · v{r.strategy_version}</div>
          <span className="fx-caption" title={`${dayTime(r.created_at)} UTC`}>{formatRelativeTime(r.created_at)}</span>
        </div>
        <div className={`mt-4 flex items-center gap-3 ${v.cls}`}>
          <v.Icon size={34} strokeWidth={1.5} />
          <span className="fx-hero" style={{ marginTop: 0, fontSize: 40 }}>{v.label}</span>
        </div>
        <p className="mt-2 text-[14px] fx-muted-2">{v.text}{assessment && <> Đánh giá giao dịch: {assessmentLabel(assessment)}.</>}</p>
        <div className="mt-4 flex items-start gap-2 fx-caption">
          <Lock size={12} strokeWidth={S} className="mt-0.5 flex-none" />
          Không bao giờ tự chuyển sang giao dịch thật. Đạt không bảo đảm lợi nhuận trong tương lai; mọi bước tiếp theo do bạn quyết định.
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <TradingCard r={r} />
        <SystemCard r={r} />
      </div>

      <ReviewCard r={r} onReview={() => setReviewOpen(true)} />

      {r.report_text && (
        <details className="fx-card">
          <summary className="cursor-pointer text-[14px]">Báo cáo gốc do hệ thống tạo (tiếng Anh)</summary>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-[12px] leading-relaxed fx-muted-2" style={{ fontFamily: "inherit" }}>{r.report_text}</pre>
        </details>
      )}

      <ReviewDialog gateId={r.id} open={reviewOpen} onOpenChange={setReviewOpen} />
    </div>
  );
}
