"use client";

import { cn } from "cn";

type StatusBadgeSize = "sm" | "md";

interface StatusBadgeProps {
  status: string;
  size?: StatusBadgeSize;
  className?: string;
}

const STATUS_MAP: Record<string, { bg: string; text: string }> = {
  // Green
  HEALTHY: { bg: "bg-success/8", text: "text-success" },
  PASS: { bg: "bg-success/8", text: "text-success" },
  APPROVED: { bg: "bg-success/8", text: "text-success" },
  FRESH: { bg: "bg-success/8", text: "text-success" },
  // Amber
  DEGRADED: { bg: "bg-warning/8", text: "text-warning" },
  STALE: { bg: "bg-warning/8", text: "text-warning" },
  WARNING: { bg: "bg-warning/8", text: "text-warning" },
  INCONCLUSIVE: { bg: "bg-warning/8", text: "text-warning" },
  PENDING: { bg: "bg-warning/8", text: "text-warning" },
  WATCHLIST: { bg: "bg-warning/8", text: "text-warning" },
  // Red
  ERROR: { bg: "bg-danger/8", text: "text-danger" },
  FAIL: { bg: "bg-danger/8", text: "text-danger" },
  REJECTED: { bg: "bg-danger/8", text: "text-danger" },
  DANGER: { bg: "bg-danger/8", text: "text-danger" },
  // Blue
  PROPOSAL: { bg: "bg-primary/8", text: "text-primary" },
  STRONG_PROPOSAL: { bg: "bg-primary/8", text: "text-primary" },
  TRADE_PROPOSAL: { bg: "bg-primary/8", text: "text-primary" },
};

const DEFAULT_STYLE = {
  bg: "bg-muted",
  text: "text-muted-foreground",
};

export function StatusBadge({ status, size = "md", className }: StatusBadgeProps) {
  const normalized = status.toUpperCase().replace(/\s+/g, "_");
  const style = STATUS_MAP[normalized] ?? DEFAULT_STYLE;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded font-medium uppercase tracking-wide",
        style.bg,
        style.text,
        size === "sm"
          ? "px-1.5 py-px text-[10px]"
          : "px-2 py-0.5 text-[10px]",
        className
      )}
    >
      {status}
    </span>
  );
}
