"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Activity, ArrowLeftRight, BrainCircuit, ChevronDown, House, Settings, type LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { ICON_STROKE } from "@/config/icons";
import { NAV_SECTIONS, type SectionId } from "@/config/navigation";
import "./fx.css";

type SectionKey = SectionId;

const RAIL: { key: SectionKey; label: string; icon: LucideIcon; href: string }[] = [
  { key: "overview", label: "Tổng quan", icon: House, href: "/design-system/prototype/dashboard" },
  { key: "trading", label: "Giao dịch", icon: ArrowLeftRight, href: NAV_SECTIONS[1].href },
  { key: "ai", label: "Trí tuệ AI", icon: BrainCircuit, href: "/design-system/prototype/experiments" },
  { key: "system", label: "Hệ thống", icon: Activity, href: NAV_SECTIONS[3].href },
];

/**
 * Prototype application frame: header, icon rail, optional section sub-navigation.
 * Sub-navigation items come from the real NAV_SECTIONS so the approved structure is unchanged.
 */
export function FxFrame({
  section,
  activeHref,
  children,
}: {
  section: SectionKey;
  activeHref?: string;
  children: ReactNode;
}) {
  const sub = NAV_SECTIONS.find((s) => s.id === section);
  const children_ = sub?.items ?? [];

  return (
    <div className="fx">
      <div className="fx-frame">
        <header className="fx-header">
          <div className="fx-brand">
            <LogoMark size={36} />
            <div>
              AI Investor
              <small>Giao dịch giả lập</small>
            </div>
          </div>
          <div className="fx-header-spacer" />
          <div className="fx-pill fx-status-pill" role="status" aria-label="Trạng thái hệ thống">
            <span className="fx-paper">PAPER</span>
            <span><span className="fx-dot" />Hệ thống ổn định</span>
            <span><span className="fx-dot" />Dữ liệu mới</span>
            <span>Phân tích lúc <b>04:49 UTC</b></span>
          </div>
          <button type="button" className="fx-user" aria-label="Chiến lược đang chạy">
            <span className="fx-avatar">v12</span>
            <span className="fx-user-text text-left">
              <span className="fx-user-name">
                Chiến lược v12 <ChevronDown className="chev" size={16} strokeWidth={ICON_STROKE} />
              </span>
              <span className="fx-user-sub">SMA50 + Short RS-1</span>
            </span>
          </button>
        </header>

        <div className="fx-body">
          <nav className="fx-rail" aria-label="Điều hướng chính">
            {RAIL.map((r) => (
              <Link
                key={r.key}
                href={r.href}
                className="fx-rail-btn"
                data-active={r.key === section}
                data-ai={r.key === "ai"}
                aria-label={r.label}
                aria-current={r.key === section ? "page" : undefined}
              >
                <r.icon size={20} strokeWidth={ICON_STROKE} />
                <span className="fx-rail-tip">{r.label}</span>
              </Link>
            ))}
            <Link href="/settings" className="fx-rail-btn fx-rail-end" aria-label="Cài đặt">
              <Settings size={20} strokeWidth={ICON_STROKE} />
              <span className="fx-rail-tip">Cài đặt</span>
            </Link>
          </nav>

          {children_.length > 0 && (
            <nav className="fx-subnav" aria-label={sub?.label}>
              <div className="fx-subnav-title">{sub?.label}</div>
              {children_.map((it) => (
                <Link key={it.href} href={it.href} data-active={it.href === activeHref}>
                  {it.label}
                </Link>
              ))}
            </nav>
          )}

          <main className="fx-main">{children}</main>
        </div>
      </div>

      <nav className="fx-mobile-nav" aria-label="Điều hướng chính">
        {RAIL.map((r) => (
          <Link key={r.key} href={r.href} data-active={r.key === section}>
            <r.icon size={20} strokeWidth={ICON_STROKE} />
            {r.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
