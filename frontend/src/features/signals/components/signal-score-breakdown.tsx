"use client";

import { cn } from "cn";
import { Card, CardContent } from "@/components/ui/card";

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

function barColor(score: number, max: number): string {
  const pct = (score / max) * 100;
  if (pct >= 80) return "bg-success";
  if (pct >= 60) return "bg-primary";
  if (pct >= 40) return "bg-warning";
  return "bg-danger";
}

interface ScoreBarProps {
  label: string;
  score: number;
  max: number;
}

function ScoreBar({ label, score, max }: ScoreBarProps) {
  const pct = Math.min((score / max) * 100, 100);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">
          {score}/{max}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", barColor(score, max))}
          style={{ width: `${pct}%` }}
        />
      </div>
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
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Total Score</p>
            <p className={cn("text-3xl font-bold tabular-nums", classification.color)}>
              {score_total}
            </p>
          </div>
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-medium",
              classification.color,
              classification.color === "text-success" && "bg-success/10",
              classification.color === "text-primary" && "bg-primary/10",
              classification.color === "text-warning" && "bg-warning/10",
              classification.color === "text-danger" && "bg-danger/10",
            )}
          >
            {classification.label}
          </span>
        </div>

        <div className="space-y-3">
          <ScoreBar label="Trend" score={score_trend} max={25} />
          <ScoreBar label="Pullback" score={score_pullback} max={25} />
          <ScoreBar label="Momentum" score={score_momentum} max={20} />
          <ScoreBar label="Volume" score={score_volume} max={15} />
          <ScoreBar label="R:R" score={score_rr} max={15} />
        </div>

        <p className="text-[0.6875rem] text-muted-foreground">
          Scores are not win probabilities
        </p>
      </CardContent>
    </Card>
  );
}
