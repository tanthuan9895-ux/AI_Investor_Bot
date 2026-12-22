"use client";

import { useMemo } from "react";
import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime } from "@/lib/num";
import { Skeleton } from "@/components/ui/skeleton";
import { useBacktests, useStrategyConfig, useStrategyExperiments } from "../hooks/use-strategies";
import { EXPERIMENT_VERDICT, overrideChips, splitLabel } from "../lib/labels";
import { Card, Empty, Failed } from "./fx-bits";

const S = ICON_STROKE;

interface VersionRow {
  version: number;
  backtests: number;
  splits: Set<string>;
  lastRun: string | null;
  candidateOf: { baseline: number | null; description: string | null; verdict: string | null } | null;
  baselineFor: number;
}

/**
 * Versions referenced by the API (active config, backtests, experiments). There is no endpoint that lists
 * every stored config, so versions never backtested or experimented on do not appear.
 */
export function VersionHistoryCard() {
  const cfg = useStrategyConfig();
  const bt = useBacktests(undefined, 100);
  const ex = useStrategyExperiments(50);

  const rows = useMemo(() => {
    const m = new Map<number, VersionRow>();
    const get = (v: number) => {
      let r = m.get(v);
      if (!r) {
        r = { version: v, backtests: 0, splits: new Set(), lastRun: null, candidateOf: null, baselineFor: 0 };
        m.set(v, r);
      }
      return r;
    };
    if (cfg.data) get(cfg.data.version);
    for (const b of bt.data?.backtests ?? []) {
      const r = get(b.strategy_version);
      r.backtests += 1;
      r.splits.add(b.data_split);
      if (!r.lastRun || b.started_at > r.lastRun) r.lastRun = b.started_at;
    }
    for (const e of ex.data?.experiments ?? []) {
      if (e.candidate_version != null) {
        get(e.candidate_version).candidateOf = { baseline: e.baseline_version, description: e.description, verdict: e.verdict };
      }
      if (e.baseline_version != null) get(e.baseline_version).baselineFor += 1;
    }
    return Array.from(m.values()).sort((a, b) => b.version - a.version);
  }, [cfg.data, bt.data, ex.data]);

  const loading = cfg.isLoading || bt.isLoading || ex.isLoading;
  const failed = bt.isError || ex.isError;
  const active = cfg.data?.version;

  return (
    <Card label="Các phiên bản đã ghi nhận">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title">Các phiên bản đã ghi nhận</h2>
        <span className="fx-caption">Từ backtest và thí nghiệm gần nhất · chỉ để xem</span>
      </div>
      {loading ? <div className="mt-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[44px] w-full rounded-[12px]" />)}</div> :
        failed ? <Failed what="lịch sử phiên bản" retry={() => { bt.refetch(); ex.refetch(); }} /> :
        rows.length === 0 ? <div className="mt-4"><Empty title="Chưa có phiên bản nào được ghi nhận" /></div> : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Phiên bản</th><th>Vai trò</th><th className="fx-hide-sm">Thay đổi so với gốc</th>
                  <th className="num">Backtest</th><th className="fx-hide-sm">Lần chạy gần nhất (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const v = r.candidateOf?.verdict ? EXPERIMENT_VERDICT[r.candidateOf.verdict] : null;
                  const Icon = v?.tone === "gain" ? CircleCheck : v?.tone === "loss" ? CircleX : CircleHelp;
                  return (
                    <tr key={r.version}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className={`fx-row-icon ${r.version === active ? "" : "dim"} num text-[12px]`}>v{r.version}</span>
                          {r.version === active && <span className="fx-chip gain">Đang chạy</span>}
                        </div>
                      </td>
                      <td>
                        {r.candidateOf ? (
                          <div>
                            <div>Ứng viên thí nghiệm{r.candidateOf.baseline != null && <> · gốc v{r.candidateOf.baseline}</>}</div>
                            {v && <span className={`fx-status mt-1 c-${v.tone}`}><Icon size={13} strokeWidth={S} />{v.label}</span>}
                          </div>
                        ) : r.version === active ? "Chiến lược đang chạy" :
                          r.baselineFor > 0 ? `Gốc so sánh của ${r.baselineFor} thí nghiệm` : "Phiên bản trước"}
                      </td>
                      <td className="fx-hide-sm">
                        {r.candidateOf?.description ? (
                          <div className="flex flex-wrap gap-1.5">
                            {overrideChips(r.candidateOf.description).map((c) => <span key={c} className="fx-chip">{c}</span>)}
                          </div>
                        ) : <span className="fx-muted">—</span>}
                      </td>
                      <td className="num">
                        {r.backtests || <span className="fx-muted">—</span>}
                        {r.splits.size > 0 && <div className="fx-caption">{Array.from(r.splits).map(splitLabel).join(", ")}</div>}
                      </td>
                      <td className="fx-hide-sm fx-muted-2 num">{dayTime(r.lastRun)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      <p className="fx-caption mt-4">
        Danh sách dựng từ 100 backtest và 50 thí nghiệm gần nhất. Phiên bản chưa từng được backtest hay thí nghiệm sẽ không hiện ở đây.
      </p>
    </Card>
  );
}
