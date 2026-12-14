"use client";

import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen, Bell, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  "/system/health": "System Health",
  "/system/data-sources": "Data Sources",
  "/system/scheduler": "Scheduler",
  "/system/audit": "Audit Log",
  "/system/settings": "Settings",
};

function getPageTitle(pathname: string): string {
  if (pathnameToTitle[pathname]) return pathnameToTitle[pathname];
  // Handle dynamic routes like /market/[symbol]
  if (pathname.startsWith("/market/")) return "Market Detail";
  return "AI Investor Bot";
}

export function AppHeader() {
  const pathname = usePathname();
  const { toggleSidebar, sidebarCollapsed, toggleSidebarCollapsed } =
    useUiStore();
  const title = getPageTitle(pathname);

  return (
    <header className="flex h-header-height shrink-0 items-center gap-3 border-b border-border bg-[var(--surface)] px-4 lg:px-6">
      {/* Mobile hamburger */}
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={toggleSidebar}
        aria-label="Toggle sidebar"
      >
        <Menu className="size-5" />
      </Button>

      {/* Desktop collapse toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="hidden lg:inline-flex"
        onClick={toggleSidebarCollapsed}
        aria-label="Collapse sidebar"
      >
        {sidebarCollapsed ? (
          <PanelLeftOpen className="size-5" />
        ) : (
          <PanelLeftClose className="size-5" />
        )}
      </Button>

      <h2 className="text-section-title text-[var(--text-primary)]">{title}</h2>

      <Badge className="ml-1 bg-success/20 text-success border-success/30 text-[10px] px-1.5 py-0 h-4">
        PAPER MODE
      </Badge>

      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Notifications">
          <Bell className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="User menu">
          <User className="size-4" />
        </Button>
      </div>
    </header>
  );
}
