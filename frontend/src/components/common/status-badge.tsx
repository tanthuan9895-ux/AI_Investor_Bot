"use client";

import { cn } from "cn";

type StatusBadgeSize = "sm" | "md";

interface StatusBadgeProps {
  status: string;
  size?: StatusBadgeSize;
  className?: string;
}

const STATUS_MAP: Record<string, { bg: string; text: string; dot: string }> = {
  // Green
  HEALTHY: { bg: "bg-success/10", text: "text-success", dot: "bg-success" },
  PASS: { bg: "bg-success/10", text: "text-success", dot: "bg-success" },
  APPROVED: { bg: "bg-success/10", text: "text-success", dot: "bg-success" },
  FRESH: { bg: "bg-success/10", text: "text-success", dot: "bg-success" },
  // Amber
  DEGRADED: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
  STALE: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
  WARNING: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
  INCONCLUSIVE: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
  PENDING: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
  WATCHLIST: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
  // Red
  ERROR: { bg: "bg-danger/10", text: "text-danger", dot: "bg-danger" },
  FAIL: { bg: "bg-danger/10", text: "text-danger", dot: "bg-danger" },
  REJECTED: { bg: "bg-danger/10", text: "text-danger", dot: "bg-danger" },
  DANGER: { bg: "bg-danger/10", text: "text-danger", dot: "bg-danger" },
  // Blue
  PROPOSAL: { bg: "bg-primary/10", text: "text-primary", dot: "bg-primary" },
  STRONG_PROPOSAL: { bg: "bg-primary/10", text: "text-primary", dot: "bg-primary" },
  TRADE_PROPOSAL: { bg: "bg-primary/10", text: "text-primary", dot: "bg-primary" },
};

const DEFAULT_STYLE = {
  bg: "bg-muted",
  text: "text-muted-foreground",
  dot: "bg-muted-foreground",
};

export function StatusBadge({ status, size = "md", className }: StatusBadgeProps) {
  const normalized = status.toUpperCase().replace(/\s+/g, "_");
  const style = STATUS_MAP[normalized] ?? DEFAULT_STYLE;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-medium",
        style.bg,
        style.text,
        size === "sm" ? "px-2 py-0.5 text-[0.6875rem]" : "px-2.5 py-1 text-xs",
        className
      )}
    >
      <span
        className={cn(
          "shrink-0 rounded-full",
          style.dot,
          size === "sm" ? "size-1.5" : "size-2"
        )}
      />
      {status}
    </span>
  );
}
