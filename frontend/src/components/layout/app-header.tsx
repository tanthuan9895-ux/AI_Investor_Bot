"use client";

import { PanelLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";
import { useHealthCheck, useSystemStatus } from "@/features/system/hooks/use-system";
import { hhmm } from "@/features/overview/model";
import { PaperModeBadge } from "@/components/common/paper-mode-badge";
import { StatusDot, type StatusTone } from "@/components/common/status-dot";

/** Compact status strip: PAPER, system, data freshness, last analysis, active strategy. */
export function AppHeader() {
  const { toggleSidebar, toggleSidebarCollapsed } = useUiStore();
  const health = useHealthCheck();
  const status = useSystemStatus();
  const st = status.data;

  const sys: [StatusTone, string] = health.data
    ? health.data.status === "ok" ? ["ok", "Hệ thống ổn định"] : ["error", "Hệ thống có lỗi"]
    : health.isError ? ["error", "Không kết nối được API"] : ["unknown", "Đang kiểm tra…"];

  const data: [StatusTone, string] = st
    ? st.data.all_fresh ? ["ok", "Dữ liệu mới"] : ["warn", `Dữ liệu trễ: ${st.data.stale.length} chuỗi`]
    : status.isError ? ["unknown", "Không rõ dữ liệu"] : ["unknown", "Đang kiểm tra dữ liệu…"];

  const iconBtn = "flex size-[32px] flex-none items-center justify-center rounded-[8px] text-fg-2 transition-colors hover:bg-surface hover:text-fg";

  return (
    <header className="flex h-[56px] flex-none items-center gap-3 border-b border-line bg-bg px-4 md:px-6">
      <button type="button" className={cn(iconBtn, "lg:hidden")} onClick={toggleSidebar} aria-label="Mở menu">
        <PanelLeft size={18} strokeWidth={1.75} />
      </button>
      <button type="button" className={cn(iconBtn, "hidden lg:flex")} onClick={toggleSidebarCollapsed} aria-label="Thu gọn hoặc mở rộng menu">
        <PanelLeft size={18} strokeWidth={1.75} />
      </button>

      <PaperModeBadge />

      <div className="flex min-w-0 flex-1 items-center gap-x-5 overflow-hidden text-[13px] text-fg-2">
        <StatusDot tone={sys[0]} label={sys[1]} />
        <span className="hidden sm:inline-flex"><StatusDot tone={data[0]} label={data[1]} /></span>
        <span className="hidden whitespace-nowrap md:inline" title="Lần quét chiến lược thành công gần nhất (tính từ lần khởi động API gần nhất)">
          Phân tích lúc <span className="num text-fg">{hhmm(st?.last_analysis)}</span>
        </span>
      </div>

      {st?.strategy && (
        <span className="hidden whitespace-nowrap text-[13px] text-fg-2 lg:inline" title={st.strategy.name}>
          Chiến lược <span className="font-medium text-fg">v{st.strategy.version}</span>
        </span>
      )}
    </header>
  );
}
