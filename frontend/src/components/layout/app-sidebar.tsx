"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react";
import { ICONS, ICON_STROKE } from "@/config/icons";
import { NAV_SECTIONS, activeItem } from "@/config/navigation";
import { useUiStore } from "@/stores/ui-store";

const SETTINGS_HREF = "/system/settings";

function useActive() {
  const pathname = usePathname();
  return activeItem(pathname);
}

/**
 * Primary navigation (v2): an icon rail of the four sections, plus a text sub-navigation
 * column for the current section when it has child pages. The sub-navigation can be folded
 * away; on mobile the rail becomes a bottom tab bar and the sub-navigation a scrolling pill row.
 */
export function AppSidebar() {
  const active = useActive();
  const { sidebarCollapsed, toggleSidebarCollapsed } = useUiStore();
  const section = active?.section;
  const items = section?.items ?? [];

  return (
    <>
      <nav className="fx-rail" aria-label="Điều hướng chính">
        {NAV_SECTIONS.map((s) => {
          const Icon = ICONS.nav[s.id];
          const current = s.id === section?.id;
          return (
            <Link
              key={s.id}
              href={s.href}
              className="fx-rail-btn"
              data-active={current}
              data-ai={s.id === "ai"}
              aria-label={s.label}
              aria-current={current ? "page" : undefined}
            >
              <Icon size={20} strokeWidth={ICON_STROKE} aria-hidden />
              <span className="fx-rail-tip">{s.label}</span>
            </Link>
          );
        })}
        <div className="fx-rail-end flex flex-col gap-3">
          {items.length > 0 && (
            <button
              type="button"
              className="fx-rail-btn"
              onClick={toggleSidebarCollapsed}
              aria-label={sidebarCollapsed ? "Mở menu con" : "Thu gọn menu con"}
              aria-expanded={!sidebarCollapsed}
            >
              {sidebarCollapsed
                ? <PanelLeftOpen size={20} strokeWidth={ICON_STROKE} aria-hidden />
                : <PanelLeftClose size={20} strokeWidth={ICON_STROKE} aria-hidden />}
              <span className="fx-rail-tip">{sidebarCollapsed ? "Mở menu con" : "Thu gọn menu con"}</span>
            </button>
          )}
          <Link href={SETTINGS_HREF} className="fx-rail-btn" aria-label="Cài đặt">
            <Settings size={20} strokeWidth={ICON_STROKE} aria-hidden />
            <span className="fx-rail-tip">Cài đặt</span>
          </Link>
        </div>
      </nav>

      {items.length > 0 && !sidebarCollapsed && (
        <nav className="fx-subnav" aria-label={section?.label}>
          <div className="fx-subnav-title">{section?.label}</div>
          {items.map((it) => (
            <Link key={it.href} href={it.href} data-active={it.href === active?.item?.href}
              aria-current={it.href === active?.item?.href ? "page" : undefined}>
              {it.label}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}

/** Mobile: sub-pages of the current section as a horizontal pill row above the page. */
export function MobileSubnav() {
  const active = useActive();
  const items = active?.section.items ?? [];
  if (items.length === 0) return null;
  return (
    <nav className="fx-subnav-mobile" aria-label={active?.section.label}>
      {items.map((it) => (
        <Link key={it.href} href={it.href} data-active={it.href === active?.item?.href}>
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/** Mobile: the four sections as a floating bottom tab bar. */
export function MobileNav() {
  const active = useActive();
  return (
    <nav className="fx-mobile-nav" aria-label="Điều hướng chính">
      {NAV_SECTIONS.map((s) => {
        const Icon = ICONS.nav[s.id];
        return (
          <Link key={s.id} href={s.href} data-active={s.id === active?.section.id}
            aria-current={s.id === active?.section.id ? "page" : undefined}>
            <Icon size={20} strokeWidth={ICON_STROKE} aria-hidden />
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
