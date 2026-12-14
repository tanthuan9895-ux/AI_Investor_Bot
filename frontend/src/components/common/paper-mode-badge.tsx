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
        "inline-flex items-center gap-1.5 bg-[var(--caution-muted)] text-[var(--caution)] uppercase tracking-wider font-semibold rounded-md",
        compact ? "text-[9px] px-1.5 py-0.5" : "text-[10px] px-2 py-0.5",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-[var(--caution)] animate-pulse-soft" />
      PAPER
    </span>
  );
}
