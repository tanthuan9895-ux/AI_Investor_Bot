"use client";

import { StatusBadge } from "@/components/common/status-badge";

interface ScoreBreakdownProps {
  score_total: number;
  score_trend: number;
  score_pullback: number;
  score_momentum: number;
  score_volume: number;
  score_rr: number;
}

function scoreClassification(score: number): {
  label: string;
  status: string;
} {
  if (score >= 80) return { label: "Strong Proposal", status: "STRONG_PROPOSAL" };
  if (score >= 60) return { label: "Trade Proposal", status: "TRADE_PROPOSAL" };
  if (score >= 40) return { label: "Watchlist", status: "WATCHLIST" };
  return { label: "Reject", status: "REJECT" };
}

interface ScoreBarProps {
  label: string;
  score: number;
  max: number;
}

function ScoreBar({ label, score, max }: ScoreBarProps) {
  const pct = Math.min((score / max) * 100, 100);

  return (
    <div className="flex items-center gap-3 h-7">
      <span className="w-20 shrink-0 text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
        {label}
      </span>
      <div className="flex-1 h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
        <div
          className="h-full rounded-full bg-[var(--accent-violet)] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-12 shrink-0 text-right font-mono text-[13px] font-medium tabular-nums text-[var(--text-primary)]">
        {score}/{max}
      </span>
    </div>
  );
}

export function SignalScoreBreakdown({
  score_total,
  score_trend,
  score_pullback,
  score_momentum,
  score_volume,
  score_rr,
}: ScoreBreakdownProps) {
  const classification = scoreClassification(score_total);

  return (
    <div className="glass-panel p-6 space-y-4">
      {/* Header: total score + classification */}
      <div className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-3">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Total Score
          </span>
          <span className="font-mono text-[36px] font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
            {score_total}
          </span>
        </div>
        <StatusBadge status={classification.status} />
      </div>

      {/* Score bars */}
      <div className="space-y-1">
        <ScoreBar label="Trend" score={score_trend} max={25} />
        <ScoreBar label="Pullback" score={score_pullback} max={25} />
        <ScoreBar label="Momentum" score={score_momentum} max={20} />
        <ScoreBar label="Volume" score={score_volume} max={15} />
        <ScoreBar label="R:R" score={score_rr} max={15} />
      </div>

      <p className="text-[11px] italic text-[var(--text-muted)]">
        Scores are not win probabilities
      </p>
    </div>
  );
}
