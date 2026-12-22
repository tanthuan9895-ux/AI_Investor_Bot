"use client";

import { useState } from "react";
import {
  CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Check, CircleHelp, CircleX, FlaskConical, Info, Lock, X } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { money } from "@/features/design-system/primitives";
import { FxFrame } from "./frame";
import {
  POLICY, SAMPLE_EXPERIMENTS, SAMPLE_LABEL, SAMPLE_LATEST_EXPERIMENT as L, SAMPLE_R_CURVE, type RPoint,
} from "./sample";

const S = ICON_STROKE;
const tone = (v: number | null) => (v == null || v === 0 ? "" : v > 0 ? "c-gain" : "c-loss");
const r1 = (v: number | null) => (v == null ? "—" : `${money(v, { d: 1 })} R`);

function Meters() {
  const total = SAMPLE_EXPERIMENTS.length;
  const passed = SAMPLE_EXPERIMENTS.filter((e) => e.verdict === "Đạt").length;
  const open = SAMPLE_EXPERIMENTS.filter((e) => e.verdict === "Chưa kết luận").length;
  return (
    <div className="fx-meters">
      <div className="fx-meter">
        <div className="fx-meter-top"><span>Vượt chiến lược gốc</span><span className="num">{passed} / {total}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${(passed / total) * 100}%` }} /></div>
      </div>
      <div className="fx-meter-sep" />
      <div className="fx-meter">
        <div className="fx-meter-top"><span>Chưa kết luận</span><span className="num">{open} / {total}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${(open / total) * 100}%` }} /></div>
      </div>
    </div>
  );
}

