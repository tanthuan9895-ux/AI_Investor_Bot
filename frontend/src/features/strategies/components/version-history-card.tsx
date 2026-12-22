"use client";

import { useMemo } from "react";
import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime } from "@/lib/num";
import { strategyLong } from "@/lib/strategy-label";
import { Skeleton } from "@/components/ui/skeleton";
import { useStrategyExperiments, useStrategyVersions } from "../hooks/use-strategies";
import { EXPERIMENT_VERDICT, overrideChips, versionRoleLabel } from "../lib/labels";
import { Card, Empty, Failed } from "./fx-bits";

const S = ICON_STROKE;

/** Every stored strategy version (GET /api/trading/strategy-versions), newest first. Read only. */
export function VersionHistoryCard() {
  const q = useStrategyVersions();
  const ex = useStrategyExperiments(50); // only for the verdict of a candidate's experiment

  const verdictOf = useMemo(() => {
    const m = new Map<number, string | null>();
    for (const e of ex.data?.experiments ?? []) {
      if (e.candidate_version != null && !m.has(e.candidate_version)) m.set(e.candidate_version, e.verdict);
    }
    return m;
  }, [ex.data]);

  const rows = q.data?.versions ?? [];

  return (
    <Card label="Tất cả phiên bản">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title">Tất cả phiên bản</h2>
        <span className="fx-caption">{q.data ? `${rows.length} phiên bản · ` : ""}chỉ để xem</span>
      </div>
      {q.isLoading ? <div className="mt-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[44px] w-full rounded-[12px]" />)}</div> :
        q.isError ? <Failed what="danh sách phiên bản" retry={() => q.refetch()} /> :
        rows.length === 0 ? <div className="mt-4"><Empty title="Chưa có phiên bản nào" /></div> : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Phiên bản</th><th>Vai trò</th><th className="fx-hide-sm">Thay đổi so với gốc</th>
                  <th className="num">Backtest</th><th className="num fx-hide-sm">Thí nghiệm</th>
                  <th className="fx-hide-sm">Tạo lúc (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const verdict = verdictOf.get(r.version);
                  const v = verdict ? EXPERIMENT_VERDICT[verdict] : null;
                  const Icon = v?.tone === "gain" ? CircleCheck : v?.tone === "loss" ? CircleX : CircleHelp;
                  const chips = r.role === "CANDIDATE" && r.description ? overrideChips(r.description) : [];
                  const exps = r.experiments_as_candidate + r.experiments_as_baseline;
                  return (
                    <tr key={r.version}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className={`fx-row-icon ${r.is_active ? "" : "dim"} num text-[12px]`}>v{r.version}</span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13px]">{strategyLong(r.name)}</span>
                              {r.is_active && <span className="fx-chip gain">Đang chạy</span>}
                            </div>
                            {r.ledger_start && <div className="fx-caption">Sổ riêng từ {dayTime(r.ledger_start)} UTC</div>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>{versionRoleLabel(r.role)}{r.parent_version != null && <span className="fx-caption"> · gốc v{r.parent_version}</span>}</div>
                        {v && <span className={`fx-status mt-1 c-${v.tone}`}><Icon size={13} strokeWidth={S} />{v.label}</span>}
                      </td>
                      <td className="fx-hide-sm">
                        {chips.length ? (
                          <div className="flex flex-wrap gap-1.5">{chips.map((c) => <span key={c} className="fx-chip">{c}</span>)}</div>
                        ) : <span className="fx-muted">—</span>}
                      </td>
                      <td className="num">
                        {r.backtests || <span className="fx-muted">—</span>}
                        {r.last_backtest_at && <div className="fx-caption">gần nhất {dayTime(r.last_backtest_at)}</div>}
                      </td>
                      <td className="num fx-hide-sm">
                        {exps ? (
                          <span title={`Ứng viên trong ${r.experiments_as_candidate}, gốc so sánh trong ${r.experiments_as_baseline} thí nghiệm`}>
                            {exps}
                          </span>
                        ) : <span className="fx-muted">—</span>}
                      </td>
                      <td className="fx-hide-sm fx-muted-2 num">{dayTime(r.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      <p className="fx-caption mt-4">
        Phiên bản “ứng viên thí nghiệm” chỉ dùng cho backtest, không bao giờ giao dịch. Chỉ chủ sở hữu được đổi phiên bản đang chạy.
      </p>
    </Card>
  );
}
