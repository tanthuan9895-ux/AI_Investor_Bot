"use client";

import { cn } from "cn";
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
        "inline-flex items-center gap-1.5 text-xs text-muted-foreground",
        className
      )}
    >
      <span
        className={cn(
          "size-2 shrink-0 rounded-full",
          isFresh ? "bg-success" : "bg-warning"
        )}
      />
      {label && <span>{label}</span>}
      {relativeTime ? (
        <span>{relativeTime}</span>
      ) : (
        <span className="text-muted-foreground">No data</span>
      )}
    </span>
  );
}
