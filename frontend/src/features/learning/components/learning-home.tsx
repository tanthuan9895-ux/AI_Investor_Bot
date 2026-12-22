"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight, CircleCheck, CircleX, Compass, FlaskConical, Lightbulb, Sparkles, TrendingUp, type LucideIcon,
} from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { formatRelativeTime } from "@/lib/formatters";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useEdgeStudy, useInsights, useLearningExperiments, useLearningRuns, useProposals,
} from "../hooks/use-learning";
import type { ExperimentRow, InsightRow, ProposalRow } from "../api/learning-api";
import {
  confidenceLabel, criterionLabel, criterionValue, insightTitle, proposalStatus, requiredText, runStatus,
  runTypeLabel, toneText, verdictOf,
} from "../lib/labels";
import {
  answered, changeOf, criteriaOf, firstFailure, hypothesisOf, latestPerQuestion, passed, promising, rejected, running,
} from "../lib/research";
import { vi } from "../lib/translate";
import { Card, CardHead, Chip, Criteria, Dash, Empty, Failed, Meters, Rows } from "./ui";

const S = ICON_STROKE;
const EXPERIMENTS_HREF = "/strategy-lab/experiments";

/* ---------- AI headline ---------- */

function OrbitArt() {
  const rings = [0, 30, 60, 90, 120, 150];
  return (
    <svg viewBox="0 0 260 220" className="fx-ai-art" aria-hidden="true">
      <defs>
        <linearGradient id="learn-orbit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#9aa2ff" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#4b56c8" stopOpacity="0.15" />
        </linearGradient>
        <radialGradient id="learn-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#c9ceff" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#6f7aff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#6f7aff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="130" cy="110" r="70" fill="url(#learn-core)" opacity="0.55" />
      <g transform="translate(130 110)" fill="none" stroke="url(#learn-orbit)">
        {rings.map((deg, i) => (
          <ellipse key={deg} rx={96 - i * 4} ry={34 + i * 3} transform={`rotate(${deg})`} strokeWidth={i % 2 ? 1 : 1.75} opacity={0.9 - i * 0.08} />
        ))}
      </g>
      <circle cx="130" cy="110" r="5" fill="#ffffff" />
    </svg>
  );
}

function SummaryCard() {
  const ex = useLearningExperiments();
  const runs = useLearningRuns(5);
  const ins = useInsights({ limit: 200 });
  const list = ex.data?.experiments ?? [];
  const ok = list.filter(passed);
  const last = runs.data?.runs?.[0];
  const questions = latestPerQuestion(ins.data?.insights ?? []);

  return (
    <Card label="Kết luận hiện tại">
      <div className="fx-label"><Sparkles size={16} strokeWidth={S} className="c-ai" />Kết luận hiện tại</div>
      <div className="fx-ai-card">
        <OrbitArt />
        <div className="fx-ai-content">
          <div className="fx-label">Trí tuệ AI · chỉ nghiên cứu, không tự đổi chiến lược</div>
          {ex.isLoading ? <Skeleton className="mt-8 h-[40px] w-[120px] rounded-[10px]" /> :
            ex.isError ? <Failed what="kết quả thí nghiệm" retry={() => ex.refetch()} /> :
            list.length === 0 ? (
              <div className="fx-ai-text mt-auto pt-8">Chưa có thí nghiệm nào. AI tự chạy thí nghiệm backtest theo lịch học; kết quả sẽ hiện ở đây.</div>
            ) : (
              <>
                <div className="fx-ai-stat num"><FlaskConical size={22} strokeWidth={S} />{ok.length}/{list.length}</div>
                <div className="fx-ai-text">
                  thí nghiệm vượt mọi điều kiện so với chiến lược gốc.{" "}
                  {ok.length === 0
                    ? "Chưa có thay đổi nào được kiểm chứng, nên chiến lược đang chạy giữ nguyên."
                    : "Mỗi thay đổi đạt chỉ tạo một đề xuất — áp dụng hay không là quyết định của bạn."}
                </div>
              </>
            )}
          <Link href={EXPERIMENTS_HREF} className="fx-link mt-4">Xem thí nghiệm <ArrowRight size={14} strokeWidth={S} /></Link>
        </div>
      </div>
      <div className="mt-4">
        <div className="fx-kv">
          <span>Thí nghiệm đã thử (tính cả lần trước)</span>
          <span className="num">{ex.isLoading ? "…" : ex.data ? ex.data.experiments_tried : "—"}</span>
        </div>
        <div className="fx-kv">
          <span>Lần học gần nhất</span>
          <span>{runs.isLoading ? "…" : last ? <>{runTypeLabel(last.run_type)} · <span className={toneText(runStatus(last.status)[1])}>{runStatus(last.status)[0]}</span> · {formatRelativeTime(last.started_at)}</> : "Chưa có"}</span>
        </div>
        <div className="fx-kv">
          <span>Câu hỏi nghiên cứu đã có câu trả lời</span>
          <span className="num">{ins.isLoading ? "…" : ins.isError ? "—" : `${questions.filter(answered).length} / ${questions.length}`}</span>
        </div>
      </div>
    </Card>
  );
}

