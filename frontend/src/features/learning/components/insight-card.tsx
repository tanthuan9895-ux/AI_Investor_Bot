"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/formatters";
import type { LearningInsight } from "@/types";

const CONFIDENCE_COLORS: Record<string, string> = {
  LOW: "text-[var(--caution)]",
  MEDIUM: "text-[var(--accent-violet)]",
  HIGH: "text-[var(--profit)]",
};

export function InsightCard({ insight }: { insight: LearningInsight }) {
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  const confidenceColor = CONFIDENCE_COLORS[insight.confidence.toUpperCase()] ?? "text-[var(--text-muted)]";

  return (
    <div className="glass-panel flex flex-col border-l-2 border-l-[var(--accent-violet)]">
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        {/* Category badge + symbol/regime tags */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="gradient-text-ai inline-flex items-center rounded-md bg-[var(--accent-violet-muted)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
            {insight.category.toUpperCase().replace(/_/g, " ")}
          </span>
          {insight.symbol && (
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {insight.symbol}
            </span>
          )}
          {insight.market_regime && (
            <span className="text-[11px] text-[var(--text-muted)]">
              {insight.market_regime}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-[14px] font-medium text-[var(--text-primary)] leading-snug">{insight.title}</h3>

        {/* Description */}
        <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{insight.description}</p>

        {/* Evidence (collapsible) */}
        {insight.evidence && (
          <div>
            <button
              type="button"
              className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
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
              <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-[var(--bg-deepest)] border border-[var(--border-subtle)] p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[var(--text-tertiary)]">
                {insight.evidence}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Footer: sample size + confidence + metric in one line */}
      <div className="border-t border-[var(--border-subtle)] px-5 py-2.5 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
        <span className="font-mono">n={formatNumber(insight.sample_size)}</span>
        <span className={cn("font-medium uppercase", confidenceColor)}>
          {insight.confidence.toUpperCase()}
        </span>
        {insight.metric_name && (
          <span className="ml-auto font-mono">
            {insight.metric_name}: {insight.metric_value !== null ? formatNumber(insight.metric_value, 2) : "--"}
          </span>
        )}
      </div>
    </div>
  );
}
