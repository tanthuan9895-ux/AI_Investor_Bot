"use client";

import { PanelLeft } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";
import { useDashboardHealth } from "@/features/dashboard/hooks/use-dashboard";
import { useSystemStatus } from "@/features/overview/executive-overview";
import { hhmm } from "@/features/overview/model";

type PillTone = "ok" | "bad" | "unknown";

const PILL_DOT: Record<PillTone, string> = {
  ok: "bg-[var(--profit)] text-[var(--profit)]",
  bad: "bg-[var(--loss)] text-[var(--loss)]",
  unknown: "bg-[var(--text-muted)] text-[var(--text-muted)]",
};

function StatusPill({ tone, label }: { tone: PillTone; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1">
      <span className={`status-dot ${PILL_DOT[tone]}`} />
      <span className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</span>
    </div>
  );
}

/* ── Route -> title map (for future breadcrumb / page-title display) ── */

const pathnameToTitle: Record<string, string> = {
  "/": "Tổng quan",
  "/performance": "Hiệu suất",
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
  "/analytics": "Performance",
  "/performance": "Performance",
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

export function getPageTitle(pathname: string): string {
  if (pathnameToTitle[pathname]) return pathnameToTitle[pathname];
  if (pathname.startsWith("/market/")) return "Market Detail";
  return "AI Investor Bot";
}

export function getPageGroup(pathname: string): string | null {
  if (pathnameToGroup[pathname]) return pathnameToGroup[pathname];
  if (pathname.startsWith("/market/")) return "Markets";
  return null;
}

export function AppHeader() {
  const { toggleSidebar, toggleSidebarCollapsed } = useUiStore();
  const health = useDashboardHealth();
  const status = useSystemStatus();
  const st = status.data;

  const dataTone: PillTone = st ? (st.data.all_fresh ? "ok" : "bad") : status.isError ? "bad" : "unknown";
  const dataLabel = st
    ? st.data.all_fresh
      ? "Dữ liệu mới"
      : `Dữ liệu cũ: ${st.data.stale.length} chuỗi`
    : status.isError
      ? "Không rõ trạng thái dữ liệu"
      : "Đang kiểm tra dữ liệu…";
  const sysTone: PillTone = health.data ? (health.data.status === "ok" ? "ok" : "bad") : health.isError ? "bad" : "unknown";
  const sysLabel = health.data
    ? health.data.status === "ok"
      ? "Hệ thống ổn định"
      : "Hệ thống có lỗi"
    : health.isError
      ? "Không kết nối được API"
      : "Đang kiểm tra…";

  return (
    <header className="flex h-[56px] shrink-0 items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-deepest)] px-4">
      <button
        type="button"
        className="flex size-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)] lg:hidden"
        onClick={toggleSidebar}
        aria-label="Mở menu"
      >
        <PanelLeft className="size-[18px]" />
      </button>
      <button
        type="button"
        className="hidden size-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-highlight)] hover:text-[var(--text-primary)] lg:flex"
        onClick={toggleSidebarCollapsed}
        aria-label="Thu gọn menu"
      >
        <PanelLeft className="size-[18px]" />
      </button>

      <span className="rounded-md bg-[var(--caution-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--caution)]"
        title="Giao dịch giấy: tiền ảo, không có lệnh thật nào được gửi lên sàn">
        PAPER
      </span>

      <div className="flex-1" />

      <div className="flex min-w-0 items-center gap-2 overflow-hidden">
        <StatusPill tone={sysTone} label={sysLabel} />
        <span className="hidden sm:inline-flex"><StatusPill tone={dataTone} label={dataLabel} /></span>
        <span className="hidden md:inline text-[12px] text-[var(--text-muted)]"
          title="Lần quét chiến lược thành công gần nhất (từ lần khởi động API gần nhất)">
          Phân tích lúc {hhmm(st?.last_analysis)}
        </span>
        {st?.strategy && (
          <span className="hidden lg:inline text-[12px] text-[var(--text-secondary)]" title={st.strategy.name}>
            Chiến lược v{st.strategy.version}
          </span>
        )}
      </div>
    </header>
  );
}
