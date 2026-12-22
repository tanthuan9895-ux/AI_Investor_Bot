"use client";

import { useState, type ReactNode } from "react";
import { CircleCheck, CircleX, FlaskConical, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { formatRelativeTime } from "@/lib/formatters";
import { dayTime } from "@/lib/num";
import { PageHeader } from "@/components/layout/page-header";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useApproveProposal, useProposals, useRejectProposal } from "../hooks/use-learning";
import type { ProposalRow } from "../api/learning-api";
import {
  PROPOSAL_GROUPS, changeTypeLabel, confidenceLabel, describeOverrides, inGroup, periodLabel, proposalStatus,
  reviewerLabel, symbolsLabel, type ProposalGroup,
} from "../lib/labels";
import { limitationsOf, vi } from "../lib/translate";
import { Bullets, Card, CardHead, Chip, Disclosure, Empty, Failed, Meters, Rows, SampleWarn, Seg } from "./ui";

const S = ICON_STROKE;
const isRewrite = (p: ProposalRow) => p.change_type?.toUpperCase() === "STRATEGY_REWRITE";

/* ---------- owner decision dialog ---------- */

function ReviewDialog({ p, mode, onClose }: { p: ProposalRow; mode: "approve" | "reject"; onClose: () => void }) {
  const [note, setNote] = useState("");
  const approve = useApproveProposal();
  const reject = useRejectProposal();
  const m = mode === "approve" ? approve : reject;
  const rewrite = isRewrite(p);

  const submit = () =>
    m.mutate({ id: p.id, body: { reviewed_by: "user", note: note.trim() || undefined } }, { onSuccess: onClose });

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !m.isPending) onClose(); }}>
      <DialogContent className="gap-4 sm:max-w-md">
        <DialogHeader className="space-y-1">
          <DialogTitle>
            {mode === "reject" ? "Loại đề xuất" : rewrite ? "Đồng ý áp dụng thay đổi" : "Duyệt để thử nghiệm"}
          </DialogTitle>
          <DialogDescription>#{p.id} · {vi(p.title)}</DialogDescription>
        </DialogHeader>
        <div className="rounded-[12px] px-3 py-2.5 text-[13px] leading-relaxed c-warn" style={{ background: "rgba(251,191,36,0.08)" }}>
          {mode === "reject"
            ? "Đề xuất sẽ chuyển sang “Bị loại” và không được thử nghiệm. Chiến lược đang chạy không đổi."
            : rewrite
              ? "Chỉ ghi nhận quyết định của bạn. Việc tạo và kích hoạt phiên bản chiến lược mới là một bước riêng; sau đó vẫn chỉ giao dịch giả lập (PAPER). Không có gì được đưa vào giao dịch thật."
              : "Chỉ chạy thử nghiệm (backtest). Chiến lược đang chạy không thay đổi và không có giao dịch thật nào."}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="review-note" className="text-[12px] fx-muted-2">Ghi chú (không bắt buộc)</label>
          <textarea id="review-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={mode === "reject" ? "Vì sao bạn loại đề xuất này?" : "Vì sao bạn đồng ý?"}
            className="w-full rounded-[12px] border border-line bg-surface px-3 py-2 text-[13px] text-fg outline-none placeholder:text-fg-3 focus-visible:border-line-strong" />
        </div>
        {m.isError && <p className="text-[12px] c-loss" role="alert">Không gửi được quyết định: {m.error?.message ?? "lỗi không rõ"}</p>}
        <DialogFooter className="gap-1.5">
          <Button variant="outline" size="sm" onClick={onClose} disabled={m.isPending}>Huỷ</Button>
          <Button variant={mode === "reject" ? "destructive" : "default"} size="sm" onClick={submit} disabled={m.isPending}>
            {m.isPending ? "Đang gửi…" : mode === "reject" ? "Loại đề xuất" : rewrite ? "Đồng ý" : "Duyệt thử nghiệm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- proposal card ---------- */

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-3" style={{ borderTop: "1px solid var(--fx-line)" }}>
      <div className="text-[12px] fx-muted">{label}</div>
      <div className="mt-1 text-[13px] leading-relaxed">{children}</div>
    </div>
  );
}

