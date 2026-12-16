"use client";

import { cn } from "@/lib/utils";

type StatusBadgeSize = "sm" | "md";

interface StatusBadgeProps {
  status: string;
  size?: StatusBadgeSize;
  className?: string;
}

const STATUS_MAP: Record<string, { bg: string; text: string }> = {
  // Green -- healthy / pass / approved / fresh
  HEALTHY: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  PASS: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  APPROVED: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  AUTO_APPROVED: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  VALIDATED: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  FRESH: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  ACTIVE: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  COMPLETED: { bg: "bg-[var(--profit-muted)]", text: "text-[var(--profit)]" },
  // Amber -- degraded / stale / warning / inconclusive / pending / watchlist
  DEGRADED: { bg: "bg-[var(--caution-muted)]", text: "text-[var(--caution)]" },
  STALE: { bg: "bg-[var(--caution-muted)]", text: "text-[var(--caution)]" },
  WARNING: { bg: "bg-[var(--caution-muted)]", text: "text-[var(--caution)]" },
  INCONCLUSIVE: { bg: "bg-[var(--caution-muted)]", text: "text-[var(--caution)]" },
  PENDING: { bg: "bg-[var(--caution-muted)]", text: "text-[var(--caution)]" },
  WATCHLIST: { bg: "bg-[var(--caution-muted)]", text: "text-[var(--caution)]" },
  EXPIRED: { bg: "bg-[var(--glass-bg)]", text: "text-[var(--text-tertiary)]" },
  SUPERSEDED: { bg: "bg-[var(--glass-bg)]", text: "text-[var(--text-tertiary)]" },
  DISCARDED: { bg: "bg-[var(--glass-bg)]", text: "text-[var(--text-tertiary)]" },
  QUEUED: { bg: "bg-[var(--glass-bg)]", text: "text-[var(--text-tertiary)]" },
  NOT_ACTIONABLE: { bg: "bg-[var(--glass-bg)]", text: "text-[var(--text-tertiary)]" },
  // Red -- error / fail / rejected
  ERROR: { bg: "bg-[var(--loss-muted)]", text: "text-[var(--loss)]" },
  FAIL: { bg: "bg-[var(--loss-muted)]", text: "text-[var(--loss)]" },
  REJECTED: { bg: "bg-[var(--loss-muted)]", text: "text-[var(--loss)]" },
  FAILED: { bg: "bg-[var(--loss-muted)]", text: "text-[var(--loss)]" },
  // Blue -- proposals
  PROPOSAL: { bg: "bg-[var(--accent-blue-muted)]", text: "text-[var(--accent-blue)]" },
  STRONG_PROPOSAL: { bg: "bg-[var(--accent-blue-muted)]", text: "text-[var(--accent-blue)]" },
  TRADE_PROPOSAL: { bg: "bg-[var(--accent-blue-muted)]", text: "text-[var(--accent-blue)]" },
  // AI / violet -- testing / learning
  TESTING: { bg: "bg-[var(--accent-violet-muted)]", text: "text-[var(--accent-violet)]" },
  RUNNING: { bg: "bg-[var(--accent-violet-muted)]", text: "text-[var(--accent-violet)]" },
  LEARNING: { bg: "bg-[var(--accent-violet-muted)]", text: "text-[var(--accent-violet)]" },
  AI: { bg: "bg-[var(--accent-violet-muted)]", text: "text-[var(--accent-violet)]" },
  BETA: { bg: "bg-[var(--accent-cyan-muted)]", text: "text-[var(--accent-cyan)]" },
};

const DEFAULT_STYLE = {
  bg: "bg-[var(--glass-bg)]",
  text: "text-[var(--text-secondary)]",
};

export function StatusBadge({ status, size = "md", className }: StatusBadgeProps) {
  if (!status) return null;
  const normalized = status.toUpperCase().replace(/\s+/g, "_");
  const style = STATUS_MAP[normalized] ?? DEFAULT_STYLE;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md font-semibold uppercase tracking-wide",
        style.bg,
        style.text,
        size === "sm"
          ? "px-2 py-0.5 text-[10px]"
          : "px-2.5 py-1 text-[11px]",
        className,
      )}
    >
      {status}
    </span>
  );
}
