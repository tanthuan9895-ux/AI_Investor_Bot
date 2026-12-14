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
      {
        label: "Experiments",
        icon: TestTube2,
        href: "/strategy-lab/experiments",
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
    groupLabel: "REPLAY",
    items: [{ label: "Decision Replay", icon: Play, href: "/replay" }],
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
              "relative flex h-9 w-10 items-center justify-center rounded transition-colors duration-150",
              active
                ? "bg-primary-muted text-tp"
                : "text-ts hover:bg-surface-1/50 hover:text-tp",
            )}
          />
        }
      >
        <Icon className="size-[18px]" strokeWidth={1.5} />
        {active && (
          <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-primary" />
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
        "relative flex h-9 items-center gap-2.5 rounded px-3 text-[13px] transition-colors duration-150",
        active
          ? "bg-primary-muted text-tp font-medium"
          : "text-ts hover:bg-surface-1/50 hover:text-tp",
      )}
    >
      {active && (
        <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-primary" />
      )}
      <Icon className="size-[18px] shrink-0" strokeWidth={1.5} />
      <span className="truncate">{item.label}</span>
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
      <div className="flex h-full flex-col bg-sidebar">
        {/* ── Brand Area ── */}
        <div
          className={cn(
            "flex shrink-0 items-center border-b border-subtle",
            collapsed
              ? "h-header-height flex-col justify-center gap-1"
              : "h-header-height gap-2.5 px-4",
          )}
        >
          {collapsed ? (
            <>
              <span className="text-[15px] font-bold text-primary">Q</span>
              <span
                className="size-1.5 rounded-full bg-caution"
                title="Paper Trading"
              />
            </>
          ) : (
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-bold text-primary">Q</span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ts">
                  QUANTUM
                </span>
              </div>
              <span className="mt-1 inline-flex w-fit items-center bg-caution-muted text-caution text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded">
                PAPER TRADING
              </span>
            </div>
          )}
        </div>

        {/* ── Navigation ── */}
        <ScrollArea className="flex-1 overflow-y-auto">
          <nav className="flex flex-col py-2">
            {navigation.map((group, groupIdx) => {
              const isGroupCollapsed =
                collapsedGroups[group.groupLabel] ?? false;

              return (
                <div key={group.groupLabel}>
                  {/* Group divider (between groups, not before first) */}
                  {groupIdx > 0 && !collapsed && (
                    <div className="my-1 border-t border-subtle" />
                  )}

                  {/* Group label */}
                  {!collapsed && (
                    <button
                      type="button"
                      onClick={() => toggleGroupCollapse(group.groupLabel)}
                      className="flex w-full items-center justify-between px-3 py-2"
                    >
                      <span className="text-[10px] font-medium uppercase tracking-[0.15em] text-tm">
                        {group.groupLabel}
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-3.5 text-tm transition-transform duration-150",
                          isGroupCollapsed && "-rotate-90",
                        )}
                      />
                    </button>
                  )}

                  {/* Group items */}
                  {(!isGroupCollapsed || collapsed) && (
                    <div
                      className={cn(
                        "flex flex-col",
                        collapsed && "items-center gap-0.5 py-1",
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

        {/* ── Bottom status ── */}
        <div
          className={cn(
            "flex shrink-0 items-center border-t border-subtle",
            collapsed ? "justify-center py-3" : "gap-2 px-3 py-3",
          )}
        >
          <span className="size-1.5 rounded-full bg-positive" />
          {!collapsed && (
            <span className="text-[10px] text-tt">Connected</span>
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
          "hidden lg:flex shrink-0 border-r border-subtle transition-[width] duration-200 ease-out",
          sidebarCollapsed ? "w-sidebar-collapsed" : "w-sidebar-width",
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
      </aside>

      {/* Mobile sidebar (Sheet) */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent
          side="left"
          className="w-sidebar-width p-0 lg:hidden backdrop-blur"
          showCloseButton={false}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarNav collapsed={false} />
        </SheetContent>
      </Sheet>
    </>
  );
}