function ProposalCard({ p }: { p: ProposalRow }) {
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const [sl, st] = proposalStatus(p.status);
  const [cl, ct] = confidenceLabel(p.confidence);
  const overrides = describeOverrides(p.experiment_spec?.overrides);
  const lim = limitationsOf(p.limitations);
  const pending = p.status.toUpperCase() === "PENDING";
  const rewrite = isRewrite(p);

  return (
    <Card className="flex flex-col" label={vi(p.title)}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={st}>{sl}</Chip>
        <Chip tone={rewrite ? "ai" : "neutral"}>{changeTypeLabel(p.change_type)}</Chip>
        {p.confidence && <Chip tone={ct}>{cl}</Chip>}
        <span className="fx-caption ml-auto">#{p.id}{p.run_id ? ` · lần học #${p.run_id}` : ""} · {formatRelativeTime(p.created_at)}</span>
      </div>
      <h3 className="fx-card-title mt-3">{vi(p.title)}</h3>
      {p.description && <p className="mt-2 text-[13px] leading-relaxed fx-muted-2">{vi(p.description)}</p>}

      <div className="fx-criteria" style={{ padding: "2px 18px" }}>
        {p.rationale && <Section label="Bằng chứng">{vi(p.rationale)}</Section>}
        {(p.proposed_change || overrides.length > 0) && (
          <Section label="Thay đổi đề xuất">
            {overrides.length > 0 && <div className="mb-1.5 flex flex-wrap gap-1.5">{overrides.map((o) => <span key={o} className="fx-chip">{o}</span>)}</div>}
            {p.proposed_change && <span className="fx-muted-2">{vi(p.proposed_change)}</span>}
          </Section>
        )}
        {p.validation_experiment && <Section label="Cách kiểm chứng">{vi(p.validation_experiment)}</Section>}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] fx-muted">
        <span>Mẫu: <span className="num fx-muted-2">{p.sample_size ? p.sample_size.toLocaleString("vi-VN") : "—"}</span></span>
        <SampleWarn trades={p.sample_size || null} short unit="mẫu" />
        {p.symbols && <span>Coin: {symbolsLabel(p.symbols)}</span>}
        {(p.period_start || p.period_end) && <span>Giai đoạn: {periodLabel(p.period_start, p.period_end)}</span>}
      </div>
      {lim.length > 0 && <div className="mt-3"><Disclosure label={`Giới hạn (${lim.length})`}><Bullets items={lim} /></Disclosure></div>}

      {p.reviewed_by && (
        <div className="mt-3 flex items-start gap-2 text-[12px] fx-muted-2">
          {p.status === "REJECTED" ? <CircleX size={14} strokeWidth={S} className="c-loss mt-0.5 flex-none" />
            : <CircleCheck size={14} strokeWidth={S} className="mt-0.5 flex-none" />}
          <span>
            Quyết định: {reviewerLabel(p.reviewed_by)}{p.reviewed_at && <> · {dayTime(p.reviewed_at)} UTC</>}
            {p.review_note && <> — “{vi(p.review_note)}”</>}
          </span>
        </div>
      )}

      {pending && (
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap gap-2 pt-3" style={{ borderTop: "1px solid var(--fx-line)" }}>
            <button type="button" className="fx-select" onClick={() => setDialog("approve")}>
              {rewrite ? <UserCheck size={14} strokeWidth={S} /> : <FlaskConical size={14} strokeWidth={S} />}
              {rewrite ? "Đồng ý áp dụng" : "Duyệt để thử nghiệm"}
            </button>
            <button type="button" className="fx-select c-loss" onClick={() => setDialog("reject")}>
              <CircleX size={14} strokeWidth={S} />Loại
            </button>
          </div>
          <div className="fx-caption mt-2">
            {rewrite ? "Quyết định của bạn. Không có gì được đưa vào giao dịch thật." : "Duyệt chỉ chạy thử nghiệm, không đổi chiến lược đang chạy."}
          </div>
        </div>
      )}
      {dialog && <ReviewDialog p={p} mode={dialog} onClose={() => setDialog(null)} />}
    </Card>
  );
}

