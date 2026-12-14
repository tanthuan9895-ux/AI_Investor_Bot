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
        "inline-flex items-center bg-caution-muted text-caution uppercase tracking-wider font-semibold rounded",
        compact ? "text-[9px] px-1 py-px" : "text-[9px] px-1.5 py-0.5",
        className
      )}
    >
      PAPER
    </span>
  );
}