/* ---------- latest experiment ---------- */

function LatestExperimentCard() {
  const q = useLearningExperiments();
  const e = q.data?.experiments?.[0];
  const [label, tone] = e ? verdictOf(e.verdict, e.status) : ["", "neutral" as const];
  const Icon = tone === "gain" ? CircleCheck : tone === "loss" ? CircleX : FlaskConical;

  return (
    <Card label="Thí nghiệm gần nhất" className="flex flex-col">
      <CardHead title="Thí nghiệm gần nhất" lg>
        {e && <Chip tone={tone}><Icon size={13} strokeWidth={S} />{label}</Chip>}
      </CardHead>
      {q.isLoading ? <Rows n={5} /> : q.isError ? <Failed what="thí nghiệm" retry={() => q.refetch()} /> : !e ? (
        <div className="mt-4"><Empty title="Chưa có thí nghiệm nào" text="Thí nghiệm là backtest một thay đổi của chiến lược trên dữ liệu lịch sử, đánh giá sau phí thận trọng." /></div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="fx-chip ai">{hypothesisOf(e)}</span>
            <span className="fx-chip">{changeOf(e)}</span>
            {e.baseline_version != null && <span className="fx-caption">so với chiến lược gốc v{e.baseline_version}</span>}
          </div>
          {criteriaOf(e).length > 0 ? (
            <Criteria items={criteriaOf(e).map((c) => ({
              label: criterionLabel(c.criterion ?? ""), pass: !!c.pass, value: criterionValue(c.value), required: requiredText(c.required),
            }))} />
          ) : (
            <div className="mt-4"><Empty title="Chưa có tiêu chí đánh giá" text={e.error_message ?? "Thí nghiệm chưa chạy xong."} /></div>
          )}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
            <span className="fx-caption">Backtest · kịch bản chi phí thận trọng · {formatRelativeTime(e.completed_at ?? e.created_at)}</span>
            <Link href={EXPERIMENTS_HREF} className="fx-select">Tất cả thí nghiệm <ArrowRight size={12} strokeWidth={S} /></Link>
          </div>
        </>
      )}
    </Card>
  );
}

/* ---------- the six questions ---------- */

interface QA { icon: LucideIcon; q: string; a: ReactNode; href?: string; link?: string }

function failText(e: ExperimentRow): string {
  const f = firstFailure(e);
  if (!f) return "";
  return `${criterionLabel(f.criterion ?? "")} ${criterionValue(f.value)}, cần ${requiredText(f.required)}`;
}

