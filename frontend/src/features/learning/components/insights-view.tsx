"use client";

import { useMemo, useState } from "react";
import { Lightbulb } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { formatRelativeTime } from "@/lib/formatters";
import { money, toneClass } from "@/lib/num";
import { PageHeader } from "@/components/layout/page-header";
import { useEdgeStudy, useInsights } from "../hooks/use-learning";
import type { EdgeCell, InsightRow } from "../api/learning-api";
import {
  categoryLabel, confidenceLabel, insightQuestion, insightStatus, insightTitle, periodLabel, sourceLabel, type Tone,
} from "../lib/labels";
import { answered, latestPerQuestion } from "../lib/research";
import { EDGE_VERDICT, limitationsOf, untranslated, vi } from "../lib/translate";
import { Bullets, Card, CardHead, Chip, Dash, Disclosure, Empty, Failed, Meters, Rows, SampleWarn, Seg } from "./ui";

const S = ICON_STROKE;

/* ---------- edge study ---------- */

const GROUP: Record<string, string> = {
  SIGNAL: "Tín hiệu của chiến lược",
  PULLBACK: "Mọi điểm hồi (pullback)",
  TREND: "Mọi thời điểm có xu hướng",
};
const VERDICT_TONE: Record<string, Tone> = {
  EDGE_COVERS_COSTS: "gain", EDGE_BELOW_COSTS: "warn", NO_EDGE_AFTER_COSTS: "loss", UNCLEAR: "neutral",
};
const bps = (v: number | null | undefined) => (v == null ? "—" : money(v, { d: 2 }));

function EdgeStudyCard() {
  const q = useEdgeStudy();
  const st = q.data?.study;
  const rows: [string, string, EdgeCell][] = [];
  for (const [g, hz] of Object.entries(st?.results ?? {})) {
    for (const [h, c] of Object.entries(hz)) rows.push([g, h, c]);
  }
  const order = (g: string) => ["SIGNAL", "PULLBACK", "TREND"].indexOf(g);
  rows.sort((a, b) => order(a[0]) - order(b[0]) || parseInt(a[1]) - parseInt(b[1]));

  return (
    <Card label="Nghiên cứu lợi thế">
      <CardHead title="Tín hiệu có tốt hơn vào lệnh ngẫu nhiên không?">
        {st?.strategy_version != null && <span className="fx-caption">Chiến lược v{st.strategy_version}</span>}
      </CardHead>
      <div className="fx-caption mt-1">
        Nghiên cứu lợi thế · {periodLabel(st?.period_start, st?.period_end)}
        {st?.round_trip_cost_bps != null && <> · chi phí một lượt mua–bán {money(st.round_trip_cost_bps, { sign: false, d: 1 })} bps</>}
        {q.data?.created_at && <> · {formatRelativeTime(q.data.created_at)}</>}
      </div>
      {q.isLoading ? <Rows n={4} /> : q.isError ? <Failed what="nghiên cứu lợi thế" retry={() => q.refetch()} /> :
        !st || rows.length === 0 ? (
          <div className="mt-4"><Empty title="Chưa có nghiên cứu lợi thế" text="Nghiên cứu so sánh lợi nhuận sau tín hiệu với vào lệnh ngẫu nhiên cùng hướng, trên giai đoạn phát triển." /></div>
        ) : (
          <>
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="fx-table">
                <thead>
                  <tr>
                    <th>Nhóm sự kiện</th><th>Khung</th><th className="num">Lợi thế (bps)</th>
                    <th className="num fx-hide-sm">Khoảng tin cậy 95%</th><th className="num fx-hide-sm">Số sự kiện</th><th>Kết luận</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([g, h, c]) => (
                    <tr key={`${g}-${h}`}>
                      <td>{GROUP[g] ?? g}</td>
                      <td className="fx-muted-2">{h}</td>
                      <td className={`num ${toneClass(c.edge_bps)}`}>{bps(c.edge_bps)}</td>
                      <td className="num fx-hide-sm fx-muted-2">[{bps(c.ci_low_bps)}; {bps(c.ci_high_bps)}]</td>
                      <td className="num fx-hide-sm">{c.n != null ? c.n.toLocaleString("vi-VN") : <Dash />}</td>
                      <td><Chip tone={VERDICT_TONE[c.verdict] ?? "neutral"}>{EDGE_VERDICT[c.verdict] ?? c.verdict}</Chip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="fx-caption mt-3">
              Lợi thế = lợi nhuận sau sự kiện trừ lợi nhuận vào lệnh ngẫu nhiên cùng hướng, đơn vị bps (0,01%). {st.method ? vi(st.method) + "." : ""}
            </div>
          </>
        )}
    </Card>
  );
}

/* ---------- insight card ---------- */

function InsightCard({ i }: { i: InsightRow }) {
  const [cl, ct] = confidenceLabel(i.confidence);
  const status = insightStatus(i.details?.status);
  const question = insightQuestion(i);
  const lim = limitationsOf(i.details?.limitations ?? i.limitations ?? null);
  const sources = i.details?.data_provenance ?? [];
  const original = !untranslated(i.description) ? i.description : null;

  return (
    <Card className="flex flex-col gap-3" label={insightTitle(i)}>
      <div className="flex flex-wrap items-center gap-2">
        <Lightbulb size={16} strokeWidth={S} className="c-ai" aria-hidden />
        <Chip>{categoryLabel(i.category)}</Chip>
        <Chip tone={ct}>{cl}</Chip>
        {status && status[1] === "warn" && <Chip tone="warn">{status[0]}</Chip>}
        <span className="fx-caption ml-auto">{i.run_id ? `Lần học #${i.run_id} · ` : ""}{formatRelativeTime(i.created_at)}</span>
      </div>
      <div>
        <h3 className="fx-card-title">{insightTitle(i)}</h3>
        {question && <div className="fx-caption mt-1">{question}</div>}
      </div>
      <p className="text-[13px] leading-relaxed">{vi(i.description) || <Dash />}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] fx-muted">
        <span>Mẫu: <span className="num fx-muted-2">{i.sample_size ? i.sample_size.toLocaleString("vi-VN") : "—"}</span></span>
        <SampleWarn trades={i.sample_size || null} short unit="mẫu" />
        {(i.period_start || i.period_end) && <span>Giai đoạn: {periodLabel(i.period_start, i.period_end)}</span>}
        {sources.length > 0 && <span>Nguồn: {sources.map(sourceLabel).join(", ")}</span>}
        {i.metric_value != null && i.category === "EDGE_STUDY" && (
          <span title="Cận dưới tốt nhất của khoảng tin cậy, đơn vị bps">Cận dưới tốt nhất: <span className={`num ${toneClass(i.metric_value)}`}>{money(i.metric_value, { d: 2 })} bps</span></span>
        )}
      </div>
      {(lim.length > 0 || original) && (
        <div className="mt-auto flex flex-col gap-2 pt-1">
          {lim.length > 0 && <Disclosure label={`Giới hạn của kết luận (${lim.length})`}><Bullets items={lim} /></Disclosure>}
          {original && (
            <Disclosure label="Nguyên văn từ hệ thống (tiếng Anh)">
              <p className="whitespace-pre-wrap text-[12px] leading-relaxed fx-muted-2">{i.description}</p>
            </Disclosure>
          )}
        </div>
      )}
    </Card>
  );
}

