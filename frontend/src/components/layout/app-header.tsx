"use client";

import { useHealthCheck, useSystemStatus } from "@/features/system/hooks/use-system";
import { hhmm } from "@/features/overview/model";
import { LogoMark } from "@/components/brand/logo";
import { strategyShort } from "@/lib/strategy-label";

type Tone = "ok" | "warn" | "error" | "unknown";

function Dot({ tone }: { tone: Tone }) {
  return <span className={`fx-dot ${tone === "ok" ? "" : tone === "warn" ? "warn" : "off"}`} aria-hidden />;
}

/** v2 header: brand, one status pill (PAPER, system, data, last analysis), active strategy. */
export function AppHeader() {
  const health = useHealthCheck();
  const status = useSystemStatus();
  const st = status.data;

  const sys: [Tone, string] = health.data
    ? health.data.status === "ok" ? ["ok", "Hệ thống ổn định"] : ["error", "Hệ thống có lỗi"]
    : health.isError ? ["error", "Không kết nối được API"] : ["unknown", "Đang kiểm tra…"];

  const data: [Tone, string] = st
    ? st.data.all_fresh ? ["ok", "Dữ liệu mới"] : ["warn", `Dữ liệu trễ: ${st.data.stale.length} chuỗi`]
    : status.isError ? ["unknown", "Không rõ dữ liệu"] : ["unknown", "Đang kiểm tra dữ liệu…"];

  return (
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
        <span className="fx-paper" title="Chỉ giao dịch giả lập, không dùng tiền thật">PAPER</span>
        <span title={sys[1]}><Dot tone={sys[0]} /><span className="fx-status-text">{sys[1]}</span></span>
        <span title={data[1]}><Dot tone={data[0]} /><span className="fx-status-text">{data[1]}</span></span>
        <span className="fx-status-text fx-status-extra"
          title="Lần quét chiến lược thành công gần nhất (tính từ lần khởi động API gần nhất)">
          Phân tích lúc <b className="num">{hhmm(st?.last_analysis)}</b>
        </span>
      </div>

      {st?.strategy && (
        <div className="fx-user" title={st.strategy.name}>
          <span className="fx-avatar">v{st.strategy.version}</span>
          <span className="fx-user-text">
            <span className="fx-user-name">Chiến lược v{st.strategy.version}</span>
            <span className="fx-user-sub">{strategyShort(st.strategy.name)}</span>
          </span>
        </div>
      )}
    </header>
  );
}
