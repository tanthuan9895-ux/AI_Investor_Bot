"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Brain,
  LayoutDashboard,
  BarChart3,
  Zap,
  CheckCircle,
  Wallet,
  ArrowLeftRight,
  FileText,
  Search,
  Lightbulb,
  FlaskConical,
  GitBranch,
  TestTube2,
  History,
  Shield,
  Play,
  Activity,
  Database,
  Clock,
  ScrollText,
  Settings,
  ChevronRight,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";

// ── Navigation definition ──

interface NavItem {
  label: string;
  icon: LucideIcon;
  href: string;
}

interface NavGroup {
  groupLabel: string;
  items: (NavItem | ExpandableGroup)[];
}

interface ExpandableGroup {
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

function isExpandable(entry: NavItem | ExpandableGroup): entry is ExpandableGroup {
  return "items" in entry;
}

const navigation: NavGroup[] = [
  {
    groupLabel: "OVERVIEW",
    items: [
      { label: "Dashboard", icon: LayoutDashboard, href: "/" },
      { label: "Monthly Analytics", icon: CalendarDays, href: "/analytics" },
    ],
  },
  {
    groupLabel: "MARKETS",
    items: [
      { label: "Market Intelligence", icon: BarChart3, href: "/market" },
    ],
  },
  {
    groupLabel: "TRADING",
    items: [
      { label: "Signals", icon: Zap, href: "/signals" },
      { label: "Approvals", icon: CheckCircle, href: "/approvals" },
      { label: "Portfolio", icon: Wallet, href: "/portfolio" },
      { label: "Trades", icon: ArrowLeftRight, href: "/trades" },
    ],
  },
  {
    groupLabel: "AI ENGINE",
    items: [
      { label: "Learning", icon: Brain, href: "/learning" },
      { label: "Reports", icon: FileText, href: "/learning/reports" },
      { label: "Patterns", icon: Search, href: "/learning/patterns" },
      { label: "Insights", icon: Lightbulb, href: "/learning/insights" },
      { label: "Proposals", icon: FlaskConical, href: "/learning/proposals" },
    ],
  },
  {
    groupLabel: "STRATEGY",
    items: [
      { label: "Lab", icon: FlaskConical, href: "/strategy-lab" },
      { label: "Versions", icon: GitBranch, href: "/strategy-lab/versions" },
      { label: "Experiments", icon: TestTube2, href: "/strategy-lab/experiments" },
      { label: "Backtests", icon: History, href: "/strategy-lab/backtests" },
      { label: "Quality Gate", icon: Shield, href: "/strategy-lab/quality-gate" },
    ],
  },
  {
    groupLabel: "REPLAY",
    items: [
      { label: "Decision Replay", icon: Play, href: "/replay" },
    ],
  },
  {
    groupLabel: "SYSTEM",
    items: [
      { label: "Health", icon: Activity, href: "/system/health" },
      { label: "Data Sources", icon: Database, href: "/system/data-sources" },
      { label: "Scheduler", icon: Clock, href: "/system/scheduler" },
      { label: "Audit Log", icon: ScrollText, href: "/system/audit" },
      { label: "Settings", icon: Settings, href: "/system/settings" },
    ],
  },
];

// ── Helper: check if a pathname is active for a given href ──

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

// ── Collapsed nav item with tooltip ──

function CollapsedNavItem({
  item,
  active,
}: {
  item: NavItem;
  active: boolean;
}) {
  const Icon = item.icon;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href={item.href}
            className={cn(
              "relative flex h-8 w-10 items-center justify-center transition-colors",
              active
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--surface)]",
            )}
          />
        }
      >
        <Icon className="size-4" />
        {active && (
          <span className="absolute left-0 top-1 bottom-1 w-0.5 bg-primary" />
        )}
      </TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

// ── Expanded nav link ──