/* ---------- page ---------- */

type View = "latest" | "all";
const VIEWS = [{ value: "latest", label: "Mới nhất mỗi câu hỏi" }, { value: "all", label: "Tất cả các lần học" }] as const;

export function InsightsView() {
  const [view, setView] = useState<View>("latest");
  const [cat, setCat] = useState("all");
  const q = useInsights({ limit: 200 });
  const all = useMemo(() => q.data?.insights ?? [], [q.data]);
  const latest = useMemo(() => latestPerQuestion(all), [all]);
  const cats = useMemo(() => Array.from(new Set(all.map((i) => i.category))), [all]);
  const list = (view === "latest" ? latest : [...all].sort((a, b) => b.id - a.id)).filter((i) => cat === "all" || i.category === cat);
  const ok = latest.filter(answered).length;
  const high = latest.filter((i) => i.confidence?.toUpperCase() === "HIGH").length;

  return (
    <>
      <PageHeader title="Nhận định" subtitle="Câu trả lời có bằng chứng cho từng câu hỏi nghiên cứu, kèm giới hạn của chúng. AI không tự đổi chiến lược."
        actions={
          <Meters items={[
            { label: "Đã có câu trả lời", value: q.data ? `${ok} / ${latest.length}` : "— / —", fill: latest.length ? (ok / latest.length) * 100 : 0,
              hint: "Câu hỏi nghiên cứu đã có câu trả lời / tổng số câu hỏi" },
            { label: "Tin cậy cao", value: q.data ? `${high} / ${latest.length}` : "— / —", fill: latest.length ? (high / latest.length) * 100 : 0,
              hint: "Câu trả lời mới nhất có độ tin cậy cao / tổng số câu hỏi" },
          ]} />
        } />
      <EdgeStudyCard />
      <Card label="Danh sách nhận định">
        <CardHead title="Câu hỏi nghiên cứu">
          <div className="flex flex-wrap items-center gap-2">
            <Seg value={view} onChange={setView} options={VIEWS} label="Cách hiển thị" />
            {cats.length > 1 && (
              <Seg value={cat} onChange={setCat} label="Lọc theo nhóm"
                options={[{ value: "all", label: "Tất cả" }, ...cats.map((c) => ({ value: c, label: categoryLabel(c) }))]} />
            )}
          </div>
        </CardHead>
        <div className="fx-caption mt-1">
          {view === "latest" ? "Mỗi câu hỏi chỉ hiện câu trả lời của lần học gần nhất." : "Mọi câu trả lời, mới nhất trước, để xem kết luận thay đổi ra sao qua các lần học."}
        </div>
      </Card>
      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2"><Rows n={2} h={220} /><Rows n={2} h={220} /></div>
      ) : q.isError ? (
        <Card><Failed what="nhận định" retry={() => q.refetch()} /></Card>
      ) : list.length === 0 ? (
        <Card><Empty title="Chưa có nhận định nào" text="Nhận định được tạo sau mỗi lần học hằng ngày, hằng tuần, hằng tháng (xem Báo cáo học máy)." /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {list.map((i) => <InsightCard key={i.id} i={i} />)}
        </div>
      )}
    </>
  );
}
