"use client";

import { usePathname } from "next/navigation";
import { PanelLeft, Bell, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/stores/ui-store";

/* ── Route → title map ── */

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
  const { toggleSidebar, toggleSidebarCollapsed } = useUiStore();
  const title = getPageTitle(pathname);
  const group = getPageGroup(pathname);

  return (
    <header className="flex h-header-height shrink-0 items-center gap-2 border-b border-subtle bg-transparent px-3">
      {/* Mobile hamburger */}
      <Button
        variant="ghost"
        size="icon"
        className="size-8 lg:hidden"
        onClick={toggleSidebar}
        aria-label="Toggle sidebar"
      >
        <PanelLeft className="size-[18px]" />
      </Button>

      {/* Desktop collapse toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="hidden size-8 lg:inline-flex"
        onClick={toggleSidebarCollapsed}
        aria-label="Collapse sidebar"
      >
        <PanelLeft className="size-[18px]" />
      </Button>

      {/* Breadcrumb-style page context */}
      <div className="flex items-center gap-1.5">
        {group && (
          <>
            <span className="text-[11px] text-tt">{group}</span>
            <span className="text-[11px] text-tt">/</span>
          </>
        )}
        <span className="text-[13px] font-medium text-tp">{title}</span>
      </div>

      {/* Right cluster */}
      <div className="ml-auto flex items-center gap-3">
        {/* Market mini-strip */}
        <div className="hidden items-center gap-3 sm:flex">
          <span className="font-mono text-[11px] text-ts tabular-nums">
            BTC <span className="text-ts">--</span>
          </span>
          <span className="font-mono text-[11px] text-ts tabular-nums">
            ETH <span className="text-ts">--</span>
          </span>
        </div>

        {/* Vertical divider */}
        <div className="hidden h-5 w-px bg-border-default sm:block" />

        {/* Paper badge */}
        <span className="text-[9px] uppercase tracking-wider font-semibold text-caution bg-caution-muted px-1.5 py-0.5 rounded">
          PAPER
        </span>

        {/* Notification bell */}
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Notifications"
        >
          <Bell className="size-[18px] text-ts" />
        </Button>

        {/* Settings */}
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Settings"
        >
          <Settings className="size-[18px] text-ts" />
        </Button>
      </div>
    </header>
  );
}