function answers(ex: ExperimentRow[], pre: { id: string }[], ins: InsightRow[], props: ProposalRow[], edge: string | null): QA[] {
  const tried = new Set(ex.map(hypothesisOf));
  const queued = props.filter((p) => ["AUTO_APPROVED", "TESTING"].includes(p.status.toUpperCase()));
  const runningNow = ex.filter(running);
  const rej = ex.filter(rejected);
  const ok = ex.filter(passed);
  const prom = promising(ex);
  const rewrites = props.filter((p) => p.change_type === "STRATEGY_REWRITE" && p.status === "PENDING");
  const learned = latestPerQuestion(ins).filter((i) => answered(i) && i.confidence?.toUpperCase() === "HIGH" && i.category !== "EDGE_STUDY").slice(0, 2);

  return [
    {
      icon: Compass, q: "AI đang nghiên cứu gì?", href: EXPERIMENTS_HREF, link: "Thí nghiệm",
      a: pre.length === 0 ? "Chưa có giả thuyết nào được đăng ký trước." : (
        <>
          {pre.length} giả thuyết được đăng ký trước khi xem kết quả, đã thử {pre.filter((p) => tried.has(p.id)).length}.
          <div className="mt-2 flex flex-wrap gap-1.5">
            {pre.map((p) => <span key={p.id} className={tried.has(p.id) ? "fx-chip" : "fx-chip ai"} title={tried.has(p.id) ? "Đã thử" : "Chưa thử"}>{p.id}</span>)}
          </div>
        </>
      ),
    },
    {
      icon: FlaskConical, q: "Đang kiểm tra gì?", href: "/learning/proposals", link: "Đề xuất",
      a: <>
        {runningNow.length ? `${runningNow.length} thí nghiệm đang chạy: ${runningNow.map((e) => `${hypothesisOf(e)} (${changeOf(e)})`).join(", ")}.` : "Không có thí nghiệm nào đang chạy."}
        {queued.length > 0 && <> {queued.length} đề xuất đã được duyệt để backtest, chờ lượt chạy: {queued.map((p) => `#${p.id} ${vi(p.title)}`).join("; ")}.</>}
      </>,
    },
    {
      icon: Lightbulb, q: "AI đã học được gì?", href: "/learning/insights", link: "Nhận định",
      a: learned.length === 0 && !edge ? "Chưa có nhận định nào có độ tin cậy cao." : (
        <ul className="space-y-1.5">
          {learned.map((i) => <li key={i.id}><span className="fx-muted-2">{insightTitle(i)}:</span> {vi(i.description)}</li>)}
          {edge && <li><span className="fx-muted-2">Nghiên cứu lợi thế:</span> {vi(edge)}</li>}
        </ul>
      ),
    },
    {
      icon: CircleX, q: "Điều gì đã thất bại?", href: EXPERIMENTS_HREF, link: "Thí nghiệm",
      a: ex.length === 0 ? "Chưa có thí nghiệm nào để đánh giá." : rej.length === 0 ? "Chưa có thí nghiệm nào bị loại." : (
        <>
          <span className="c-loss">{rej.length}/{ex.length} thí nghiệm bị loại.</span>{" "}
          Gần nhất: {hypothesisOf(rej[0])} ({changeOf(rej[0])}) — {failText(rej[0])}.
        </>
      ),
    },
    {
      icon: TrendingUp, q: "Điều gì có vẻ hứa hẹn?", href: EXPERIMENTS_HREF, link: "Thí nghiệm",
      a: prom.length === 0 ? "Chưa có hướng nào có dấu hiệu tốt hơn chiến lược gốc." : (
        <>
          {hypothesisOf(prom[0])} ({changeOf(prom[0])}) {prom[0].verdict === "INCONCLUSIVE" ? "chưa kết luận" : "tốt hơn chiến lược gốc khi so theo tuần"} nhưng chưa đạt:{" "}
          {criteriaOf(prom[0]).filter((c) => !c.pass).map((c) => criterionLabel(c.criterion ?? "").replace(/^./, (x) => x.toLowerCase())).join(", ")}.
          <span className="fx-muted"> Chưa đủ để thay đổi chiến lược.</span>
        </>
      ),
    },
    {
      icon: CircleCheck, q: "Điều gì đã được kiểm chứng?", href: "/learning/proposals", link: "Đề xuất",
      a: ok.length === 0 ? "Chưa có thay đổi nào vượt đủ mọi điều kiện. Chiến lược đang chạy giữ nguyên." : (
        <>
          <span className="c-gain">{ok.length} thí nghiệm vượt mọi điều kiện:</span> {ok.map((e) => `${hypothesisOf(e)} (${changeOf(e)})`).join(", ")}.
          {rewrites.length > 0 && <> {rewrites.length} đề xuất đổi chiến lược đang chờ bạn quyết định.</>}
        </>
      ),
    },
  ];
}

