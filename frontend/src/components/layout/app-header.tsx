"use client";

import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen, Bell, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/stores/ui-store";

const pathnameToTitle: Record<string, string> = {
  "/": "Overview",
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

// Map pathnames to their group for breadcrumb display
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

function getPageTitle(pathname: string): string {
  if (pathnameToTitle[pathname]) return pathnameToTitle[pathname];
  if (pathname.startsWith("/market/")) return "Market Detail";
  return "AI Investor Bot";
}

function getPageGroup(pathname: string): string | null {
  if (pathnameToGroup[pathname]) return pathnameToGroup[pathname];
  if (pathname.startsWith("/market/")) return "Markets";
  return null;
}

export function AppHeader() {
  const pathname = usePathname();
  const { toggleSidebar, sidebarCollapsed, toggleSidebarCollapsed } =
    useUiStore();
  const title = getPageTitle(pathname);
  const group = getPageGroup(pathname);

  return (
    <header className="flex h-header-height shrink-0 items-center gap-2 border-b border-border/50 px-3">
      {/* Mobile hamburger */}
      <Button
        variant="ghost"
        size="icon"
        className="size-8 lg:hidden"
        onClick={toggleSidebar}
        aria-label="Toggle sidebar"
      >
        <Menu className="size-4" />
      </Button>

      {/* Desktop collapse toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="hidden size-8 lg:inline-flex"
        onClick={toggleSidebarCollapsed}
        aria-label="Collapse sidebar"
      >
        {sidebarCollapsed ? (
          <PanelLeftOpen className="size-4" />
        ) : (
          <PanelLeftClose className="size-4" />
        )}
      </Button>

      {/* Breadcrumb-style page indicator */}
      <div className="flex items-center gap-1.5 text-[12px]">
        {group && (
          <>
            <span className="text-[var(--text-muted)]">{group}</span>
            <span className="text-[var(--text-muted)]">/</span>
          </>
        )}
        <span className="font-medium text-[var(--text-secondary)]">
          {title}
        </span>
      </div>

      {/* Right cluster */}
      <div className="ml-auto flex items-center gap-2">
        {/* BTC ticker placeholder */}
        <span className="hidden font-mono text-[11px] tabular-nums text-[var(--text-muted)] sm:inline-flex items-center gap-1">
          BTC
          <span className="text-[var(--text-secondary)]">--</span>
        </span>

        {/* Data freshness indicator */}
        <span className="size-1.5 rounded-full bg-[var(--text-muted)]" />

        {/* Paper mode badge */}
        <span className="text-[10px] font-medium uppercase tracking-wide text-warning">
          PAPER
        </span>

        {/* Notification bell */}
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Notifications"
        >
          <Bell className="size-4 text-[var(--text-muted)]" />
        </Button>

        {/* Settings */}
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Settings"
        >
          <Settings className="size-4 text-[var(--text-muted)]" />
        </Button>
      </div>
    </header>
  );
}
