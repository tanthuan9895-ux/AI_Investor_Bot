"use client";

import { cn } from "cn";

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
  color: string;
} {
  if (score >= 80) return { label: "Strong Proposal", color: "text-success" };
  if (score >= 60) return { label: "Trade Proposal", color: "text-primary" };
  if (score >= 40) return { label: "Watchlist", color: "text-warning" };
  return { label: "Reject", color: "text-danger" };
}

function classificationBg(color: string): string {
  if (color === "text-success") return "bg-success/8";
  if (color === "text-primary") return "bg-primary/8";
  if (color === "text-warning") return "bg-warning/8";
  return "bg-danger/8";
}

interface ScoreBarProps {
  label: string;
  score: number;
  max: number;
}

function ScoreBar({ label, score, max }: ScoreBarProps) {
  const pct = Math.min((score / max) * 100, 100);

  return (
    <div className="flex items-center gap-3 h-6">
      <span className="w-20 shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <div className="flex-1 h-1.5 overflow-hidden rounded-sm bg-muted">
        <div
          className="h-full rounded-sm bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-10 shrink-0 text-right font-mono text-caption font-medium tabular-nums text-foreground">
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
    <div className="rounded border border-border/50 bg-surface p-3 space-y-3">
      {/* Header: total score + classification */}
      <div className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-2">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Total Score
          </span>
          <span
            className={cn(
              "font-mono text-fin-value tabular-nums tracking-tight",
              classification.color,
            )}
          >
            {score_total}
          </span>
        </div>
        <span
          className={cn(
            "rounded px-1.5 py-px text-[10px] font-medium uppercase tracking-wide",
            classification.color,
            classificationBg(classification.color),
          )}
        >
          {classification.label}
        </span>
      </div>

      {/* Score bars */}
      <div className="space-y-0.5">
        <ScoreBar label="Trend" score={score_trend} max={25} />
        <ScoreBar label="Pullback" score={score_pullback} max={25} />
        <ScoreBar label="Momentum" score={score_momentum} max={20} />
        <ScoreBar label="Volume" score={score_volume} max={15} />
        <ScoreBar label="R:R" score={score_rr} max={15} />
      </div>

      <p className="text-[10px] italic text-muted-foreground">
        Scores are not win probabilities
      </p>
    </div>
  );
}
