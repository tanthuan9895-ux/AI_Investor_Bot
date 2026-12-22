"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, ArrowLeftRight, BrainCircuit, ChevronDown, LayoutDashboard, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";
import { NAV_SECTIONS, activeItem, type NavSection, type SectionId } from "@/config/navigation";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Logo, LogoMark } from "@/components/brand/logo";

const ICONS: Record<SectionId, LucideIcon> = {
  overview: LayoutDashboard,
  trading: ArrowLeftRight,
  ai: BrainCircuit,
  system: Activity,
};

function SectionIcon({ id, className }: { id: SectionId; className?: string }) {
  const Icon = ICONS[id];
  // violet marks AI features only
  return <Icon size={18} strokeWidth={1.75} aria-hidden className={cn(id === "ai" && "text-ai", className)} />;
}

function Section({ s, collapsed, onNavigate }: { s: NavSection; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = activeItem(pathname);
  const isCurrent = active?.section.id === s.id;
  const [open, setOpen] = useState(isCurrent);
  useEffect(() => {
    if (isCurrent) setOpen(true);
  }, [isCurrent]);

  const row = cn(
    "flex h-[36px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] transition-colors duration-150",
    isCurrent ? "bg-surface-2 font-medium text-fg" : "text-fg-2 hover:bg-surface hover:text-fg",
  );

  if (collapsed) {
    return (
      <Link href={s.href} className={cn(row, "justify-center px-0")} aria-label={s.label} title={s.label}
        aria-current={isCurrent ? "page" : undefined} onClick={onNavigate}>
        <SectionIcon id={s.id} />
      </Link>
    );
  }

  if (s.items.length === 0) {
    return (
      <Link href={s.href} className={row} aria-current={isCurrent && !active?.item ? "page" : undefined} onClick={onNavigate}>
        <SectionIcon id={s.id} />
        <span className="flex-1 truncate">{s.label}</span>
      </Link>
    );
  }

  const listId = `nav-${s.id}`;
  return (
    <div>
      <button type="button" className={row} aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        <SectionIcon id={s.id} />
        <span className="flex-1 truncate text-left">{s.label}</span>
        <ChevronDown size={14} aria-hidden className={cn("text-fg-3 transition-transform duration-150", !open && "-rotate-90")} />
      </button>
      {open && (
        <ul id={listId} className="mt-0.5 flex flex-col gap-px pb-1">
          {s.items.map((i) => {
            const cur = active?.item?.href === i.href;
            return (
              <li key={i.href}>
                <Link href={i.href} aria-current={cur ? "page" : undefined} onClick={onNavigate}
                  className={cn(
                    "relative flex h-[32px] items-center rounded-[8px] pl-[38px] pr-2 text-[13px] transition-colors duration-150",
                    cur ? "text-fg" : "text-fg-3 hover:text-fg",
                  )}>
                  {cur && <span aria-hidden className="absolute left-[20px] top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-brand" />}
                  <span className="truncate">{i.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <div className="flex h-full w-full flex-col">
      <div className={cn("flex h-[56px] flex-none items-center", collapsed ? "justify-center" : "px-4")}>
        {collapsed ? <LogoMark /> : <Logo />}
      </div>
      <nav aria-label="Điều hướng chính" className={cn("flex-1 overflow-y-auto pb-4 pt-2", collapsed ? "px-2" : "px-3")}>
        <div className="flex flex-col gap-1">
          {NAV_SECTIONS.map((s) => (
            <Section key={s.id} s={s} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </div>
      </nav>
      {!collapsed && (
        <div className="flex-none border-t border-line px-4 py-3 text-caption text-fg-3">
          Chỉ giao dịch giả lập · không dùng tiền thật
        </div>
      )}
    </div>
  );
}

export function AppSidebar() {
  const { sidebarOpen, setSidebarOpen, sidebarCollapsed } = useUiStore();
  return (
    <>
      <aside
        className={cn(
          "hidden flex-none border-r border-line bg-bg transition-[width] duration-200 ease-out lg:flex",
          sidebarCollapsed ? "w-[64px]" : "w-[248px]",
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
      </aside>

      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-[280px] p-0 lg:hidden" showCloseButton={false}>
          <SheetTitle className="sr-only">Điều hướng</SheetTitle>
          <SidebarNav collapsed={false} onNavigate={() => setSidebarOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
