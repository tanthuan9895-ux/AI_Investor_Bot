"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Info } from "lucide-react";
import { cn } from "cn";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { formatNumber } from "@/lib/formatters";
import type { LearningInsight } from "@/types";

const CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
  REGIME: { bg: "bg-purple-500/10", text: "text-purple-500" },
  ENTRY_QUALITY: { bg: "bg-blue-500/10", text: "text-blue-500" },
  TIMING: { bg: "bg-amber-500/10", text: "text-amber-500" },
  EXIT: { bg: "bg-red-500/10", text: "text-red-500" },
  VOLUME: { bg: "bg-teal-500/10", text: "text-teal-500" },
  PATTERN: { bg: "bg-indigo-500/10", text: "text-indigo-500" },
};

const CONFIDENCE_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  LOW: { bg: "bg-amber-500/10", text: "text-amber-500", label: "Low" },
  MEDIUM: { bg: "bg-blue-500/10", text: "text-blue-500", label: "Medium" },
  HIGH: { bg: "bg-green-500/10", text: "text-green-500", label: "High" },
};

function CategoryBadge({ category }: { category: string }) {
  const upper = category.toUpperCase();
  const style = CATEGORY_COLORS[upper] ?? { bg: "bg-muted", text: "text-muted-foreground" };
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-medium",
        style.bg,
        style.text,
      )}
    >
      {upper.replace(/_/g, " ")}
    </span>
  );
}

function ConfidenceBadge({ confidence }: { confidence: string }) {
  const upper = confidence.toUpperCase();
  const style = CONFIDENCE_STYLES[upper] ?? { bg: "bg-muted", text: "text-muted-foreground", label: confidence };
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-medium",
        style.bg,
        style.text,
      )}
    >
      {style.label}
    </span>
  );
}

export function InsightCard({ insight }: { insight: LearningInsight }) {
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  return (
    <Card className="flex flex-col">
      <CardContent className="flex flex-1 flex-col gap-3">
        {/* Header: category + symbol/regime */}
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={insight.category} />
          {insight.symbol && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-mono text-muted-foreground">
              {insight.symbol}
            </span>
          )}
          {insight.market_regime && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] text-muted-foreground">
              {insight.market_regime}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-sm font-semibold leading-snug">{insight.title}</h3>

        {/* Description -- this is a hypothesis/observation, visually distinct */}
        <div className="rounded-md border border-border/50 bg-muted/30 px-3 py-2">
          <p className="text-sm leading-relaxed text-foreground/80">{insight.description}</p>
        </div>

        {/* Evidence (collapsible) */}
        {insight.evidence && (
          <div>
            <button
              type="button"
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              onClick={() => setEvidenceOpen(!evidenceOpen)}
            >
              {evidenceOpen ? (
                <ChevronDown className="size-3.5" />
              ) : (
                <ChevronRight className="size-3.5" />
              )}
              Evidence
            </button>
            {evidenceOpen && (
              <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {insight.evidence}
              </pre>
            )}
          </div>
        )}
      </CardContent>

      {/* Footer: sample size, confidence, metric */}
      <CardFooter>
        <div className="flex w-full flex-wrap items-center gap-3">
          <span className="text-xs text-muted-foreground">
            n={formatNumber(insight.sample_size)}
          </span>
          <ConfidenceBadge confidence={insight.confidence} />
          {insight.metric_name && (
            <span className="ml-auto text-xs font-mono text-muted-foreground">
              {insight.metric_name}: {insight.metric_value !== null ? formatNumber(insight.metric_value, 2) : "--"}
            </span>
          )}
        </div>
      </CardFooter>

      {/* Confidence disclaimer */}
      <div className="border-t border-border/30 px-4 py-2">
        <p className="flex items-start gap-1.5 text-[0.6875rem] leading-tight text-muted-foreground">
          <Info className="mt-0.5 size-3 shrink-0" />
          Confidence is based on sample size, not statistical significance.
          Larger samples increase confidence but do not prove causation.
        </p>
      </div>
    </Card>
  );
}
