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
  ChevronDown,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";

// ── Navigation definition ──

interface NavItem {
  label: string;
  icon: LucideIcon;
  href: string;
  badge?: string;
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

function isExpandable(
  entry: NavItem | ExpandableGroup,
): entry is ExpandableGroup {
  return "items" in entry && Array.isArray((entry as ExpandableGroup).items);
}

const navigation: NavGroup[] = [
  {
    groupLabel: "GENERAL",
    items: [
      { label: "Dashboard", icon: LayoutDashboard, href: "/" },
      { label: "Monthly Analytics", icon: CalendarDays, href: "/analytics" },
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
      { label: "Learning", icon: Brain, href: "/learning", badge: "AI" },
      { label: "Reports", icon: FileText, href: "/learning/reports" },
      { label: "Patterns", icon: Search, href: "/learning/patterns", badge: "AI" },
      { label: "Insights", icon: Lightbulb, href: "/learning/insights", badge: "AI" },
      { label: "Proposals", icon: FlaskConical, href: "/learning/proposals" },
    ],
  },
  {
    groupLabel: "STRATEGY",
    items: [
      { label: "Lab", icon: FlaskConical, href: "/strategy-lab" },
      { label: "Versions", icon: GitBranch, href: "/strategy-lab/versions" },
      {
        label: "Experiments",
        icon: TestTube2,
        href: "/strategy-lab/experiments",
        badge: "BETA",
      },
      { label: "Backtests", icon: History, href: "/strategy-lab/backtests" },
      {
        label: "Quality Gate",
        icon: Shield,
        href: "/strategy-lab/quality-gate",
      },
    ],
  },
  {
    groupLabel: "TOOLS",
    items: [
      { label: "Decision Replay", icon: Play, href: "/replay" },
    ],
  },
  {
    groupLabel: "SUPPORT",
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
              "relative flex h-9 w-10 items-center justify-center rounded-md transition-all duration-150",
              active
                ? "bg-[var(--accent-violet-muted)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)]",
            )}
          />
        }
      >
        <Icon className="size-[18px]" strokeWidth={1.5} />
        {active && (
          <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[var(--accent-violet)]" />
        )}
      </TooltipTrigger>
      <TooltipContent side="right" className="glass-panel-strong text-[var(--text-primary)] text-[12px]">
        {item.label}
      </TooltipContent>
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
        "relative flex h-10 items-center gap-3 rounded-md px-3 text-[13px] transition-all duration-150",
        active
          ? "bg-[var(--accent-violet-muted)] text-[var(--text-primary)] font-medium"
          : "text-[var(--text-secondary)] hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)]",
      )}
    >
      {active && (
        <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent-violet)]" />
      )}
      <Icon className="size-[18px] shrink-0" strokeWidth={1.5} />
      <span className="truncate">{item.label}</span>
      {item.badge && (
        <span
          className={cn(
            "ml-auto text-[9px] font-bold uppercase tracking-wider rounded px-1.5 py-0.5",
            item.badge === "AI"
              ? "bg-[var(--accent-violet-muted)] text-[var(--accent-violet)]"
              : "bg-[var(--accent-cyan-muted)] text-[var(--accent-cyan)]",
          )}
        >
          {item.badge}
        </span>
      )}
    </Link>
  );
}

// ── Sidebar inner content (shared between desktop & mobile sheet) ──

function SidebarNav({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname();
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  function toggleGroupCollapse(label: string) {
    setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col bg-[var(--sidebar-bg)]">
        {/* ── Brand Area ── */}
        <div
          className={cn(
            "flex shrink-0 items-center border-b border-[var(--border-subtle)]",
            collapsed
              ? "h-[56px] flex-col justify-center gap-1.5"
              : "h-[56px] gap-3 px-4",
          )}
        >
          {collapsed ? (
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--accent-violet)] to-[var(--accent-blue)]">
                <span className="text-[13px] font-bold text-white">AI</span>
              </div>
              <span
                className="size-1.5 rounded-full bg-[var(--caution)] animate-pulse-soft"
                title="Paper Trading"
              />
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--accent-violet)] to-[var(--accent-blue)]">
                <span className="text-[13px] font-bold text-white">AI</span>
              </div>
              <div className="flex flex-col">
                <div className="flex items-baseline gap-1">
                  <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                    AI Investor
                  </span>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    Bot
                  </span>
                </div>
                <span className="mt-0.5 inline-flex w-fit items-center gap-1.5 rounded bg-[var(--caution-muted)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--caution)]">
                  <span className="size-1.5 rounded-full bg-[var(--caution)] animate-pulse-soft" />
                  PAPER
                </span>
              </div>
            </div>
          )}
        </div>

        {/* ── Navigation ── */}
        <ScrollArea className="flex-1 overflow-y-auto">
          <nav className="flex flex-col py-2">
            {navigation.map((group) => {
              const isGroupCollapsed =
                collapsedGroups[group.groupLabel] ?? false;

              return (
                <div key={group.groupLabel}>
                  {/* Group label */}
                  {!collapsed && (
                    <button
                      type="button"
                      onClick={() => toggleGroupCollapse(group.groupLabel)}
                      className="flex w-full items-center justify-between px-3 mb-1 mt-4 first:mt-2"
                    >
                      <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
                        {group.groupLabel}
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-3 text-[var(--text-muted)] transition-transform duration-150",
                          isGroupCollapsed && "-rotate-90",
                        )}
                      />
                    </button>
                  )}

                  {/* Collapsed: thin divider between groups */}
                  {collapsed && (
                    <div className="mx-2 my-1.5 border-t border-[var(--border-subtle)]" />
                  )}

                  {/* Group items */}
                  {(!isGroupCollapsed || collapsed) && (
                    <div
                      className={cn(
                        "flex flex-col gap-0.5",
                        collapsed && "items-center py-0.5",
                      )}
                    >
                      {group.items.map((entry) => {
                        if (isExpandable(entry)) {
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

        {/* ── Bottom version ── */}
        <div
          className={cn(
            "flex shrink-0 items-center border-t border-[var(--border-subtle)]",
            collapsed ? "justify-center py-3" : "px-4 py-3",
          )}
        >
          {!collapsed && (
            <span className="text-[10px] text-[var(--text-muted)]">
              AI Investor Bot v0.1
            </span>
          )}
          {collapsed && (
            <span className="text-[9px] text-[var(--text-muted)]">v0.1</span>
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
          "hidden lg:flex shrink-0 border-r border-[var(--border-subtle)] transition-[width] duration-200 ease-out",
          sidebarCollapsed ? "w-[56px]" : "w-[240px]",
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
      </aside>

      {/* Mobile sidebar (Sheet) */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent
          side="left"
          className="w-[240px] p-0 lg:hidden bg-[var(--sidebar-bg)] border-r border-[var(--border-subtle)]"
          showCloseButton={false}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarNav collapsed={false} />
        </SheetContent>
      </Sheet>
    </>
  );
}
