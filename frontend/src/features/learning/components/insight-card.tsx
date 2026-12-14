"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { formatNumber } from "@/lib/formatters";
import type { LearningInsight } from "@/types";

const CATEGORY_COLORS: Record<string, string> = {
  REGIME: "text-purple-400",
  ENTRY_QUALITY: "text-blue-400",
  TIMING: "text-amber-400",
  EXIT: "text-red-400",
  VOLUME: "text-teal-400",
  PATTERN: "text-indigo-400",
};

const CONFIDENCE_COLORS: Record<string, string> = {
  LOW: "text-amber-400",
  MEDIUM: "text-blue-400",
  HIGH: "text-green-400",
};

export function InsightCard({ insight }: { insight: LearningInsight }) {
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  const categoryColor = CATEGORY_COLORS[insight.category.toUpperCase()] ?? "text-muted-foreground";
  const confidenceColor = CONFIDENCE_COLORS[insight.confidence.toUpperCase()] ?? "text-muted-foreground";

  return (
    <div className="flex flex-col rounded-md border border-border bg-card border-l-2 border-l-ai">
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        {/* Category badge + symbol/regime tags */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn("text-metadata font-medium uppercase tracking-wider", categoryColor)}>
            {insight.category.toUpperCase().replace(/_/g, " ")}
          </span>
          {insight.symbol && (
            <span className="font-data text-metadata text-muted-foreground">
              {insight.symbol}
            </span>
          )}
          {insight.market_regime && (
            <span className="text-metadata text-muted-foreground">
              {insight.market_regime}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-body-sm font-medium leading-snug">{insight.title}</h3>

        {/* Description */}
        <p className="text-caption text-muted-foreground leading-relaxed">{insight.description}</p>

        {/* Evidence (collapsible) */}
        {insight.evidence && (
          <div>
            <button
              type="button"
              className="flex items-center gap-1 text-metadata font-medium text-muted-foreground transition-colors hover:text-foreground"
              onClick={() => setEvidenceOpen(!evidenceOpen)}
            >
              {evidenceOpen ? (
                <ChevronDown className="size-3" />
              ) : (
                <ChevronRight className="size-3" />
              )}
              EVIDENCE
            </button>
            {evidenceOpen && (
              <pre className="mt-1 max-h-40 overflow-auto rounded-sm border border-border/50 bg-muted/30 p-2 font-mono text-metadata leading-relaxed whitespace-pre-wrap text-foreground/80">
                {insight.evidence}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Footer: sample size + confidence + metric in one line */}
      <div className="border-t border-border/30 px-3 py-1.5 flex items-center gap-3 text-metadata text-muted-foreground">
        <span className="font-data">n={formatNumber(insight.sample_size)}</span>
        <span className={cn("font-medium uppercase", confidenceColor)}>
          {insight.confidence.toUpperCase()}
        </span>
        {insight.metric_name && (
          <span className="ml-auto font-data">
            {insight.metric_name}: {insight.metric_value !== null ? formatNumber(insight.metric_value, 2) : "--"}
          </span>
        )}
      </div>
    </div>
  );
}