function QuestionsCard() {
  const ex = useLearningExperiments();
  const ins = useInsights({ limit: 200 });
  const pr = useProposals(undefined, 100);
  const edge = useEdgeStudy();
  const loading = ex.isLoading || ins.isLoading || pr.isLoading;

  return (
    <Card label="Sáu câu hỏi về việc học">
      <CardHead title="AI đang làm gì">
        <span className="fx-caption fx-hide-sm">Chỉ dùng dữ liệu thật · backtest và giao dịch giả lập (PAPER)</span>
      </CardHead>
      {loading ? <Rows n={6} h={56} /> : ex.isError ? <Failed what="thí nghiệm" retry={() => ex.refetch()} /> : (
        <div className="mt-2">
          {answers(ex.data?.experiments ?? [], ex.data?.policy?.preregistered ?? [], ins.data?.insights ?? [], pr.data?.proposals ?? [],
            edge.data?.summary ?? null).map((x, i) => (
            <div key={x.q} className="flex items-start gap-3 py-4" style={{ borderTop: i ? "1px solid var(--fx-line)" : undefined }}>
              <span className="fx-row-icon dim"><x.icon size={16} strokeWidth={S} /></span>
              <div className="min-w-0 flex-1">
                <div className="text-[15px]">{x.q}</div>
                <div className="mt-1 text-[13px] leading-relaxed fx-muted-2">{x.a}</div>
              </div>
              {x.href && <Link href={x.href} className="fx-select fx-hide-sm flex-none">{x.link} <ArrowRight size={12} strokeWidth={S} /></Link>}
            </div>
          ))}
          {(ins.isError || pr.isError) && (
            <div className="fx-caption c-warn">Một phần dữ liệu (nhận định hoặc đề xuất) không tải được; câu trả lời có thể thiếu.</div>
          )}
        </div>
      )}
    </Card>
  );
}

/* ---------- latest insights + proposals ---------- */

