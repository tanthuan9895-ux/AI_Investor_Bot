"use client";

import { PanelLeft, Bell, Settings, Search, User } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";
import {
  useDashboardFreshness,
  useDashboardHealth,
} from "@/features/dashboard/hooks/use-dashboard";

type PillTone = "ok" | "bad" | "unknown";

const PILL_DOT: Record<PillTone, string> = {
  ok: "bg-[var(--profit)] text-[var(--profit)]",
  bad: "bg-[var(--loss)] text-[var(--loss)]",
  unknown: "bg-[var(--text-muted)] text-[var(--text-muted)]",
};

function StatusPill({ tone, label }: { tone: PillTone; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1">
      <span className={`status-dot ${PILL_DOT[tone]}`} />
      <span className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</span>
    </div>
  );
}

/* ── Route -> title map (for future breadcrumb / page-title display) ── */

const pathnameToTitle: Record<string, string> = {
  "/": "Dashboard",
  "/market": "Market Intelligence",
  "/signals": "Signals",
  "/approvals": "Approvals",
  "/portfolio": "Portfolio",
  "/trades": "Trades",
  "/learning": "AI Learning",
  "/learning/reports": "AI Reports",
  "/learning/patterns": "Patterns",
  "/learning/insights": "Insights",
  "/learning/proposals": "Proposals",
  "/strategy-lab": "Strategy Lab",
  "/strategy-lab/versions": "Versions",
  "/strategy-lab/experiments": "Experiments",
  "/strategy-lab/backtests": "Backtests",
  "/strategy-lab/quality-gate": "Quality Gate",
  "/replay": "Decision Replay",
  "/analytics": "Monthly Analytics",
  "/system/health": "System Health",
  "/system/data-sources": "Data Sources",
  "/system/scheduler": "Scheduler",
  "/system/audit": "Audit Log",
  "/system/settings": "Settings",
};

const pathnameToGroup: Record<string, string> = {
  "/": "Overview",
  "/analytics": "Overview",
  "/market": "Markets",
  "/signals": "Trading",
  "/approvals": "Trading",
  "/portfolio": "Trading",
  "/trades": "Trading",
  "/learning": "AI Engine",
  "/learning/reports": "AI Engine",
  "/learning/patterns": "AI Engine",
  "/learning/insights": "AI Engine",
  "/learning/proposals": "AI Engine",
  "/strategy-lab": "Strategy",
  "/strategy-lab/versions": "Strategy",
  "/strategy-lab/experiments": "Strategy",
  "/strategy-lab/backtests": "Strategy",
  "/strategy-lab/quality-gate": "Strategy",
  "/replay": "Replay",
  "/system/health": "System",
  "/system/data-sources": "System",
  "/system/scheduler": "System",
  "/system/audit": "System",
  "/system/settings": "System",
};

export function getPageTitle(pathname: string): string {
  if (pathnameToTitle[pathname]) return pathnameToTitle[pathname];
  if (pathname.startsWith("/market/")) return "Market Detail";
  return "AI Investor Bot";
}

export function getPageGroup(pathname: string): string | null {
  if (pathnameToGroup[pathname]) return pathnameToGroup[pathname];
  if (pathname.startsWith("/market/")) return "Markets";
  return null;
}

export function AppHeader() {
  const { toggleSidebar, toggleSidebarCollapsed } = useUiStore();
  const health = useDashboardHealth();
  const freshness = useDashboardFreshness();

  return (
    <header className="glass-panel-strong flex h-[56px] shrink-0 items-center gap-3 border-b border-[var(--glass-border)] px-4 !rounded-none">
      {/* Mobile hamburger */}
      <button
        type="button"
        className="flex size-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)] lg:hidden"
        onClick={toggleSidebar}
        aria-label="Toggle sidebar"
      >
        <PanelLeft className="size-[18px]" />
      </button>

      {/* Desktop collapse toggle */}
      <button
        type="button"
        className="hidden size-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)] lg:flex"
        onClick={toggleSidebarCollapsed}
        aria-label="Collapse sidebar"
      >
        <PanelLeft className="size-[18px]" />
      </button>

      {/* Search input */}
      <div className="hidden md:flex items-center gap-2 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1.5 text-[13px] text-[var(--text-muted)] transition-colors focus-within:border-[var(--glass-border-hover)]">
        <Search className="size-4 shrink-0" />
        <input
          type="text"
          placeholder="Search..."
          className="bg-transparent outline-none placeholder:text-[var(--text-muted)] text-[var(--text-secondary)] w-40 lg:w-56"
        />
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Center-right status pills */}
      <div className="hidden sm:flex items-center gap-3">
        {/* Market data freshness (from /api/data/freshness) */}
        <StatusPill
          tone={freshness.data ? (freshness.data.all_fresh ? "ok" : "bad") : "unknown"}
          label={
            freshness.data
              ? freshness.data.all_fresh
                ? "Market data fresh"
                : "Market data stale"
              : freshness.isError
                ? "Data status unavailable"
                : "Checking data…"
          }
        />

        {/* API / database health (from /health) */}
        <StatusPill
          tone={health.data ? (health.data.status === "ok" ? "ok" : "bad") : health.isError ? "bad" : "unknown"}
          label={
            health.data
              ? health.data.status === "ok"
                ? "Healthy"
                : `Degraded (${health.data.database})`
              : health.isError
                ? "API unreachable"
                : "Checking API…"
          }
        />
      </div>

      {/* Right cluster */}
      <div className="flex items-center gap-2">
        {/* Vertical divider */}
        <div className="hidden sm:block h-6 w-px bg-[var(--border-subtle)]" />

        {/* Paper badge */}
        <span className="text-[9px] uppercase tracking-wider font-bold text-[var(--caution)] bg-[var(--caution-muted)] px-2 py-0.5 rounded-md">
          PAPER
        </span>

        {/* Notification bell */}
        <button
          type="button"
          className="relative flex size-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)]"
          aria-label="Notifications"
        >
          <Bell className="size-[18px]" />
        </button>

        {/* Settings */}
        <button
          type="button"
          className="flex size-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)]"
          aria-label="Settings"
        >
          <Settings className="size-[18px]" />
        </button>

        {/* User avatar */}
        <div className="hidden sm:flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-[var(--accent-violet)] to-[var(--accent-blue)] p-[2px]">
          <div className="flex size-full items-center justify-center rounded-full bg-[var(--bg-deepest)]">
            <User className="size-3.5 text-[var(--text-secondary)]" />
          </div>
        </div>
      </div>
    </header>
  );
}
