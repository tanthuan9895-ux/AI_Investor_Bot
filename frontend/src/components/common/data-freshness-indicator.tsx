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
        "inline-flex items-center gap-2 text-[11px] font-mono text-[var(--text-tertiary)]",
        className,
      )}
    >
      <span
        className={cn(
          "status-dot shrink-0",
          isFresh ? "bg-[var(--profit)] text-[var(--profit)]" : "bg-[var(--caution)] text-[var(--caution)]",
        )}
      />
      {label && <span className="text-[var(--text-secondary)]">{label}</span>}
      {relativeTime ? (
        <span className="tabular-nums">
          {isFresh ? "Fresh" : `Stale: ${relativeTime}`}
        </span>
      ) : (
        <span className="text-[var(--text-muted)]">No data</span>
      )}
    </span>
  );
}