function InsightsCard() {
  const q = useInsights({ limit: 200 });
  const rows = latestPerQuestion(q.data?.insights ?? []).slice(0, 6);
  return (
    <Card label="Nhận định mới nhất">
      <CardHead title="Nhận định mới nhất">
        <Link href="/learning/insights" className="fx-select">Xem tất cả <ArrowRight size={12} strokeWidth={S} /></Link>
      </CardHead>
      {q.isLoading ? <Rows /> : q.isError ? <Failed what="nhận định" retry={() => q.refetch()} /> :
        rows.length === 0 ? <div className="mt-4"><Empty title="Chưa có nhận định nào" text="Nhận định xuất hiện sau mỗi lần học hằng ngày, hằng tuần và hằng tháng." /></div> : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead><tr><th>Câu hỏi</th><th>Độ tin cậy</th><th className="num fx-hide-sm">Mẫu</th><th className="fx-hide-sm">Cập nhật</th></tr></thead>
              <tbody>
                {rows.map((i) => {
                  const [cl, ct] = confidenceLabel(i.confidence);
                  return (
                    <tr key={i.id}>
                      <td>
                        <div>{insightTitle(i)}</div>
                        {!answered(i) && <div className="fx-caption c-warn">Thiếu dữ liệu</div>}
                      </td>
                      <td><span className={`fx-status ${toneText(ct)}`}>{cl}</span></td>
                      <td className="num fx-hide-sm">{i.sample_size ? i.sample_size.toLocaleString("vi-VN") : <Dash />}</td>
                      <td className="fx-hide-sm fx-muted-2 whitespace-nowrap">{formatRelativeTime(i.created_at)}</td>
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

function ProposalsCard() {
  const q = useProposals(undefined, 100);
  const list = q.data?.proposals ?? [];
  const pending = list.filter((p) => p.status === "PENDING");
  const shown = [...pending, ...list.filter((p) => p.status !== "PENDING")].slice(0, 4);
  return (
    <Card label="Đề xuất chiến lược">
      <CardHead title="Đề xuất chiến lược">
        <Link href="/learning/proposals" className="fx-select">Xem tất cả <ArrowRight size={12} strokeWidth={S} /></Link>
      </CardHead>
      <div className="fx-caption mt-1">Áp dụng một chiến lược luôn do bạn quyết định. Không đề xuất nào được đưa vào giao dịch thật.</div>
      {q.isLoading ? <Rows n={3} /> : q.isError ? <Failed what="đề xuất" retry={() => q.refetch()} /> :
        shown.length === 0 ? <div className="mt-4"><Empty title="Chưa có đề xuất nào" /></div> : (
          <div className="mt-2">
            {shown.map((p, i) => {
              const [label, tone] = proposalStatus(p.status);
              return (
                <Link key={p.id} href="/learning/proposals" className="flex items-center gap-3 py-3 hover:opacity-90"
                  style={{ borderTop: i ? "1px solid var(--fx-line)" : undefined }}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px]">{vi(p.title)}</div>
                    <div className="fx-caption">#{p.id} · {formatRelativeTime(p.created_at)}</div>
                  </div>
                  <span className={`fx-status ${toneText(tone)}`}>{label}</span>
                </Link>
              );
            })}
          </div>
        )}
    </Card>
  );
}

/* ---------- page ---------- */

export function LearningHome() {
  const ex = useLearningExperiments();
  const pr = useProposals(undefined, 100);
  const list = ex.data?.experiments ?? [];
  const props = pr.data?.proposals ?? [];
  const ok = list.filter(passed).length;
  const pending = props.filter((p) => p.status === "PENDING").length;

  return (
    <>
      <div className="fx-title-row">
        <div>
          <h1 className="fx-title">Tổng quan học máy</h1>
          <div className="fx-subtitle">AI nghiên cứu chiến lược trên dữ liệu lịch sử và giao dịch giả lập. Mọi thay đổi chiến lược do bạn quyết định.</div>
        </div>
        <Meters items={[
          { label: "Thí nghiệm đạt", value: ex.data ? `${ok} / ${list.length}` : "— / —", fill: list.length ? (ok / list.length) * 100 : 0,
            hint: "Số thí nghiệm vượt mọi điều kiện / số thí nghiệm gần đây" },
          { label: "Đề xuất chờ bạn", value: pr.data ? `${pending} / ${props.length}` : "— / —", fill: props.length ? (pending / props.length) * 100 : 0,
            hint: "Đề xuất đang chờ bạn quyết định / tổng số đề xuất" },
        ]} />
      </div>
      <div className="fx-grid-top">
        <SummaryCard />
        <LatestExperimentCard />
      </div>
      <QuestionsCard />
      <div className="fx-grid-bottom">
        <InsightsCard />
        <ProposalsCard />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
        <Link href="/learning/patterns" className="fx-link fx-muted-2">Quy luật từ kết quả lệnh <ArrowRight size={14} strokeWidth={S} /></Link>
        <Link href="/learning/reports" className="fx-link fx-muted-2">Báo cáo các lần học <ArrowRight size={14} strokeWidth={S} /></Link>
        <Link href="/learning/insights" className="fx-link fx-muted-2">Nhận định <ArrowRight size={14} strokeWidth={S} /></Link>
      </div>
    </>
  );
}