function NavLink({
  item,
  active,
}: {
  item: NavItem;
  active: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "relative flex h-8 items-center gap-2.5 px-3 text-[13px] transition-colors",
        active
          ? "bg-[var(--surface)] font-medium text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)]",
      )}
    >
      {active && (
        <span className="absolute left-0 top-1 bottom-1 w-0.5 bg-primary" />
      )}
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

// ── Sidebar inner content (shared between desktop & mobile sheet) ──

function SidebarNav({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  function toggleGroupCollapse(label: string) {
    setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col bg-sidebar">
        {/* Logo area */}
        <div
          className={cn(
            "flex h-header-height shrink-0 items-center border-b border-sidebar-border",
            collapsed ? "justify-center px-0" : "gap-2.5 px-4",
          )}
        >
          {collapsed ? (
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-sm font-bold tracking-tight text-primary">
                AIQ
              </span>
              <span className="size-1.5 rounded-full bg-warning" title="Paper Mode" />
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-primary">
                  AIQ
                </span>
                <span className="text-[13px] font-medium text-sidebar-foreground">
                  AI Investor Bot
                </span>
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="size-1.5 rounded-full bg-warning" />
                <span className="text-[10px] uppercase tracking-wide text-warning">
                  Paper
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Navigation */}
        <ScrollArea className="flex-1 overflow-y-auto">
          <nav className="flex flex-col py-2">
            {navigation.map((group) => {
              const isGroupCollapsed = collapsedGroups[group.groupLabel] ?? false;

              return (
                <div key={group.groupLabel} className="mb-1">
                  {/* Group label */}
                  {!collapsed && (
                    <button
                      type="button"
                      onClick={() => toggleGroupCollapse(group.groupLabel)}
                      className="flex w-full items-center justify-between px-4 pb-1 pt-3 first:pt-1"
                    >
                      <span className="text-[10px] font-medium uppercase tracking-widest text-[var(--text-muted)]">
                        {group.groupLabel}
                      </span>
                      <ChevronRight
                        className={cn(
                          "size-3 text-[var(--text-muted)] transition-transform duration-150",
                          !isGroupCollapsed && "rotate-90",
                        )}
                      />
                    </button>
                  )}

                  {/* Group items */}
                  {(!isGroupCollapsed || collapsed) && (
                    <div className={cn("flex flex-col", collapsed && "items-center gap-0.5")}>
                      {group.items.map((entry) => {
                        if (isExpandable(entry)) {
                          // Expandable sub-group (not used in current nav but supported)
                          return entry.items.map((sub) => {
                            const active = isActive(pathname, sub.href);
                            return collapsed ? (
                              <CollapsedNavItem
                                key={sub.href}
                                item={sub}
                                active={active}
                              />
                            ) : (
                              <NavLink
                                key={sub.href}
                                item={sub}
                                active={active}
                              />
                            );
                          });
                        }

                        const active = isActive(pathname, entry.href);
                        return collapsed ? (
                          <CollapsedNavItem
                            key={entry.href}
                            item={entry}
                            active={active}
                          />
                        ) : (
                          <NavLink
                            key={entry.href}
                            item={entry}
                            active={active}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </ScrollArea>

        {/* Bottom status */}
        <div
          className={cn(
            "flex shrink-0 items-center border-t border-sidebar-border",
            collapsed ? "justify-center py-3" : "gap-2 px-4 py-3",
          )}
        >
          <span className="size-1.5 rounded-full bg-success" />
          {!collapsed && (
            <span className="text-[11px] text-[var(--text-muted)]">System</span>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}

// ── Main export ──

export function AppSidebar() {
  const { sidebarOpen, setSidebarOpen, sidebarCollapsed } = useUiStore();

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:flex shrink-0 border-r border-sidebar-border transition-[width] duration-200 ease-out",
          sidebarCollapsed ? "w-sidebar-collapsed" : "w-sidebar-width",
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
      </aside>

      {/* Mobile sidebar (Sheet) */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent
          side="left"
          className="w-sidebar-width p-0 lg:hidden"
          showCloseButton={false}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarNav collapsed={false} />
        </SheetContent>
      </Sheet>
    </>
  );
}