/* ---------- policy ---------- */

function PolicyCard() {
  const items = [
    { icon: FlaskConical, title: "AI được tự làm", text: "Đề xuất thí nghiệm hợp lệ được tự duyệt để chạy backtest. Kết quả luôn hiện ở đây, kể cả khi thất bại." },
    { icon: UserCheck, title: "Cần bạn quyết định", text: "Đổi chiến lược và mọi đề xuất đang chờ. Áp dụng một chiến lược luôn là quyết định của bạn." },
    { icon: Lock, title: "Không bao giờ", text: "Không đề xuất nào tự thay đổi chiến lược đang chạy hay được đưa vào giao dịch thật. Hệ thống chỉ giao dịch giả lập (PAPER)." },
  ];
  return (
    <Card label="Quyền quyết định">
      <CardHead title={<span className="inline-flex items-center gap-2"><ShieldCheck size={18} strokeWidth={S} />Quyền quyết định</span>} />
      <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
        {items.map((x) => (
          <div key={x.title} className="flex gap-3">
            <span className="fx-row-icon dim"><x.icon size={16} strokeWidth={S} /></span>
            <div>
              <div className="text-[14px]">{x.title}</div>
              <div className="mt-1 text-[12px] leading-relaxed fx-muted-2">{x.text}</div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ---------- page ---------- */

export function ProposalsView() {
  const [group, setGroup] = useState<ProposalGroup>("all");
  const q = useProposals(undefined, 100);
  const all = q.data?.proposals ?? [];
  const list = all.filter((p) => inGroup(p.status, group));
  const pending = all.filter((p) => inGroup(p.status, "pending")).length;
  const testing = all.filter((p) => inGroup(p.status, "testing")).length;

  return (
    <>
      <PageHeader title="Đề xuất chiến lược" subtitle="Thay đổi do AI đề xuất từ bằng chứng. AI chỉ được tự chạy thí nghiệm; áp dụng chiến lược là quyết định của bạn."
        actions={
          <Meters items={[
            { label: "Chờ bạn", value: q.data ? `${pending} / ${all.length}` : "— / —", fill: all.length ? (pending / all.length) * 100 : 0,
              hint: "Đề xuất đang chờ bạn quyết định / tổng số đề xuất" },
            { label: "Đang thử", value: q.data ? `${testing} / ${all.length}` : "— / —", fill: all.length ? (testing / all.length) * 100 : 0,
              hint: "Đề xuất đã duyệt để backtest hoặc đang thử nghiệm" },
          ]} />
        } />
      <PolicyCard />
      <Card label="Lọc đề xuất">
        <CardHead title="Tất cả đề xuất">
          <Seg value={group} onChange={setGroup} label="Lọc theo trạng thái"
            options={PROPOSAL_GROUPS.map((g) => ({
              value: g.value,
              label: q.data ? `${g.label} (${all.filter((p) => inGroup(p.status, g.value)).length})` : g.label,
            }))} />
        </CardHead>
        <div className="fx-caption mt-1">Đề xuất bị loại hoặc không đạt vẫn được giữ lại cùng lý do, để không thử lại điều đã thất bại.</div>
      </Card>
      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2"><Rows n={1} h={320} /><Rows n={1} h={320} /></div>
      ) : q.isError ? (
        <Card><Failed what="đề xuất" retry={() => q.refetch()} /></Card>
      ) : list.length === 0 ? (
        <Card><Empty title={all.length === 0 ? "Chưa có đề xuất nào" : "Không có đề xuất nào ở trạng thái này"}
          text={all.length === 0 ? "Đề xuất được tạo trong các lần học khi bằng chứng đủ mạnh." : undefined} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {list.map((p) => <ProposalCard key={p.id} p={p} />)}
        </div>
      )}
    </>
  );
}
