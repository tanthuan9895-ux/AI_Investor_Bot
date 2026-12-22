"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CircleCheck, CircleHelp, CircleX, FlaskConical, History, Layers, Lightbulb, ShieldCheck } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money } from "@/lib/num";
import { chronological } from "@/lib/series";
import { strategyLong } from "@/lib/strategy-label";
import { Skeleton } from "@/components/ui/skeleton";
import type { StrategyExperiment } from "../api/strategy-api";
import {
  useEdgeStudy, useForwardPaper, useGateReports, useStrategyConfig, useStrategyExperiments,
} from "../hooks/use-strategies";
import {
  EXPERIMENT_VERDICT, criterionLabel, edgeEventLabel, edgeVerdict, overrideChips, shortRuleText, thresholdsFromCriteria,
} from "../lib/labels";
import { Card, Empty, Failed } from "./fx-bits";
import { VerdictChip } from "./quality-gate-panel";

const S = ICON_STROKE;
const bar = (v: number | null | undefined, max: number) => (v == null || !max ? 0 : Math.min(100, (v / max) * 100));

/* ---------- title meters ---------- */

export function TrialMeters() {
  const q = useForwardPaper(undefined, 90);
  const gate = thresholdsFromCriteria(useGateReports(10).data?.reports[0]?.criteria);
  const last = useMemo(() => {
    const s = chronological(q.data?.snapshots, (x) => x.date);
    return s.length ? s[s.length - 1] : null;
  }, [q.data]);
  const days = last?.days_running ?? null;
  const trades = last?.total_trades ?? null;
  return (
    <div className="fx-meters" aria-label="Tiến độ chạy thử">
      <div className="fx-meter" title="Số ngày chạy thử PAPER / số ngày cổng chất lượng yêu cầu">
        <div className="fx-meter-top"><span>Ngày chạy thử</span><span className="num">{days ?? "—"} / {gate.minForwardDays}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${bar(days, gate.minForwardDays)}%` }} /></div>
      </div>
      <div className="fx-meter-sep" />
      <div className="fx-meter" title="Lệnh giả lập đã đóng / số lệnh cổng chất lượng yêu cầu">
        <div className="fx-meter-top"><span>Lệnh đã đóng</span><span className="num">{trades ?? "—"} / {gate.minTrades}</span></div>
        <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${bar(trades, gate.minTrades)}%` }} /></div>
      </div>
    </div>
  );
}

/* ---------- active strategy ---------- */

