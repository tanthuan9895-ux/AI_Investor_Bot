"use client";

import { cn } from "@/lib/utils";

type StatusBadgeSize = "sm" | "md";

interface StatusBadgeProps {
  status: string;
  size?: StatusBadgeSize;
  className?: string;
}

const STATUS_MAP: Record<string, { bg: string; text: string }> = {
  // Green — healthy / pass / approved / fresh
  HEALTHY: { bg: "bg-positive-muted", text: "text-positive" },
  PASS: { bg: "bg-positive-muted", text: "text-positive" },
  APPROVED: { bg: "bg-positive-muted", text: "text-positive" },
  FRESH: { bg: "bg-positive-muted", text: "text-positive" },
  // Amber — degraded / stale / warning / inconclusive / pending / watchlist
  DEGRADED: { bg: "bg-caution-muted", text: "text-caution" },
  STALE: { bg: "bg-caution-muted", text: "text-caution" },
  WARNING: { bg: "bg-caution-muted", text: "text-caution" },
  INCONCLUSIVE: { bg: "bg-caution-muted", text: "text-caution" },
  PENDING: { bg: "bg-caution-muted", text: "text-caution" },
  WATCHLIST: { bg: "bg-caution-muted", text: "text-caution" },
  // Red — error / fail / rejected
  ERROR: { bg: "bg-negative-muted", text: "text-negative" },
  FAIL: { bg: "bg-negative-muted", text: "text-negative" },
  REJECTED: { bg: "bg-negative-muted", text: "text-negative" },
  // Blue — proposals
  PROPOSAL: { bg: "bg-primary-muted", text: "text-primary" },
  STRONG_PROPOSAL: { bg: "bg-primary-muted", text: "text-primary" },
  TRADE_PROPOSAL: { bg: "bg-primary-muted", text: "text-primary" },
  // AI accent — testing / learning
  TESTING: { bg: "bg-ai-muted", text: "text-ai" },
  LEARNING: { bg: "bg-ai-muted", text: "text-ai" },
};

const DEFAULT_STYLE = {
  bg: "bg-surface-2",
  text: "text-ts",
};

export function StatusBadge({ status, size = "md", className }: StatusBadgeProps) {
  const normalized = status.toUpperCase().replace(/\s+/g, "_");
  const style = STATUS_MAP[normalized] ?? DEFAULT_STYLE;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md font-semibold uppercase tracking-wide",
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
