"use client";

import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/formatters";

interface DataFreshnessIndicatorProps {
  isFresh: boolean;
  lastUpdate?: string | null;
  label?: string;
  className?: string;
}

export function DataFreshnessIndicator({
  isFresh,
  lastUpdate,
  label,
  className,
}: DataFreshnessIndicatorProps) {
  const relativeTime = lastUpdate ? formatRelativeTime(lastUpdate) : null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[11px] font-mono text-tt",
        className
      )}
    >
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          isFresh ? "bg-positive" : "bg-caution"
        )}
      />
      {label && <span>{label}</span>}
      {relativeTime ? (
        <span>{isFresh ? "Fresh" : `Stale: ${relativeTime}`}</span>
      ) : (
        <span className="text-tm">No data</span>
      )}
    </span>
  );
}
