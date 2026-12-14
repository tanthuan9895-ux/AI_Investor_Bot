"use client";

import { useState } from "react";
import { Lightbulb } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { InsightCard } from "@/features/learning/components/insight-card";
import { useInsights } from "@/features/learning/hooks/use-learning";

const CATEGORY_OPTIONS = [
  { value: "", label: "All Categories" },
  { value: "REGIME", label: "Regime" },
  { value: "ENTRY_QUALITY", label: "Entry Quality" },
  { value: "TIMING", label: "Timing" },
  { value: "EXIT", label: "Exit" },
  { value: "VOLUME", label: "Volume" },
  { value: "PATTERN", label: "Pattern" },
];

export default function InsightsPage() {
  const [category, setCategory] = useState("");

  const { data, isLoading, isError, refetch } = useInsights({
    category: category || undefined,
    limit: 50,
  });

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Learning Insights"
        subtitle="Evidence-backed observations from trade analysis"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={category} onValueChange={(v) => setCategory(v ?? "")}>
          <SelectTrigger size="sm" className="w-36 h-7 text-caption">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            {CATEGORY_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isError ? (
        <ErrorState
          message="Failed to load insights."
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
      ) : (data?.insights ?? []).length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title="No insights found"
          description="Run a learning analysis to generate insights from your trade data."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(data?.insights ?? []).map((insight) => (
            <InsightCard key={insight.id} insight={insight} />
          ))}
        </div>
      )}
    </div>
  );
}
