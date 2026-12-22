import { cn } from "@/lib/utils";

type Tone = "gain" | "loss" | "warn" | "info" | "ai" | "neutral";

/** Backend status codes → tone + Vietnamese label. Unknown codes fall back to a readable form. */
const STATUS: Record<string, [Tone, string]> = {
  // health / data
  HEALTHY: ["gain", "Ổn định"],
  OK: ["gain", "Ổn định"],
  FRESH: ["gain", "Dữ liệu mới"],
  ACTIVE: ["gain", "Đang chạy"],
  DEGRADED: ["warn", "Suy giảm"],
  STALE: ["warn", "Dữ liệu trễ"],
  WARNING: ["warn", "Cảnh báo"],
  ERROR: ["loss", "Lỗi"],
  // quality gate / experiments
  PASS: ["gain", "Đạt"],
  FAIL: ["loss", "Không đạt"],
  VALIDATED: ["gain", "Đã kiểm định"],
  INCONCLUSIVE: ["warn", "Chưa kết luận"],
  ACCEPTED: ["gain", "Chấp nhận"],
  PROMOTED: ["gain", "Đã nâng cấp"],
  // decisions
  APPROVED: ["gain", "Đã duyệt"],
  AUTO_APPROVED: ["gain", "Tự duyệt"],
  REJECTED: ["loss", "Bị loại"],
  RISK_REJECTED: ["loss", "Loại do rủi ro"],
  AUTO_REJECTED: ["loss", "Tự loại"],
  PENDING: ["warn", "Chờ duyệt"],
  EXPIRED: ["neutral", "Hết hạn"],
  SUPERSEDED: ["neutral", "Bị thay thế"],
  DISCARDED: ["neutral", "Đã bỏ"],
  CANCELLED: ["neutral", "Đã huỷ"],
  // runs
  COMPLETED: ["gain", "Hoàn tất"],
  FAILED: ["loss", "Thất bại"],
  QUEUED: ["neutral", "Đang chờ"],
  RUNNING: ["info", "Đang chạy"],
  TESTING: ["info", "Đang thử"],
  // signals
  WATCHLIST: ["neutral", "Theo dõi"],
  REJECT: ["neutral", "Không đủ điểm"],
  NOT_ACTIONABLE: ["neutral", "Không vào lệnh"],
  NO_TRADE: ["neutral", "Không vào lệnh"],
  PROPOSAL: ["info", "Đề xuất"],
  TRADE_PROPOSAL: ["info", "Đề xuất vào lệnh"],
  STRONG_PROPOSAL: ["info", "Đề xuất mạnh"],
  // trades
  OPEN: ["info", "Đang mở"],
  CLOSED: ["neutral", "Đã đóng"],
  CLOSED_TP: ["gain", "Chốt lời"],
  CLOSED_SL: ["loss", "Cắt lỗ"],
  CLOSED_SIGNAL: ["neutral", "Đóng theo tín hiệu"],
  CLOSED_TIME: ["neutral", "Đóng do hết thời gian"],
  CLOSED_MANUAL: ["neutral", "Đóng tay"],
  LONG: ["info", "Long giả lập"],
  SHORT: ["ai", "Short giả định"],
  // labels
  LEARNING: ["ai", "Học máy"],
  AI: ["ai", "AI"],
  BETA: ["neutral", "Thử nghiệm"],
};

const TONE: Record<Tone, string> = {
  gain: "bg-gain-soft text-gain",
  loss: "bg-loss-soft text-loss",
  warn: "bg-warn-soft text-warn",
  info: "bg-brand-soft text-brand",
  ai: "bg-ai-soft text-ai",
  neutral: "bg-surface-2 text-fg-2",
};

export function statusKey(status: string): string {
  return status.trim().toUpperCase().replace(/[\s-]+/g, "_");
}

/** Vietnamese label for a status code; unknown codes become sentence case ("SOME_CODE" -> "Some code"). */
export function statusLabel(status: string): string {
  const known = STATUS[statusKey(status)];
  if (known) return known[1];
  const words = status.replace(/_/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

interface StatusBadgeProps {
  status: string | null | undefined;
  size?: "sm" | "md";
  className?: string;
}

export function StatusBadge({ status, size = "md", className }: StatusBadgeProps) {
  if (!status) return null;
  const [tone] = STATUS[statusKey(status)] ?? ["neutral"];
  return (
    <span
      title={status}
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full font-medium",
        TONE[tone],
        size === "sm" ? "h-[20px] px-2 text-[12px]" : "h-[22px] px-2.5 text-[12px]",
        className,
      )}
    >
      {statusLabel(status)}
    </span>
  );
}