function LatestCard() {
  return (
    <section className="fx-card" aria-labelledby="latest">
      <div className="fx-card-head">
        <div className="fx-label" id="latest"><FlaskConical size={16} strokeWidth={S} className="c-ai" />Thí nghiệm gần nhất · {L.hypothesis}</div>
        <span className="fx-chip loss"><CircleX size={13} strokeWidth={S} />{L.verdict}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {L.changes.map((c) => <span key={c} className="fx-chip">{c}</span>)}
      </div>
      <p className="mt-3 text-[13px] leading-relaxed fx-muted-2">{L.rationale}</p>

      <div className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <div className="text-[13px] fx-muted-2">Ứng viên · sau phí</div>
          <div className={`fx-hero num ${tone(L.candidateR)}`} style={{ fontSize: 36, marginTop: 6 }}>{r1(L.candidateR)}</div>
        </div>
        <div>
          <div className="text-[13px] fx-muted-2">Chiến lược gốc v{L.baselineVersion}</div>
          <div className="fx-hero num fx-muted-2" style={{ fontSize: 36, marginTop: 6 }}>{r1(L.baselineR)}</div>
        </div>
      </div>

      <div className="fx-criteria" role="list" aria-label="Điều kiện đánh giá">
        {L.criteria.map((c) => (
          <div key={c.label} className="fx-criterion" role="listitem">
            <span role="img" className={`fx-check ${c.pass ? "pass" : "fail"}`} aria-label={c.pass ? "Đạt" : "Không đạt"}>
              {c.pass ? <Check size={13} strokeWidth={2.25} /> : <X size={13} strokeWidth={2.25} />}
            </span>
            <span className={c.pass ? "fx-muted-2" : undefined}>{c.label}</span>
            <span className="val num">
              <span className={c.pass ? undefined : "c-loss"}>{c.value}</span>
              <span className="req">{c.required}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function RTooltip({ active, payload }: { active?: boolean; payload?: { payload: RPoint }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  if (d.candidate == null) return <div className="fx-tip"><b>{d.label}</b>Giai đoạn kiểm tra kín — chưa mở</div>;
  return (
    <div className="fx-tip num">
      <b>{d.label}</b>
      Ứng viên <span className={tone(d.candidate)}>{r1(d.candidate)}</span><br />
      Gốc v{L.baselineVersion} <span className={tone(d.baseline)}>{r1(d.baseline)}</span>
    </div>
  );
}

function CurveCard() {
  const axis = { fill: "#80869c", fontSize: 12 };
  const firstSealed = SAMPLE_R_CURVE.find((p) => p.candidate == null)?.label;
  const last = SAMPLE_R_CURVE[SAMPLE_R_CURVE.length - 1].label;
  return (
    <section className="fx-card flex flex-col" aria-labelledby="curve">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg" id="curve">R tích lũy sau phí</h2>
        <div className="fx-legend">
          <span><i />Ứng viên {L.hypothesis}</span>
          <span><i className="dash" />Gốc v{L.baselineVersion}</span>
          <span><i className="hatch" />Kiểm tra kín</span>
        </div>
      </div>
      <div className="fx-caption mt-2">Theo quý · dữ liệu 07/2021 – 06/2026 · kịch bản chi phí thận trọng · 1 R = mức rủi ro của 1 lệnh</div>
      <div className="mt-4 min-h-[300px] flex-1" style={{ height: 300 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={SAMPLE_R_CURVE} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <pattern id="fx-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="2" height="6" fill="rgba(255,255,255,0.09)" />
              </pattern>
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="2 6" />
            <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval={3} dy={8} />
            <YAxis tick={axis} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => money(v, { d: 0 })} />
            {firstSealed && <ReferenceArea x1={firstSealed} x2={last} fill="url(#fx-hatch)" stroke="none" ifOverflow="extendDomain" />}
            <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" />
            <Tooltip cursor={{ stroke: "rgba(255,255,255,0.55)", strokeDasharray: "3 4" }}
              content={(p) => <RTooltip {...(p as object)} />} />
            <Line type="monotone" dataKey="baseline" stroke="#80869c" strokeWidth={2} strokeDasharray="5 5" dot={false}
              activeDot={{ r: 5, fill: "#07080e", stroke: "#80869c", strokeWidth: 2 }} isAnimationActive={false} />
            <Line type="monotone" dataKey="candidate" stroke="#f3f4f8" strokeWidth={2} dot={false}
              activeDot={{ r: 6, fill: "#07080e", stroke: "#f3f4f8", strokeWidth: 2 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex items-center gap-2 fx-caption"><Lock size={12} strokeWidth={S} />Dữ liệu từ 01/07/2026 được niêm phong, chỉ mở khi một ứng viên vượt mọi điều kiện.</div>
    </section>
  );
}

const FILTERS = ["Tất cả", "Bị loại", "Chưa kết luận", "Đạt"] as const;

function ListCard() {
  const [f, setF] = useState<(typeof FILTERS)[number]>("Tất cả");
  const rows = SAMPLE_EXPERIMENTS.filter((e) => f === "Tất cả" || e.verdict === f);
  return (
    <section className="fx-card" aria-labelledby="list">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title" id="list">Tất cả thí nghiệm</h2>
        <div className="fx-seg sm" role="tablist" aria-label="Lọc theo kết luận">
          {FILTERS.map((x) => (
            <button key={x} type="button" role="tab" aria-selected={f === x} data-active={f === x} onClick={() => setF(x)}>{x}</button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="fx-table">
          <thead>
            <tr>
              <th>Giả thuyết</th><th className="num">Lệnh</th><th className="num">Net R</th>
              <th className="num fx-hide-sm">So với gốc</th><th>Kết luận</th><th className="fx-hide-sm">Lý do chính</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="fx-muted" style={{ padding: "28px 0", textAlign: "center" }}>Không có thí nghiệm nào ở trạng thái này</td></tr>
            )}
            {rows.map((e) => (
              <tr key={e.id}>
                <td>
                  <div className="flex items-center gap-3">
                    <span className="fx-coin-mark" style={{ width: 34, height: 34 }}>{e.id}</span>
                    <span>{e.change}</span>
                  </div>
                </td>
                <td className="num">
                  {e.trades}
                  {e.trades < 100 && <div className="fx-caption c-warn">dưới 100</div>}
                </td>
                <td className={`num ${tone(e.netR)}`}>{r1(e.netR)}</td>
                <td className={`num fx-hide-sm ${tone(e.vsBase)}`}>{e.vsBase == null ? <span className="fx-muted">—</span> : money(e.vsBase)}</td>
                <td>
                  {e.verdict === "Bị loại" && <span className="fx-status c-loss"><CircleX size={14} strokeWidth={S} />Bị loại</span>}
                  {e.verdict === "Chưa kết luận" && <span className="fx-status c-warn"><CircleHelp size={14} strokeWidth={S} />Chưa kết luận</span>}
                </td>
                <td className="fx-muted-2 fx-hide-sm">{e.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PolicyStrip() {
  return (
    <section className="fx-card" aria-labelledby="policy">
      <div className="fx-card-head" style={{ minHeight: 0, marginBottom: 18 }}>
        <h2 className="fx-card-title" id="policy">Luật đánh giá <span className="fx-chip ai ml-2 align-middle">Giao thức v2</span></h2>
        <span className="fx-caption fx-hide-sm">AI chỉ tự chạy backtest · đổi chiến lược luôn do bạn quyết định</span>
      </div>
      <div className="fx-strip fx-strip-6">
        {POLICY.map(([k, v]) => (
          <div key={k}>
            <div className="fx-metric-label">{k}</div>
            <div className="mt-2 text-[16px] num">{v}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function PrototypeExperiments() {
  return (
    <FxFrame section="ai" activeHref="/strategy-lab/experiments">
      <span className="fx-sample"><Info size={13} strokeWidth={S} />{SAMPLE_LABEL}</span>
      <div className="fx-title-row">
        <div>
          <h1 className="fx-title">Thí nghiệm</h1>
          <div className="fx-subtitle">Mỗi thí nghiệm thử một thay đổi của chiến lược trên dữ liệu lịch sử, đánh giá sau phí.</div>
        </div>
        <Meters />
      </div>
      <div className="fx-grid-top">
        <LatestCard />
        <CurveCard />
      </div>
      <PolicyStrip />
      <ListCard />
    </FxFrame>
  );
}
