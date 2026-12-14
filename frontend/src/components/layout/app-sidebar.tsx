"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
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
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

type NavEntry = NavItem | NavGroup;

function isGroup(entry: NavEntry): entry is NavGroup {
  return "items" in entry;
}

const navigation: NavEntry[] = [
  { label: "Overview", icon: LayoutDashboard, href: "/" },
  { label: "Market Intelligence", icon: BarChart3, href: "/market" },
  {
    label: "Trading Center",
    icon: Zap,
    items: [
      { label: "Signals", icon: Zap, href: "/signals" },
      { label: "Approvals", icon: CheckCircle, href: "/approvals" },
      { label: "Portfolio", icon: Wallet, href: "/portfolio" },
      { label: "Trades", icon: ArrowLeftRight, href: "/trades" },
    ],
  },
  { label: "Monthly Analytics", icon: CalendarDays, href: "/analytics" },
  {
    label: "AI Learning",
    icon: Brain,
    items: [
      { label: "Overview", icon: Brain, href: "/learning" },
      { label: "Reports", icon: FileText, href: "/learning/reports" },
      { label: "Patterns", icon: Search, href: "/learning/patterns" },
      { label: "Insights", icon: Lightbulb, href: "/learning/insights" },
      { label: "Proposals", icon: FlaskConical, href: "/learning/proposals" },
    ],
  },
  {
    label: "Strategy Lab",
    icon: FlaskConical,
    items: [
      { label: "Lab Home", icon: FlaskConical, href: "/strategy-lab" },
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
  { label: "Decision Replay", icon: Play, href: "/replay" },
  {
    label: "System",
    icon: Settings,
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

function groupIsActive(pathname: string, group: NavGroup): boolean {
  return group.items.some((item) => isActive(pathname, item.href));
}

// ── Sidebar inner content (shared between desktop & mobile sheet) ──

function SidebarNav({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    // Auto-open groups that contain the active route
    const initial: Record<string, boolean> = {};
    for (const entry of navigation) {
      if (isGroup(entry)) {
        initial[entry.label] = groupIsActive(pathname, entry);
      }
    }
    return initial;
  });

  function toggleGroup(label: string) {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col bg-sidebar">
        {/* Logo */}
        <div
          className={cn(
            "flex h-header-height shrink-0 items-center gap-2 border-b border-sidebar-border px-4",
            collapsed && "justify-center px-0",
          )}
        >
          <Brain className="size-6 shrink-0 text-ai" />
          {!collapsed && (
            <span className="text-sm font-semibold text-sidebar-foreground">
              AI Investor Bot
            </span>
          )}
        </div>

        {/* Paper mode badge */}
        {!collapsed && (
          <div className="px-4 pt-3 pb-1">
            <Badge className="bg-success/20 text-success border-success/30 text-[10px] w-full justify-center">
              PAPER MODE
            </Badge>
          </div>
        )}
        {collapsed && (
          <div className="flex justify-center pt-3 pb-1">
            <div className="size-2 rounded-full bg-success" title="Paper Mode" />
          </div>
        )}

        <Separator className="my-2" />

        {/* Navigation */}
        <ScrollArea className="flex-1 overflow-y-auto">
          <nav className={cn("flex flex-col gap-0.5 p-2", collapsed && "items-center")}>
            {navigation.map((entry) => {
              if (!isGroup(entry)) {
                const active = isActive(pathname, entry.href);
                const Icon = entry.icon;

                if (collapsed) {
                  return (
                    <Tooltip key={entry.label}>
                      <TooltipTrigger
                        render={
                          <Link
                            href={entry.href}
                            className={cn(
                              "flex size-9 items-center justify-center rounded-md transition-colors",
                              active
                                ? "bg-sidebar-accent text-primary"
                                : "text-[var(--text-secondary)] hover:bg-sidebar-accent hover:text-sidebar-foreground",
                            )}
                          />
                        }
                      >
                        <Icon className="size-4" />
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        {entry.label}
                      </TooltipContent>
                    </Tooltip>
                  );
                }

                return (
                  <Link
                    key={entry.label}
                    href={entry.href}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                      active
                        ? "bg-sidebar-accent text-primary font-medium"
                        : "text-[var(--text-secondary)] hover:bg-sidebar-accent hover:text-sidebar-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {entry.label}
                  </Link>
                );
              }

              // Group
              const active = groupIsActive(pathname, entry);
              const open = openGroups[entry.label] ?? false;
              const GroupIcon = entry.icon;

              if (collapsed) {
                // Show only the group icon with tooltip listing sub-items
                return (
                  <Tooltip key={entry.label}>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className={cn(
                            "flex size-9 items-center justify-center rounded-md transition-colors",
                            active
                              ? "bg-sidebar-accent text-primary"
                              : "text-[var(--text-secondary)] hover:bg-sidebar-accent hover:text-sidebar-foreground",
                          )}
                        />
                      }
                    >
                      <GroupIcon className="size-4" />
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      <div className="flex flex-col gap-1">
                        <span className="font-medium">{entry.label}</span>
                        {entry.items.map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                              "text-xs hover:underline",
                              isActive(pathname, item.href) && "text-primary",
                            )}
                          >
                            {item.label}
                          </Link>
                        ))}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                );
              }

              return (
                <div key={entry.label}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(entry.label)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                      active
                        ? "text-primary"
                        : "text-[var(--text-secondary)] hover:bg-sidebar-accent hover:text-sidebar-foreground",
                    )}
                  >
                    <GroupIcon className="size-4 shrink-0" />
                    <span className="flex-1 text-left">{entry.label}</span>
                    <ChevronDown
                      className={cn(
                        "size-3.5 transition-transform",
                        open && "rotate-180",
                      )}
                    />
                  </button>
                  {open && (
                    <div className="ml-4 flex flex-col gap-0.5 border-l border-sidebar-border pl-2">
                      {entry.items.map((item) => {
                        const itemActive = isActive(pathname, item.href);
                        const ItemIcon = item.icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                              "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors",
                              itemActive
                                ? "bg-sidebar-accent text-primary font-medium"
                                : "text-[var(--text-secondary)] hover:bg-sidebar-accent hover:text-sidebar-foreground",
                            )}
                          >
                            <ItemIcon className="size-3.5 shrink-0" />
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </ScrollArea>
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
          "hidden lg:flex shrink-0 border-r border-sidebar-border transition-[width] duration-200",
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
