"use client";

import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime } from "@/lib/formatters";
import { FlaskConical, Check, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";

interface Metrics {
  trades: number;
  net_pnl: number;
  profit_factor: number | null;
  win_rate_pct: number | null;
  expectancy_r: number | null;
}

interface Criterion {
  criterion?: string;
  value?: unknown;
  required?: unknown;
  pass?: boolean;
  hypothesis?: string;
}

interface PairedTest {
  weeks: number;
  alpha: number;
  diff_r_per_week: number;
  diff_lower_bound: number;
}

export interface Experiment {
  id: number;
  proposal_id: number | null;
  description: string;
  baseline_version: number;
  candidate_version: number | null;
  status: string;
  verdict: string | null;
  reasons: Criterion[] | null;
  dev_start: string | null;
  holdout_start: string | null;
  data_end: string | null;
  dev_results: {
    scenario: string;
    baseline: { scenarios: Record<string, Metrics> };
    candidate: { scenarios: Record<string, Metrics> };
    paired_test?: PairedTest;
    alpha?: number;
  } | null;
  holdout_results: {
    scenarios: Record<string, Metrics>;
    baseline?: { scenarios: Record<string, Metrics> };
    paired_test?: PairedTest;
    look?: number;
  } | null;
  experiments_tried: number | null;
  rewrite_proposal_id: number | null;
  error_message: string | null;
  created_at: string | null;
  completed_at: string | null;
}

interface ExperimentsResponse {
  policy: {
    protocol: number;
    scenario: string;
    min_dev_trades: number;
    alpha: number;
    min_positive_symbols: number;
    holdout_start: string;
    holdout_looks: number;
    preregistered: { id: string; rationale: string; spec: { overrides: Record<string, unknown> } }[];
  };
  experiments_tried: number;
  experiments: Experiment[];
}

function fetchExperiments(): Promise<ExperimentsResponse> {
  return apiGet<ExperimentsResponse>("/api/learning/experiments", { limit: "20" });
}

const fmt = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined ? "—" : v.toFixed(d);

function MetricsRow({ label, m }: { label: string; m?: Metrics }) {
  return (
    <tr className="border-t border-[var(--border-subtle)]">
      <td className="py-1 pr-4 text-[var(--text-muted)]">{label}</td>
      <td className="py-1 pr-4 font-mono">{m?.trades ?? "—"}</td>
      <td className="py-1 pr-4 font-mono">{fmt(m?.net_pnl)}</td>
      <td className="py-1 pr-4 font-mono">{fmt(m?.profit_factor)}</td>
      <td className="py-1 pr-4 font-mono">{fmt(m?.win_rate_pct, 1)}</td>
      <td className="py-1 font-mono">{fmt(m?.expectancy_r, 3)}</td>
    </tr>
  );
}

function PairedLine({ label, t }: { label: string; t?: PairedTest }) {
  if (!t) return null;
  return (
    <p className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono">
      {label}: candidate − baseline {fmt(t.diff_r_per_week, 3)} R/week, lower bound {fmt(t.diff_lower_bound, 3)}{" "}
      (alpha {t.alpha.toFixed(4)}, {t.weeks} weeks)
    </p>
  );
}

function ExperimentCard({ e }: { e: Experiment }) {
  const sc = e.dev_results?.scenario ?? "CONSERVATIVE";
  const hypothesis = e.reasons?.find((r) => r.hypothesis)?.hypothesis;
  const criteria = (e.reasons ?? []).filter((r) => r.criterion);
  return (
    <div className="glass-panel p-5">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <FlaskConical className="size-3.5 text-[var(--accent-violet)]" />
        <span className="text-[13px] font-medium text-[var(--text-primary)]">
          #{e.id} · v{e.baseline_version} + {e.description}
        </span>
        {hypothesis && <StatusBadge status={`PRE-REGISTERED ${hypothesis}`} size="sm" />}
        <StatusBadge status={e.status} size="sm" />
        {e.verdict && <StatusBadge status={e.verdict} size="sm" />}
      </div>
      <div className="text-[11px] text-[var(--text-muted)] space-x-3">
        {e.candidate_version !== null && <span>candidate v{e.candidate_version} (backtest only, never active)</span>}
        {e.dev_start && e.holdout_start && (
          <span>dev {e.dev_start.slice(0, 10)} → {e.holdout_start.slice(0, 10)}, holdout → {e.data_end?.slice(0, 10)}</span>
        )}
        {e.created_at && <span>{formatRelativeTime(e.created_at)}</span>}
      </div>

      {e.dev_results && (
        <table className="mt-3 w-full text-[11px] text-[var(--text-primary)]">
          <thead>
            <tr className="text-left text-[var(--text-muted)]">
              <th className="font-normal pr-4">{sc}</th>
              <th className="font-normal pr-4">Trades</th>
              <th className="font-normal pr-4">Net USDT</th>
              <th className="font-normal pr-4">PF</th>
              <th className="font-normal pr-4">Win %</th>
              <th className="font-normal">Exp. R</th>
            </tr>
          </thead>
          <tbody>
            <MetricsRow label="Baseline (development)" m={e.dev_results.baseline?.scenarios?.[sc]} />
            <MetricsRow label="Candidate (development)" m={e.dev_results.candidate?.scenarios?.[sc]} />
            {e.holdout_results?.baseline && (
              <MetricsRow label="Baseline (holdout)" m={e.holdout_results.baseline.scenarios?.[sc]} />
            )}
            {e.holdout_results && <MetricsRow label="Candidate (holdout)" m={e.holdout_results.scenarios?.[sc]} />}
          </tbody>
        </table>
      )}

      <PairedLine label="Development" t={e.dev_results?.paired_test} />
      <PairedLine label={`Holdout (look #${e.holdout_results?.look ?? "?"})`} t={e.holdout_results?.paired_test} />

      {criteria.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-[11px]">
          {criteria.map((r, i) => (
            <li key={i} className={r.pass ? "text-[var(--profit)]" : "text-[var(--loss)]"}>
              {r.pass ? <Check size={14} aria-label="Đạt" className="inline text-gain" /> : <X size={14} aria-label="Không đạt" className="inline text-loss" />} {r.criterion}: {String(r.value)} (required {String(r.required)})
            </li>
          ))}
        </ul>
      )}
      {e.rewrite_proposal_id && (
        <p className="mt-3 text-[12px] text-[var(--accent-blue)]">
          Strategy rewrite proposal #{e.rewrite_proposal_id} is waiting for the owner&apos;s decision.
        </p>
      )}
      {e.error_message && <p className="mt-3 text-[11px] text-[var(--loss)]">{e.error_message}</p>}
    </div>
  );
}

