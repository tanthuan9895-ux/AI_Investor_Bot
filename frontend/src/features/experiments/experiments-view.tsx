"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Check, CircleHelp, CircleX, FlaskConical, Inbox, Lock, X, CircleCheck, Loader2 } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet } from "@/lib/api/client";
import { CHART } from "@/lib/chart-theme";
import { formatRelativeTime } from "@/lib/formatters";
import { money, pct, toneClass } from "@/lib/num";
import { coinBase } from "@/lib/trading-labels";
import { criterionLabel } from "@/features/overview/describe";
import {
  SCENARIO_LABEL, criteriaOf, describeOverrides, hypothesisOf, overridesOf, quarterLabel, rationaleOf, requiredText,
  type Experiment, type ExperimentsResponse, type Policy,
} from "./model";

const S = ICON_STROKE;
const AXIS = { fill: CHART.text, fontSize: 12 };

const VERDICT: Record<string, { label: string; cls: string; Icon: typeof CircleX }> = {
  VALIDATED: { label: "Đạt", cls: "c-gain", Icon: CircleCheck },
  ACCEPTED: { label: "Đạt", cls: "c-gain", Icon: CircleCheck },
  REJECTED: { label: "Bị loại", cls: "c-loss", Icon: CircleX },
  INCONCLUSIVE: { label: "Chưa kết luận", cls: "c-warn", Icon: CircleHelp },
};

function verdictOf(e: Experiment) {
  if (e.status === "FAILED") return { label: "Lỗi khi chạy", cls: "c-loss", Icon: AlertTriangle };
  if (!e.verdict) return { label: "Đang chạy", cls: "fx-muted-2", Icon: Loader2 };
  return VERDICT[e.verdict] ?? { label: e.verdict, cls: "fx-muted-2", Icon: CircleHelp };
}

const r1 = (v: number | null | undefined) => (v == null ? "—" : `${money(v, { d: 1 })} R`);

function fmtValue(v: Criterion["value"], criterion: string): string {
  if (v == null) return "—";
  if (typeof v === "boolean") return v ? "có" : "không";
  if (typeof v === "string") return v;
  if (/share of/i.test(criterion)) return pct(v * 100, { d: 0 });
  if (/symbols with|trades/i.test(criterion)) return money(v, { sign: false, d: 0 });
  if (/net R/i.test(criterion)) return `${money(v, { d: 1 })} R`;
  return money(v, { sign: /paired|lower bound/i.test(criterion), d: Number.isInteger(v) ? 0 : 2 });
}
type Criterion = NonNullable<Experiment["reasons"]>[number];

/** Shares are shown as %, so their requirement is too ("≥ 0,5" → "≥ 50%"). */
function requiredFor(c: Criterion): string {
  const m = /share of/i.test(c.criterion ?? "") && c.required?.match(/^(>=|>)\s*([\d.]+)$/);
  return m ? `${m[1] === ">=" ? "≥" : ">"} ${pct(Number(m[2]) * 100, { d: 0 })}` : requiredText(c.required);
}

function useExperimentsData() {
  return useQuery({
    queryKey: ["learning", "experiments", "summary"],
    queryFn: () => apiGet<ExperimentsResponse>("/api/learning/experiments", { limit: "20" }),
    refetchInterval: 60_000,
  });
}

/* ---------- pieces ---------- */

function Meters({ list }: { list: Experiment[] }) {
  const total = list.length;
  const passed = list.filter((e) => e.verdict === "VALIDATED" || e.verdict === "ACCEPTED").length;
  const open = list.filter((e) => e.verdict === "INCONCLUSIVE").length;
  const w = (x: number) => `${total ? (x / total) * 100 : 0}%`;
  return (
    <div className="fx-meters">
      <div className="fx-meter">
        <div className="fx-meter-top"><span>Vượt chiến lược gốc</span><span className="num">{passed} / {total}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: w(passed) }} /></div>
      </div>
      <div className="fx-meter-sep" />
      <div className="fx-meter">
        <div className="fx-meter-top"><span>Chưa kết luận</span><span className="num">{open} / {total}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: w(open) }} /></div>
      </div>
    </div>
  );
}

