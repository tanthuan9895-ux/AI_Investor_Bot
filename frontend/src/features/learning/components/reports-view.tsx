"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { formatRelativeTime } from "@/lib/formatters";
import { dayTime, money, pct, rMultiple, toneClass } from "@/lib/num";
import { PageHeader } from "@/components/layout/page-header";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { LearningRun } from "@/types";
import {
  useInsights, useLearningRunDetail, useLearningRuns, useProposals, useTriggerLearning,
} from "../hooks/use-learning";
import {
  confidenceLabel, duration, insightTitle, proposalStatus, runStatus, runTypeLabel, toneText,
} from "../lib/labels";
import { vi } from "../lib/translate";
import { Card, CardHead, Dash, Disclosure, Empty, Failed, Meters, Rows, SampleWarn, Seg } from "./ui";

const S = ICON_STROKE;
const TYPES = [
  { value: "daily", label: "Hằng ngày" },
  { value: "weekly", label: "Hằng tuần" },
  { value: "monthly", label: "Hằng tháng" },
] as const;
type RunKind = (typeof TYPES)[number]["value"];

/* ---------- manual run ---------- */

function RunDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<RunKind>("daily");
  const m = useTriggerLearning();
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !m.isPending) onClose(); }}>
      <DialogContent className="gap-4 sm:max-w-md">
        <DialogHeader className="space-y-1">
          <DialogTitle>Chạy phân tích ngay</DialogTitle>
          <DialogDescription>
            Phân tích dữ liệu giao dịch gần đây, tạo nhận định và đề xuất. Không thay đổi chiến lược, không mở lệnh. Có thể mất vài phút.
          </DialogDescription>
        </DialogHeader>
        <Seg value={kind} onChange={setKind} options={TYPES} label="Loại phân tích" small={false} />
        {m.isError && <p className="text-[12px] c-loss" role="alert">Không chạy được: {m.error?.message ?? "lỗi không rõ"}</p>}
        {m.isSuccess && <p className="text-[12px] c-gain" role="status">Đã chạy xong lần học #{m.data.run_id}.</p>}
        <DialogFooter className="gap-1.5">
          <Button variant="outline" size="sm" onClick={onClose} disabled={m.isPending}>{m.isSuccess ? "Đóng" : "Huỷ"}</Button>
          {!m.isSuccess && (
            <Button size="sm" onClick={() => m.mutate(kind)} disabled={m.isPending}>
              {m.isPending ? "Đang phân tích…" : "Chạy"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- run detail ---------- */

function RunDetail({ run }: { run: LearningRun }) {
  const d = useLearningRunDetail(run.id);
  const ins = useInsights({ run_id: run.id, limit: 50 });
  const pr = useProposals(undefined, 100);
  const props = (pr.data?.proposals ?? []).filter((p) => p.run_id === run.id);
  const insights = ins.data?.insights ?? [];

  return (
    <div className="grid grid-cols-1 gap-5 rounded-[18px] p-5 lg:grid-cols-2" style={{ background: "var(--fx-card-2)" }}>
      {d.data?.error_message && (
        <div className="lg:col-span-2 text-[13px] c-loss" role="alert">Lỗi của lần chạy: {d.data.error_message}</div>
      )}
      <div>
        <div className="text-[14px]">Nhận định của lần này ({run.insights_generated})</div>
        {ins.isLoading ? <Rows n={3} h={36} /> : ins.isError ? <Failed what="nhận định" retry={() => ins.refetch()} /> :
          insights.length === 0 ? <div className="mt-2 text-[12px] fx-muted">Không có nhận định nào.</div> : (
            <ul className="mt-2 space-y-3">
              {insights.map((i) => {
                const [cl, ct] = confidenceLabel(i.confidence);
                return (
                  <li key={i.id} className="text-[13px] leading-relaxed">
                    <div className="flex flex-wrap items-center gap-2"><span>{insightTitle(i)}</span><span className={`text-[12px] ${toneText(ct)}`}>{cl}</span></div>
                    <div className="text-[12px] fx-muted-2">{vi(i.description)}</div>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      <div>
        <div className="text-[14px]">Đề xuất của lần này ({run.proposals_generated})</div>
        {pr.isLoading ? <Rows n={2} h={36} /> : pr.isError ? <Failed what="đề xuất" retry={() => pr.refetch()} /> :
          props.length === 0 ? <div className="mt-2 text-[12px] fx-muted">Không có đề xuất nào.</div> : (
            <ul className="mt-2 space-y-2">
              {props.map((p) => {
                const [sl, st] = proposalStatus(p.status);
                return (
                  <li key={p.id} className="flex items-start justify-between gap-3 text-[13px]">
                    <span>#{p.id} {vi(p.title)}</span>
                    <span className={`fx-status ${toneText(st)}`}>{sl}</span>
                  </li>
                );
              })}
            </ul>
          )}
        <div className="mt-5">
          {d.isLoading ? <Rows n={1} h={20} /> : d.isError ? <Failed what="báo cáo gốc" retry={() => d.refetch()} /> :
            d.data?.report_summary ? (
              <Disclosure label="Báo cáo gốc do hệ thống tạo (tiếng Anh)">
                <pre className="max-h-[320px] overflow-auto whitespace-pre-wrap rounded-[12px] p-3 text-[12px] leading-relaxed fx-muted-2"
                  style={{ background: "var(--fx-card)", fontFamily: "inherit" }}>{d.data.report_summary}</pre>
              </Disclosure>
            ) : <div className="text-[12px] fx-muted">Lần chạy này không có báo cáo văn bản.</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------- runs table ---------- */

/** A run over zero trades reports 0 for its ratios; show "—" instead. */
const hasTrades = (r: LearningRun) => r.total_trades > 0;

function RunsCard() {
  const [open, setOpen] = useState<number | null>(null);
  const q = useLearningRuns(100);
  const runs = q.data?.runs ?? [];

  return (
    <Card label="Các lần học">
      <CardHead title="Các lần học" />
      <div className="fx-caption mt-1">Số liệu tính trên lệnh giả lập đã đóng tại thời điểm chạy · bấm một dòng để xem nhận định, đề xuất và báo cáo gốc</div>
      {q.isLoading ? <Rows n={6} /> : q.isError ? <Failed what="các lần học" retry={() => q.refetch()} /> :
        runs.length === 0 ? (
          <div className="mt-4"><Empty title="Chưa có lần học nào" text="Lần học chạy tự động theo lịch hằng ngày, hằng tuần, hằng tháng; bạn cũng có thể chạy ngay bằng nút ở trên." /></div>
        ) : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Lần học</th><th>Trạng thái</th><th className="num">Lệnh</th><th className="num">Tỉ lệ thắng</th>
                  <th className="num fx-hide-sm">Profit Factor</th><th className="num fx-hide-sm">Kỳ vọng</th><th className="num fx-hide-sm">Lời/lỗ ròng</th>
                  <th className="num fx-hide-sm">Nhận định</th><th className="num fx-hide-sm">Đề xuất</th><th className="fx-hide-sm">Thời lượng</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => {
                  const [sl, st] = runStatus(r.status);
                  const isOpen = open === r.id;
                  const t = hasTrades(r);
                  return (
                    <Fragment key={r.id}>
                      <tr className="cursor-pointer hover:bg-[rgba(255,255,255,0.02)]" onClick={() => setOpen(isOpen ? null : r.id)}>
                        <td>
                          <div className="flex items-center gap-2">
                            <button type="button" className="fx-ghost-btn" aria-expanded={isOpen} aria-label={isOpen ? "Thu gọn" : "Xem chi tiết"}
                              onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : r.id); }}>
                              {isOpen ? <ChevronDown size={16} strokeWidth={S} /> : <ChevronRight size={16} strokeWidth={S} />}
                            </button>
                            <div>
                              <div className="whitespace-nowrap">{runTypeLabel(r.run_type)} <span className="fx-muted">#{r.id}</span></div>
                              <div className="fx-caption whitespace-nowrap" title={`${dayTime(r.started_at)} UTC`}>{formatRelativeTime(r.started_at)}</div>
                            </div>
                          </div>
                        </td>
                        <td><span className={`fx-status ${toneText(st)}`}>{sl}</span></td>
                        <td className="num">{r.total_trades}{t && <div><SampleWarn trades={r.total_trades} short /></div>}</td>
                        {/* ratios are null from the API when the run had no closed trade */}
                        <td className="num">{r.win_rate == null ? <Dash /> : pct(r.win_rate)}</td>
                        <td className="num fx-hide-sm">{r.profit_factor == null ? <Dash /> : money(r.profit_factor, { sign: false, d: 2 })}</td>
                        <td className={`num fx-hide-sm ${toneClass(r.expectancy_r)}`}>{r.expectancy_r == null ? <Dash /> : rMultiple(r.expectancy_r, true)}</td>
                        <td className={`num fx-hide-sm ${t ? toneClass(r.net_pnl) : ""}`}>{t && r.net_pnl != null ? `${money(r.net_pnl)} USDT` : <Dash />}</td>
                        <td className="num fx-hide-sm">{r.insights_generated}</td>
                        <td className="num fx-hide-sm">{r.proposals_generated}</td>
                        <td className="fx-hide-sm fx-muted-2 whitespace-nowrap">{duration(r.started_at, r.completed_at) ?? (r.completed_at ? "—" : "Đang chạy")}</td>
                      </tr>
                      {isOpen && (
                        <tr><td colSpan={10} style={{ borderTop: 0, paddingTop: 0 }}><RunDetail run={r} /></td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
    </Card>
  );
}

/* ---------- page ---------- */

export function ReportsView() {
  const [dialog, setDialog] = useState(false);
  const q = useLearningRuns(100);
  const runs = q.data?.runs ?? [];
  const done = runs.filter((r) => r.status === "COMPLETED").length;
  const failed = runs.filter((r) => r.status === "FAILED").length;

  return (
    <>
      <PageHeader title="Báo cáo học máy" subtitle="Các lần phân tích hằng ngày, hằng tuần, hằng tháng. Mỗi lần chỉ phân tích và đề xuất, không thay đổi chiến lược."
        actions={
          <>
            <Meters items={[
              { label: "Hoàn tất", value: q.data ? `${done} / ${runs.length}` : "— / —", fill: runs.length ? (done / runs.length) * 100 : 0,
                hint: failed ? `${failed} lần chạy thất bại` : "Lần chạy hoàn tất / tổng số lần chạy gần đây" },
            ]} />
            <button type="button" className="fx-select" onClick={() => setDialog(true)}><Play size={14} strokeWidth={S} />Chạy phân tích</button>
          </>
        } />
      <RunsCard />
      {dialog && <RunDialog onClose={() => setDialog(false)} />}
    </>
  );
}
