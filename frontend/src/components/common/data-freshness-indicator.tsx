"use client";

import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/formatters";

interface DataFreshnessIndicatorProps {
  isFresh: boolean;
  lastUpdate?: string | null;
  label?: string;
  className?: string;
}

export function DataFreshnessIndicator({ isFresh, lastUpdate, label, className }: DataFreshnessIndicatorProps) {
  const relativeTime = lastUpdate ? formatRelativeTime(lastUpdate) : null;
  return (
    <span className={cn("inline-flex items-center gap-2 text-[12px] text-fg-2", className)}>
      <span aria-hidden className={cn("size-1.5 flex-none rounded-full", !relativeTime ? "bg-fg-3" : isFresh ? "bg-gain" : "bg-warn")} />
      {label && <span>{label}</span>}
      {relativeTime ? (
        <span className="num">{isFresh ? "Dữ liệu mới" : `Dữ liệu trễ: ${relativeTime}`}</span>
      ) : (
        <span className="text-fg-3">Chưa có dữ liệu</span>
      )}
    </span>
  );
}
