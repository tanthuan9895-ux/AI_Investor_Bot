/**
 * Plain-language (Vietnamese) descriptions of backend events and experiment results.
 * Only re-labels what the backend says; values are taken from the payload, never computed.
 */

import type { Criterion, Experiment, SystemEvent } from "./api";

export type Tone = "gain" | "loss" | "warn" | "muted" | "neutral" | "ai";
export type ActivityIcon = "close" | "open" | "signal" | "blocked" | "experiment" | "data" | "error";

export interface ActivityRow {
  id: number;
  icon: ActivityIcon;
  title: string;
  detail: string;
  status: string;
  tone: Tone;
  /** net USDT for a closed paper trade, as written by the executor; null otherwise */
  value: number | null;
  time: string;
  raw: string;
}

const pair = (msg: string) => {
  const m = msg.match(/\b([A-Z0-9]{2,10})USDT\b/);
  return m ? `${m[1]}/USDT` : null;
};

const side = (msg: string) => (/\bSHORT\b/.test(msg) ? "SHORT" : /\bLONG\b/.test(msg) ? "LONG" : null);
const sideLabel = (msg: string) => ({ SHORT: "Short giả định", LONG: "Long" } as Record<string, string>)[side(msg) ?? ""] ?? null;

export function describeEvent(e: SystemEvent): ActivityRow {
  const p = pair(e.message);
  const base = { id: e.id, time: e.created_at, raw: e.message, value: null as number | null };
  const join = (...xs: (string | null)[]) => xs.filter(Boolean).join(" · ");

  switch (e.type) {
    case "paper_entry": {
      const s = side(e.message);
      return { ...base, icon: "open", tone: "neutral", status: "Đang mở",
        title: s === "SHORT" ? "Mở lệnh Short giả định" : s === "LONG" ? "Mở lệnh Long" : "Mở lệnh",
        detail: join(p) || "Lệnh giả lập" };
    }
    case "paper_exit": {
      const net = e.message.match(/\bnet ([-+]?\d+(?:\.\d+)?) USDT/);
      const value = net ? Number(net[1]) : null;
      const why = /^TP\b/.test(e.message) ? "chốt lời" : /^SL\b/.test(e.message) ? "cắt lỗ" : null;
      return { ...base, value, icon: "close", status: "Đã đóng",
        tone: value == null ? "neutral" : value > 0 ? "gain" : value < 0 ? "loss" : "neutral",
        title: "Đóng lệnh", detail: join(p, why) || "Lệnh giả lập" };
    }
    case "paper_order_rejected":
      return { ...base, icon: "blocked", tone: "warn", status: "Bị từ chối", title: "Lệnh giả lập bị từ chối", detail: join(p) || "—" };
    case "signal_approved":
      return { ...base, icon: "signal", tone: "neutral", status: "Đã duyệt", title: "Tín hiệu được duyệt", detail: join(p, sideLabel(e.message)) || "—" };
    case "signal_rejected":
    case "signal_auto_rejected":
      return { ...base, icon: "signal", tone: "muted", status: "Bỏ qua", title: "Tín hiệu không vào lệnh", detail: join(p, sideLabel(e.message)) || "—" };
    case "signal_risk_rejected": {
      const why = /insufficient virtual cash/i.test(e.message) ? "không đủ tiền ảo"
        : /max.*position|concurrent/i.test(e.message) ? "đã đủ số vị thế tối đa" : "vượt giới hạn rủi ro";
      return { ...base, icon: "blocked", tone: "warn", status: "Bị chặn", title: "Quản lý rủi ro chặn tín hiệu", detail: join(p, sideLabel(e.message), why) };
    }
    case "experiments_run":
      return { ...base, icon: "experiment", tone: "ai", status: "Hoàn tất", title: "Chạy thí nghiệm", detail: "Học máy" };
    case "experiment_accepted":
      return { ...base, icon: "experiment", tone: "gain", status: "Đạt", title: "Thí nghiệm đạt", detail: "Chờ bạn quyết định" };
    case "experiment_rejected":
      return { ...base, icon: "experiment", tone: "loss", status: "Bị loại", title: "Thí nghiệm bị loại", detail: "Học máy" };
    case "experiment_inconclusive":
      return { ...base, icon: "experiment", tone: "warn", status: "Chưa kết luận", title: "Thí nghiệm chưa kết luận", detail: "Học máy" };
    case "strategy_rewrite_proposed":
      return { ...base, icon: "experiment", tone: "ai", status: "Chờ bạn duyệt", title: "Đề xuất đổi chiến lược", detail: "Học máy" };
    case "backfill_complete": {
      const m = e.message.match(/\/(\w+): (\d+) candles stored/);
      const tf = m ? ({ "1h": "nến 1 giờ", "4h": "nến 4 giờ", "1d": "nến ngày" } as Record<string, string>)[m[1]] ?? m[1] : null;
      return { ...base, icon: "data", tone: "muted", status: "Hoàn tất", title: "Lưu nến lịch sử",
        detail: join(p, tf, m ? `${Number(m[2]).toLocaleString("vi-VN")} nến` : null) || "Dữ liệu" };
    }
    case "history_backfill":
      return { ...base, icon: "data", tone: "muted", status: "Hoàn tất", title: "Bổ sung dữ liệu lịch sử", detail: "Dữ liệu" };
    case "backfill_error":
    case "collection_error":
      return { ...base, icon: "error", tone: "loss", status: "Lỗi", title: "Lỗi thu thập dữ liệu", detail: join(p) || "Dữ liệu" };
    default:
      return { ...base, icon: "data", tone: "muted", status: "Ghi nhận", title: e.type.replace(/_/g, " "), detail: e.source };
  }
}

/* ---------------- experiments ---------------- */

const CRITERIA: [RegExp, string][] = [
  [/development trades/i, "Số lệnh giai đoạn phát triển"],
  [/candidate net R/i, "Net R của ứng viên sau phí"],
  [/paired weekly R vs baseline/i, "Chênh lệch R theo tuần so với gốc"],
  [/share of quarters/i, "Tỉ lệ quý có net R dương"],
  [/symbols with positive/i, "Số coin có net R dương"],
  [/holdout/i, "Kiểm tra trên dữ liệu niêm phong"],
  [/^OOS trades/i, "Số lệnh ngoài mẫu"],
  [/^OOS net PnL/i, "Lời/lỗ ròng ngoài mẫu sau phí"],
  [/^OOS profit factor/i, "Profit Factor ngoài mẫu"],
  [/^OOS expectancy/i, "Kỳ vọng R ngoài mẫu so với gốc"],
];

export function criterionLabel(c: string): string {
  return CRITERIA.find(([re]) => re.test(c))?.[1] ?? c;
}

export const VERDICT: Record<string, { label: string; tone: Tone }> = {
  VALIDATED: { label: "Đạt", tone: "gain" },
  ACCEPTED: { label: "Đạt", tone: "gain" },
  REJECTED: { label: "Bị loại", tone: "loss" },
  INCONCLUSIVE: { label: "Chưa kết luận", tone: "warn" },
};

export const passed = (e: Experiment) => e.verdict === "VALIDATED" || e.verdict === "ACCEPTED";

export function hypothesisOf(e: Experiment): string {
  return e.reasons?.find((r) => r.hypothesis)?.hypothesis ?? `#${e.id}`;
}

/** The first failed criterion, as the backend reported it. */
export function firstFailure(e: Experiment): Criterion | null {
  return e.reasons?.find((r) => r.criterion && r.pass === false) ?? null;
}