interface EdgeCell {
  n: number;
  edge_bps?: number;
  ci_low_bps?: number;
  ci_high_bps?: number;
  cost_bps?: number | null;
  verdict: string;
}

interface EdgeStudyResponse {
  study: {
    strategy_version: number;
    period_start: string;
    period_end: string;
    round_trip_cost_bps: number | null;
    results: Record<string, Record<string, EdgeCell>>;
  } | null;
  created_at?: string;
}

const STAGE_LABEL: Record<string, string> = {
  TREND: "1D trend only",
  PULLBACK: "Trend + 4H pullback",
  SIGNAL: "Full signal",
};

function EdgeStudyPanel() {
  const { data } = useQuery({
    queryKey: ["learning", "edge-study"],
    queryFn: () => apiGet<EdgeStudyResponse>("/api/learning/edge-study"),
  });
  const study = data?.study;
  if (!study) return null;
  const horizons = Object.keys(study.results.SIGNAL ?? {});
  return (
    <div className="glass-panel p-5">
      <div className="text-[13px] font-medium text-[var(--text-primary)]">
        Edge study v{study.strategy_version}: does each stage beat random entries?
      </div>
      <p className="text-[11px] text-[var(--text-muted)] mt-1">
        Forward return in the trade direction minus random same-direction entries (bps), 95% interval.
        Development period {study.period_start.slice(0, 10)} → {study.period_end.slice(0, 10)}; round-trip cost{" "}
        {fmt(study.round_trip_cost_bps, 1)} bps.
      </p>
      <table className="mt-3 w-full text-[11px] text-[var(--text-primary)]">
        <thead>
          <tr className="text-left text-[var(--text-muted)]">
            <th className="font-normal pr-4">Stage</th>
            {horizons.map((h) => (
              <th key={h} className="font-normal pr-4">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(study.results).map(([stage, byH]) => (
            <tr key={stage} className="border-t border-[var(--border-subtle)]">
              <td className="py-1 pr-4 text-[var(--text-muted)]">{STAGE_LABEL[stage] ?? stage}</td>
              {horizons.map((h) => {
                const c = byH[h];
                return (
                  <td key={h} className="py-1 pr-4 font-mono">
                    {c && c.n > 0 ? (
                      <>
                        {fmt(c.edge_bps, 1)} [{fmt(c.ci_low_bps, 1)}, {fmt(c.ci_high_bps, 1)}]{" "}
                        <StatusBadge status={c.verdict} size="sm" />
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ExperimentsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["learning", "experiments"],
    queryFn: fetchExperiments,
    refetchInterval: 60_000,
  });

  const experiments = data?.experiments ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Thí nghiệm"
        subtitle={
          data
            ? `Auto-approved backtest experiments · ${data.experiments_tried} tried so far`
            : "Auto-approved backtest experiments"
        }
      />

      <EdgeStudyPanel />

      {isLoading && (
        <div className="glass-panel p-5 space-y-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <div className="glass-panel p-5">
          <ErrorState title="Failed to load experiments" onRetry={() => refetch()} />
        </div>
      )}

      {!isLoading && !isError && experiments.length === 0 && (
        <div className="glass-panel p-5">
          <EmptyState
            icon={FlaskConical}
            title="No experiments yet"
            description="Runnable learning proposals are auto-approved and backtested every Sunday 01:00 UTC."
          />
        </div>
      )}

      {experiments.length > 0 && (
        <div className="space-y-4">
          {experiments.map((e) => (
            <ExperimentCard key={e.id} e={e} />
          ))}
        </div>
      )}

      {data && (
        <div className="rounded-lg bg-[var(--caution-muted)]/20 border border-[var(--caution)]/20 px-4 py-3">
          <p className="text-[12px] text-[var(--caution)] italic">
            Protocol v{data.policy.protocol}: experiments are backtests only and never change the active strategy.
            To be VALIDATED a candidate must beat the baseline on paired weekly R in the development period
            ({data.policy.scenario} costs, ≥ {data.policy.min_dev_trades} trades, profitable on ≥{" "}
            {data.policy.min_positive_symbols} symbols, alpha {data.policy.alpha} ÷ experiments tried) and then on
            the untouched holdout from {data.policy.holdout_start.slice(0, 10)} (looks so far:{" "}
            {data.policy.holdout_looks}). A validated rule becomes a strategy rewrite proposal for the owner.
          </p>
        </div>
      )}
    </div>
  );
}