export function ActiveStrategyCard() {
  const cfg = useStrategyConfig();
  const gate = useGateReports(1);
  const c = cfg.data;
  const g = gate.data?.reports?.[0];
  const sma = c?.strategy_type === "SMA_TREND";
  const short = sma && !!c?.allow_short && !!c?.short_module;

  return (
    <Card className="flex flex-col" label="Chiến lược đang chạy">
      <div className="fx-card-head">
        <div className="fx-label"><Layers size={16} strokeWidth={S} />Chiến lược đang chạy</div>
        <span className="fx-chip warn">PAPER</span>
      </div>
      {cfg.isLoading ? <Skeleton className="mt-4 h-[180px] w-full rounded-[18px]" /> :
        cfg.isError || !c ? <Failed what="chiến lược đang chạy" retry={() => cfg.refetch()} /> : (
          <>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="fx-hero num" style={{ marginTop: 0 }}>v{c.version}</span>
              {c.is_active && <span className="fx-chip gain"><CircleCheck size={13} strokeWidth={S} />Đang chạy</span>}
            </div>
            <div className="mt-2 text-[17px] leading-snug">{strategyLong(c.name)}</div>
            <div className="mt-4">
              {sma ? (
                <>
                  <div className="fx-kv"><span>Long</span><span className="text-right">Đóng cửa ngày trên SMA{c.sma_length ?? "—"}, thoát khi về dưới</span></div>
                  <div className="fx-kv"><span>Short giả định</span>
                    <span className="text-right">{!short ? "Không dùng" : `RS-1 khi ${shortRuleText(c.short_rules)?.regime ?? "—"}`}</span></div>
                </>
              ) : (
                <div className="fx-kv"><span>Loại</span><span>{c.strategy_type ?? "PULLBACK"}</span></div>
              )}
              <div className="fx-kv"><span>Vị thế mở tối đa</span>
                <span className="num">{c.max_concurrent_positions} · mỗi vị thế ≤ {c.max_position_pct == null ? "—" : `${money(c.max_position_pct, { sign: false, d: 0 })}%`} vốn</span></div>
              <div className="fx-kv"><span>Cổng chất lượng gần nhất</span>
                <span>{gate.isLoading ? "…" : g ? <span className="inline-flex items-center gap-2"><span className="fx-caption">#{g.id} · v{g.strategy_version}</span><VerdictChip status={g.overall_status} /></span> : "Chưa có"}</span></div>
            </div>
            <div className="mt-auto flex flex-wrap gap-4 pt-4">
              <Link href="/strategy-lab/versions" className="fx-link">Xem toàn bộ tham số <ArrowRight size={14} strokeWidth={S} /></Link>
              <Link href="/strategy-lab/quality-gate" className="fx-link">Cổng chất lượng <ArrowRight size={14} strokeWidth={S} /></Link>
            </div>
          </>
        )}
    </Card>
  );
}

/* ---------- edge study ---------- */

export function EdgeStudyCard({ activeVersion }: { activeVersion?: number }) {
  const q = useEdgeStudy();
  const study = q.data?.study ?? null;
  const events = Object.keys(study?.results ?? {});
  const order = ["SIGNAL", "PULLBACK", "TREND"];
  events.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  const [ev, setEv] = useState<string | null>(null);
  const cur = ev && events.includes(ev) ? ev : events[0];
  const rows = cur ? Object.entries(study?.results?.[cur] ?? {}) : [];
  const fmtBps = (v: number | null | undefined) => (v == null ? "—" : money(v, { d: 1 }));
  const monthYear = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
  };
  const period = study?.period_start && study?.period_end ? `${monthYear(study.period_start)} – ${monthYear(study.period_end)}` : null;

  return (
    <Card label="Nghiên cứu lợi thế">
      <div className="fx-card-head flex-wrap">
        <div className="fx-label"><Lightbulb size={16} strokeWidth={S} className="c-ai" />Nghiên cứu lợi thế</div>
        {events.length > 1 && (
          <div className="fx-seg sm max-w-full overflow-x-auto" role="tablist" aria-label="Loại sự kiện">
            {events.map((e) => (
              <button key={e} type="button" role="tab" aria-selected={cur === e} data-active={cur === e} onClick={() => setEv(e)}>{edgeEventLabel(e)}</button>
            ))}
          </div>
        )}
      </div>
      {q.isLoading ? <Skeleton className="mt-4 h-[180px] w-full rounded-[18px]" /> :
        q.isError ? <Failed what="nghiên cứu lợi thế" retry={() => q.refetch()} /> :
        !study || rows.length === 0 ? (
          <div className="mt-4"><Empty title="Chưa có nghiên cứu lợi thế" text="Nghiên cứu so sánh lợi nhuận sau tín hiệu với các lần vào lệnh ngẫu nhiên cùng hướng." /></div>
        ) : (
          <>
            <p className="mt-2 text-[13px] leading-relaxed fx-muted-2">
              Lợi nhuận sau sự kiện trừ đi lợi nhuận của các lần vào lệnh ngẫu nhiên cùng hướng. Dương nghĩa là có lợi thế;
              cần vượt cả chi phí khứ hồi {study.round_trip_cost_bps == null ? "—" : `${money(study.round_trip_cost_bps, { sign: false, d: 1 })} bps`}.
            </p>
            {study.strategy_version != null && activeVersion != null && study.strategy_version !== activeVersion && (
              <div className="mt-2 fx-chip warn">Nghiên cứu cho v{study.strategy_version}, không phải phiên bản đang chạy v{activeVersion}</div>
            )}
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="fx-table">
                <thead>
                  <tr><th>Giữ</th><th className="num">Lợi thế</th><th className="num fx-hide-sm">Tin cậy 95%</th><th>Kết luận</th></tr>
                </thead>
                <tbody>
                  {rows.map(([h, r]) => {
                    const v = edgeVerdict(r.verdict);
                    return (
                      <tr key={h}>
                        <td className="whitespace-nowrap" title={`${money(r.n, { sign: false, d: 0 })} sự kiện`}>{h.replace("h", " giờ")}</td>
                        <td className="num">{fmtBps(r.edge_bps)}</td>
                        <td className="num fx-hide-sm fx-muted-2">{fmtBps(r.ci_low_bps)} … {fmtBps(r.ci_high_bps)}</td>
                        <td><span className={`fx-status ${v.tone ? `c-${v.tone}` : ""}`}>{v.label}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="fx-caption mt-3">
              {period && <>Giai đoạn phát triển {period} · </>}{rows[0] && <>khoảng {money(rows[0][1].n, { sign: false, d: 0 })} sự kiện mỗi dòng · </>}cập nhật {dayTime(q.data?.created_at)} UTC · đơn vị bps = phần vạn (0,01%)
            </div>
          </>
        )}
    </Card>
  );
}

/* ---------- candidates ---------- */

const hypothesisOf = (e: StrategyExperiment) => e.reasons?.find((r) => r.hypothesis)?.hypothesis ?? `#${e.id}`;
const firstFailure = (e: StrategyExperiment) => e.reasons?.find((r) => r.criterion && r.pass === false) ?? null;

export function CandidatesCard() {
  const q = useStrategyExperiments(20);
  const list = q.data?.experiments ?? [];
  const running = list.filter((e) => !e.verdict && e.status !== "FAILED");
  const shown = list.slice(0, 5);
  const passed = list.filter((e) => e.verdict === "VALIDATED" || e.verdict === "ACCEPTED").length;

  return (
    <Card label="Ứng viên đang được đánh giá">
      <div className="fx-card-head flex-wrap">
        <div className="fx-label"><FlaskConical size={16} strokeWidth={S} className="c-ai" />Ứng viên được đánh giá</div>
        {list.length > 0 && <span className="fx-caption num">{passed}/{list.length} vượt chiến lược gốc{running.length > 0 && ` · ${running.length} đang chạy`}</span>}
      </div>
      {q.isLoading ? <div className="mt-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[44px] w-full rounded-[12px]" />)}</div> :
        q.isError ? <Failed what="danh sách thí nghiệm" retry={() => q.refetch()} /> :
        list.length === 0 ? (
          <div className="mt-4"><Empty title="Chưa có ứng viên nào" text="AI tự chạy thí nghiệm theo lịch học. Mỗi thí nghiệm là một phiên bản ứng viên được backtest sau phí." /></div>
        ) : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead><tr><th>Ứng viên</th><th className="fx-hide-sm">Thay đổi</th><th>Kết luận</th></tr></thead>
              <tbody>
                {shown.map((e) => {
                  const v = e.verdict ? EXPERIMENT_VERDICT[e.verdict] : null;
                  const Icon = v?.tone === "gain" ? CircleCheck : v?.tone === "loss" ? CircleX : CircleHelp;
                  const f = firstFailure(e);
                  return (
                    <tr key={e.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="fx-coin-mark" style={{ width: 34, height: 34 }}>{hypothesisOf(e)}</span>
                          <span className="num">
                            v{e.candidate_version ?? "—"}
                            <span className="block fx-caption">so với v{e.baseline_version ?? "—"}</span>
                          </span>
                        </div>
                      </td>
                      <td className="fx-hide-sm">
                        <div className="flex flex-wrap gap-1.5">{overrideChips(e.description).map((c) => <span key={c} className="fx-chip">{c}</span>)}</div>
                      </td>
                      <td>
                        {v ? <span className={`fx-status c-${v.tone}`}><Icon size={14} strokeWidth={S} />{v.label}</span>
                          : <span className="fx-status fx-muted-2"><History size={14} strokeWidth={S} />{e.status === "FAILED" ? "Lỗi khi chạy" : "Đang chạy"}</span>}
                        {f?.criterion && <div className="fx-caption mt-0.5">{criterionLabel(f.criterion)}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      <Link href="/strategy-lab/experiments" className="fx-link mt-4">Xem mọi thí nghiệm <ArrowRight size={14} strokeWidth={S} /></Link>
    </Card>
  );
}

/* ---------- section links ---------- */

const LINKS = [
  { href: "/strategy-lab/experiments", title: "Thí nghiệm", text: "Ứng viên do AI đề xuất, đánh giá sau phí so với chiến lược gốc.", Icon: FlaskConical },
  { href: "/strategy-lab/backtests", title: "Backtest", text: "Chạy mô phỏng trên dữ liệu quá khứ và xem kết quả sau phí.", Icon: History },
  { href: "/strategy-lab/quality-gate", title: "Cổng chất lượng", text: "Kiểm tra hệ thống và kết quả chạy thử trước mọi quyết định.", Icon: ShieldCheck },
  { href: "/strategy-lab/versions", title: "Phiên bản chiến lược", text: "Tham số của phiên bản đang chạy và các phiên bản đã thử.", Icon: Layers },
];

export function SectionLinks() {
  return (
    <nav aria-label="Các trang trong khám phá chiến lược" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {LINKS.map(({ href, title, text, Icon }) => (
        <Link key={href} href={href} className="fx-card group flex flex-col gap-2 transition-colors hover:bg-[var(--fx-card-2)]" style={{ padding: "20px 22px" }}>
          <span className="flex items-center justify-between">
            <span className="fx-label"><Icon size={16} strokeWidth={S} />{title}</span>
            <ArrowRight size={16} strokeWidth={S} className="fx-muted transition-transform group-hover:translate-x-0.5" />
          </span>
          <span className="text-[13px] leading-relaxed fx-muted-2">{text}</span>
        </Link>
      ))}
    </nav>
  );
}
