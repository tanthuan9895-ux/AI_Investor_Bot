"use client";

import { cn } from "@/lib/utils";

interface PaperModeBadgeProps {
  className?: string;
  compact?: boolean;
}

export function PaperModeBadge({ className, compact }: PaperModeBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 uppercase tracking-wide text-warning",
        compact ? "text-[9px]" : "text-[10px]",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-warning" />
      PAPER
    </span>
  );
}