function SelectedCard({ e, policy }: { e: Experiment; policy: Policy }) {
  const sc = e.dev_results?.scenario ?? policy.scenario;
  const cand = e.dev_results?.candidate?.scenarios?.[sc];
  const base = e.dev_results?.baseline?.scenarios?.[sc];
  const h = hypothesisOf(e);
  const v = verdictOf(e);
  const changes = describeOverrides(overridesOf(e));
  const rationale = rationaleOf(h ?? undefined, policy);
  const crit = criteriaOf(e);

  return (
    <section className="fx-card" aria-label="Thí nghiệm đang xem">
      <div className="fx-card-head">
        <div className="fx-label"><FlaskConical size={16} strokeWidth={S} className="c-ai" />Thí nghiệm #{e.id}{h && ` · ${h}`}</div>
        <span className={`fx-status ${v.cls}`}><v.Icon size={14} strokeWidth={S} />{v.label}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {changes.map((c) => <span key={c} className="fx-chip">{c}</span>)}
      </div>
      {rationale && <p className="mt-3 text-[13px] leading-relaxed fx-muted-2">{rationale}</p>}
      <div className="fx-caption mt-2">
        So với chiến lược gốc v{e.baseline_version}
        {e.candidate_version != null && <> · ứng viên v{e.candidate_version} chỉ chạy backtest, chưa từng giao dịch</>}
        {e.created_at && <> · {formatRelativeTime(e.created_at)}</>}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <div className="text-[13px] fx-muted-2">Ứng viên · {SCENARIO_LABEL[sc] ?? sc}</div>
          <div className={`fx-hero num ${toneClass(cand?.net_r)}`} style={{ fontSize: 34, marginTop: 6 }}>{r1(cand?.net_r)}</div>
          <div className="fx-caption num">{cand ? `${cand.trades} lệnh · PF ${money(cand.profit_factor, { sign: false })}` : "—"}</div>
        </div>
        <div>
          <div className="text-[13px] fx-muted-2">Chiến lược gốc v{e.baseline_version}</div>
          <div className="fx-hero num fx-muted-2" style={{ fontSize: 34, marginTop: 6 }}>{r1(base?.net_r)}</div>
          <div className="fx-caption num">{base ? `${base.trades} lệnh · PF ${money(base.profit_factor, { sign: false })}` : "—"}</div>
        </div>
      </div>

      {crit.length > 0 ? (
        <div className="fx-criteria" role="list" aria-label="Điều kiện đánh giá">
          {crit.map((c) => (
            <div key={c.criterion} className="fx-criterion" role="listitem">
              <span role="img" className={`fx-check ${c.pass ? "pass" : "fail"}`} aria-label={c.pass ? "Đạt" : "Không đạt"}>
                {c.pass ? <Check size={13} strokeWidth={2.25} /> : <X size={13} strokeWidth={2.25} />}
              </span>
              <span className={c.pass ? "fx-muted-2" : undefined} title={c.criterion}>{criterionLabel(c.criterion!)}</span>
              <span className="val num">
                <span className={c.pass ? undefined : "c-loss"}>{fmtValue(c.value, c.criterion!)}</span>
                <span className="req">cần {requiredFor(c)}</span>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-[13px] fx-muted">Chưa có kết quả đánh giá.</p>
      )}
      {e.rewrite_proposal_id && (
        <Link href="/learning/proposals" className="fx-link mt-4">Đề xuất đổi chiến lược #{e.rewrite_proposal_id} đang chờ bạn quyết định →</Link>
      )}
      {e.error_message && <p className="mt-3 text-[12px] c-loss" title={e.error_message}>Lỗi: {e.error_message}</p>}
    </section>
  );
}

function QuarterTooltip({ active, payload }: { active?: boolean; payload?: { payload: { label: string; r: number | null } }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="fx-tip num">
      <b className={toneClass(d.r)}>{d.r == null ? "Niêm phong" : r1(d.r)}</b>
      {d.label}{d.r == null && " · chưa mở"}
    </div>
  );
}

function QuartersCard({ e, policy }: { e: Experiment; policy: Policy }) {
  const sc = e.dev_results?.scenario ?? policy.scenario;
  const q = e.dev_results?.quarters ?? {};
  const data = Object.keys(q).sort().map((k) => ({ label: quarterLabel(k), r: q[k] }));
  const pos = data.filter((d) => d.r > 0).length;
  const coins = e.dev_results?.candidate?.scenarios?.[sc]?.by_symbol ?? {};

  return (
    <section className="fx-card flex flex-col" aria-label="Kết quả theo quý">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Net R theo quý</h2>
        <div className="fx-legend">
          <span><i style={{ background: CHART.gain }} />Quý có lời</span>
          <span><i style={{ background: CHART.loss }} />Quý lỗ</span>
        </div>
      </div>
      <div className="fx-caption mt-2">
        Ứng viên · {SCENARIO_LABEL[sc] ?? sc} · {data.length ? `${pos}/${data.length} quý có lời` : "chưa có dữ liệu"} · 1 R = mức rủi ro của 1 lệnh
      </div>
      <div className="mt-4 min-h-[220px] flex-1" style={{ height: 220 }}>
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-[18px] text-[13px] fx-muted" style={{ background: "rgba(255,255,255,0.02)" }}>
            Thí nghiệm này chưa có kết quả theo quý
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" vertical={false} />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} dy={8} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} tickFormatter={(v: number) => money(v, { d: 0 })} />
              <ReferenceLine y={0} stroke={CHART.zero} />
              <Tooltip cursor={{ fill: CHART.cursor }} content={(p) => <QuarterTooltip {...(p as object)} />} />
              <Bar dataKey="r" radius={[4, 4, 4, 4]} maxBarSize={18} isAnimationActive={false}>
                {data.map((d) => <Cell key={d.label} fill={d.r >= 0 ? CHART.gain : CHART.loss} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
      {Object.keys(coins).length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
          {Object.entries(coins).map(([sym, c]) => (
            <div key={sym} className="fx-kv" style={{ borderTop: 0 }}>
              <span>{coinBase(sym)}</span>
              <span className={`num ${toneClass(c.net_r)}`}>{r1(c.net_r)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2 fx-caption">
        <Lock size={12} strokeWidth={S} />
        Dữ liệu từ {new Date(policy.holdout_start).toLocaleDateString("vi-VN", { timeZone: "UTC" })} được niêm phong; chỉ mở khi một ứng viên vượt mọi điều kiện.
      </div>
    </section>
  );
}

function PolicyStrip({ policy }: { policy: Policy }) {
  const items: [string, string][] = [
    ["Số lệnh tối thiểu", `${policy.min_dev_trades} lệnh`],
    ["Mức ý nghĩa thống kê", `α ${money(policy.alpha, { sign: false, d: 2 })}`],
    ["Số coin có lời tối thiểu", `${policy.min_positive_symbols} / 4`],
    ["Tỉ lệ quý có lời tối thiểu", pct(policy.min_positive_period_share * 100, { d: 0 })],
    ["Chi phí áp dụng", (SCENARIO_LABEL[policy.scenario] ?? policy.scenario).replace(/^./, (c) => c.toUpperCase())],
    ["Dữ liệu kiểm tra kín", `Từ ${new Date(policy.holdout_start).toLocaleDateString("vi-VN", { timeZone: "UTC" })} · đã mở ${policy.holdout_looks} lần`],
  ];
  return (
    <section className="fx-card" aria-label="Luật đánh giá">
      <div className="fx-card-head" style={{ minHeight: 0, marginBottom: 18 }}>
        <h2 className="fx-card-title">Luật đánh giá <span className="fx-chip ai ml-2 align-middle">Giao thức v{policy.protocol}</span></h2>
        <span className="fx-caption fx-hide-sm">AI chỉ tự chạy backtest · đổi chiến lược luôn do bạn quyết định</span>
      </div>
      <div className="fx-strip fx-strip-6">
        {items.map(([k, v]) => (
          <div key={k}>
            <div className="fx-metric-label">{k}</div>
            <div className="mt-2 text-[15px] num">{v}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

const FILTERS = [["ALL", "Tất cả"], ["REJECTED", "Bị loại"], ["INCONCLUSIVE", "Chưa kết luận"], ["PASSED", "Đạt"]] as const;

function ListCard({ list, policy, selected, onSelect }: {
  list: Experiment[]; policy: Policy; selected: number | null; onSelect: (id: number) => void;
}) {
  const [f, setF] = useState<(typeof FILTERS)[number][0]>("ALL");
  const rows = list.filter((e) => f === "ALL" || (f === "PASSED" ? e.verdict === "VALIDATED" || e.verdict === "ACCEPTED" : e.verdict === f));
  return (
    <section className="fx-card" aria-label="Tất cả thí nghiệm">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title">Tất cả thí nghiệm</h2>
        <div className="fx-seg sm" role="tablist" aria-label="Lọc theo kết luận">
          {FILTERS.map(([v, l]) => (
            <button key={v} type="button" role="tab" aria-selected={f === v} data-active={f === v} onClick={() => setF(v)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="fx-table">
          <thead>
            <tr>
              <th>Thay đổi thử nghiệm</th><th className="num">Lệnh</th><th className="num">Net R</th>
              <th className="num fx-hide-sm">Hơn gốc / tuần</th><th>Kết luận</th><th className="fx-hide-sm">Lý do chính</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="fx-muted" style={{ padding: "28px 0", textAlign: "center" }}>Không có thí nghiệm nào ở trạng thái này</td></tr>
            )}
            {rows.map((e) => {
              const sc = e.dev_results?.scenario ?? policy.scenario;
              const c = e.dev_results?.candidate?.scenarios?.[sc];
              const diff = e.dev_results?.paired_test?.diff_r_per_week ?? null;
              const fail = criteriaOf(e).find((x) => x.pass === false);
              const v = verdictOf(e);
              const h = hypothesisOf(e);
              return (
                <tr key={e.id} onClick={() => onSelect(e.id)} className="cursor-pointer"
                  style={selected === e.id ? { background: "rgba(255,255,255,0.03)" } : undefined}>
                  <td>
                    <button type="button" className="flex items-center gap-3 text-left" onClick={() => onSelect(e.id)} aria-pressed={selected === e.id}>
                      <span className="fx-coin-mark" style={{ width: 34, height: 34 }}>{h ?? `#${e.id}`}</span>
                      <span>{describeOverrides(overridesOf(e)).join(" · ") || e.description}</span>
                    </button>
                  </td>
                  <td className="num">
                    {c ? c.trades : "—"}
                    {c && c.trades < policy.min_dev_trades && <div className="fx-caption c-warn">dưới {policy.min_dev_trades}</div>}
                  </td>
                  <td className={`num ${toneClass(c?.net_r)}`}>{r1(c?.net_r)}</td>
                  <td className={`num fx-hide-sm ${toneClass(diff)}`}>{diff == null ? <span className="fx-muted">—</span> : `${money(diff, { d: 2 })} R`}</td>
                  <td><span className={`fx-status ${v.cls}`}><v.Icon size={14} strokeWidth={S} />{v.label}</span></td>
                  <td className="fx-muted-2 fx-hide-sm">{fail?.criterion ? criterionLabel(fail.criterion) : e.verdict === "INCONCLUSIVE" ? "Chưa đủ bằng chứng" : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------- page ---------- */

export function ExperimentsView() {
  const q = useExperimentsData();
  const [sel, setSel] = useState<number | null>(null);
  const list = useMemo(() => q.data?.experiments ?? [], [q.data]);
  const current = list.find((e) => e.id === sel) ?? list[0];

  return (
    <>
      <PageHeader
        title="Thí nghiệm"
        subtitle="AI tự chạy backtest để thử từng thay đổi của chiến lược trên dữ liệu lịch sử, đánh giá sau phí. Kết quả xấu vẫn được giữ nguyên để bạn xem."
        actions={q.data ? <Meters list={list} /> : undefined}
      />
      {q.isLoading ? (
        <div className="fx-grid-top"><Skeleton className="h-[520px] rounded-[24px]" /><Skeleton className="h-[520px] rounded-[24px]" /></div>
      ) : q.isError || !q.data ? (
        <div className="fx-card flex flex-col items-start gap-2 text-[13px]">
          <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được thí nghiệm</span>
          <button type="button" className="fx-select" onClick={() => q.refetch()}>Thử lại</button>
        </div>
      ) : list.length === 0 ? (
        <div className="fx-card flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
          <span className="fx-row-icon dim"><Inbox size={16} strokeWidth={S} /></span>
          <div className="text-[15px]">Chưa có thí nghiệm nào</div>
          <div className="max-w-[460px] text-[13px] fx-muted">AI sẽ tự chạy các giả thuyết đã đăng ký trước theo lịch học hằng tuần.</div>
        </div>
      ) : (
        <>
          <div className="fx-grid-top">
            {current && <SelectedCard e={current} policy={q.data.policy} />}
            {current && <QuartersCard e={current} policy={q.data.policy} />}
          </div>
          <PolicyStrip policy={q.data.policy} />
          <ListCard list={list} policy={q.data.policy} selected={current?.id ?? null}
            onSelect={(id) => { setSel(id); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
        </>
      )}
    </>
  );
}
