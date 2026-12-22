/**
 * Primary navigation: exactly four sections (docs/ui-redesign/UI_REDESIGN_IMPLEMENTATION_PLAN.md).
 * Every existing route stays reachable: either as a sub-item or through `alsoActiveFor`
 * (detail pages, and pages reached by links from a section page).
 */

export type SectionId = "overview" | "trading" | "ai" | "system";

export interface NavLink {
  label: string;
  href: string;
  /** Extra path prefixes that mark this item active (detail pages, merged pages). */
  alsoActiveFor?: string[];
}

export interface NavSection {
  id: SectionId;
  label: string;
  href: string;
  items: NavLink[];
  alsoActiveFor?: string[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: "overview",
    label: "Tổng quan",
    href: "/",
    items: [],
    // reports reached from the dashboard chart
    alsoActiveFor: ["/performance", "/analytics"],
  },
  {
    id: "trading",
    label: "Giao dịch",
    href: "/signals",
    items: [
      // "Chờ duyệt" becomes a tab of Tín hiệu in stage 3; until then it is a sub-item
      { label: "Tín hiệu", href: "/signals", alsoActiveFor: ["/signals/"] },
      { label: "Chờ duyệt", href: "/approvals" },
      { label: "Vị thế đang mở", href: "/portfolio" },
      { label: "Lịch sử lệnh", href: "/trades" },
      { label: "Thị trường", href: "/market", alsoActiveFor: ["/market/"] },
      // reached from signals/trades in stage 3; listed until then so it stays reachable
      { label: "Xem lại quyết định", href: "/replay", alsoActiveFor: ["/replay/"] },
    ],
  },
  {
    id: "ai",
    label: "Trí tuệ AI",
    href: "/learning",
    items: [
      { label: "Tổng quan học máy", href: "/learning", alsoActiveFor: ["/learning/reports"] },
      // until the stage 4 discovery view exists this opens the strategy lab (config, backtests, forward paper)
      { label: "Khám phá chiến lược", href: "/strategy-lab" },
      { label: "Thí nghiệm", href: "/strategy-lab/experiments" },
      { label: "Backtest", href: "/strategy-lab/backtests" },
      { label: "Quy luật", href: "/learning/patterns" },
      { label: "Nhận định", href: "/learning/insights" },
      { label: "Đề xuất chiến lược", href: "/learning/proposals" },
      { label: "Phiên bản chiến lược", href: "/strategy-lab/versions" },
      { label: "Cổng chất lượng", href: "/strategy-lab/quality-gate" },
    ],
  },
  {
    id: "system",
    label: "Hệ thống",
    href: "/system/health",
    items: [
      { label: "Tình trạng", href: "/system/health", alsoActiveFor: ["/system"] },
      { label: "Nguồn dữ liệu", href: "/system/data-sources" },
      { label: "Lịch chạy", href: "/system/scheduler" },
      { label: "Nhật ký", href: "/system/audit" },
      { label: "Cài đặt", href: "/system/settings" },
    ],
  },
];

const strip = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);

function matches(pathname: string, href: string, also: string[] = []): boolean {
  const p = strip(pathname);
  if (p === href) return true;
  return also.some((a) => (a.endsWith("/") ? p.startsWith(a) : p === a));
}

/** The single most specific nav item for a path (exact href wins over prefixes). */
export function activeItem(pathname: string): { section: NavSection; item: NavLink | null } | null {
  const p = strip(pathname);
  for (const s of NAV_SECTIONS) {
    const exact = s.items.find((i) => i.href === p);
    if (exact) return { section: s, item: exact };
  }
  for (const s of NAV_SECTIONS) {
    const item = s.items.find((i) => matches(p, i.href, i.alsoActiveFor));
    if (item) return { section: s, item };
    if (matches(p, s.href, s.alsoActiveFor)) return { section: s, item: null };
  }
  return null;
}
