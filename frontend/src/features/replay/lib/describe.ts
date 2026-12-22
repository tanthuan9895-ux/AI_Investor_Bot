/**
 * Plain-language (Vietnamese) explanation of one replayed decision.
 * Re-labels what the backend stored; nothing is recomputed. Backend reasons are English
 * free text: known shapes are translated, anything else is shown as written.
 */

import { money } from "@/lib/num";
import { directionLabel, isProposal, pairLabel } from "@/lib/trading-labels";
import type { ReplayDetail } from "@/types/replay";

export type Check = "pass" | "fail" | "wait" | "info";

const n = (s: string) => {
  const v = Number(s);
  return Number.isFinite(v) ? money(v, { sign: false, d: 2 }) : s;
};

/** Score class "REJECT" has no badge of its own; it means the same as "REJECTED". */
export const badgeStatus = (s: string | null | undefined) => (s === "REJECT" ? "REJECTED" : s ?? null);

const CLASS_LABEL: Record<string, string> = {
  REJECT: "Bị loại",
  WATCHLIST: "Theo dõi",
  TRADE_PROPOSAL: "Đề xuất vào lệnh",
  STRONG_PROPOSAL: "Đề xuất mạnh",
};
export const classLabel = (s: string | null | undefined) => (s ? CLASS_LABEL[s] ?? s.replace(/_/g, " ").toLowerCase() : "—");

export function regimeLabel(r: string | null | undefined): string {
  if (!r) return "—";
  const high = r.endsWith("_HIGH_VOL");
  const base = r.replace(/_HIGH_VOL$/, "");
  const name = { UPTREND: "Xu hướng tăng", DOWNTREND: "Xu hướng giảm", SIDEWAYS: "Đi ngang" }[base]
    ?? base.replace(/_/g, " ").toLowerCase();
  return high ? `${name}, biến động mạnh` : name;
}

export function trendLabel(t: string | null | undefined): string {
  if (!t) return "—";
  return { UP: "Tăng", DOWN: "Giảm", NEUTRAL: "Đi ngang", SIDEWAYS: "Đi ngang" }[t.toUpperCase()] ?? t.toLowerCase();
}

export function approverLabel(by: string | null | undefined): string {
  if (!by) return "—";
  if (by.startsWith("auto")) return "Tự động (chính sách paper)";
  if (by === "user" || by === "owner") return "Bạn (thủ công)";
  return by;
}

const RISK: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Max positions reached \((\d+)\/(\d+)\)/, (m) => `Đã đủ số vị thế mở tối đa (${m[1]}/${m[2]})`],
  [/^Signal risk ([\d.]+) > max ([\d.]+)/, (m) => `Rủi ro của lệnh ${n(m[1])} USDT vượt mức tối đa ${n(m[2])} USDT`],
  [/^Aggregate risk would be ([\d.]+) > max ([\d.]+)/, (m) => `Tổng rủi ro sẽ là ${n(m[1])} USDT, vượt mức tối đa ${n(m[2])} USDT`],
  [/^Insufficient virtual cash: position ([\d.]+) > available ([\d.]+)/, (m) => `Không đủ tiền ảo: cần ${n(m[1])} USDT, chỉ còn ${n(m[2])} USDT`],
  [/^R:R ([\d.]+) < minimum ([\d.]+)/, (m) => `Tỉ lệ lời/lỗ ${n(m[1])} thấp hơn mức tối thiểu ${n(m[2])}`],
  [/^Already have an open (\w+) position on (\w+)/, (m) => `Đã có vị thế ${directionLabel(m[1])} đang mở trên ${pairLabel(m[2])}`],
];

const REASONS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Score class (\w+) is not approvable/, (m) => `Phân loại "${classLabel(m[1])}" không đủ điều kiện để duyệt vào lệnh`],
  [/^SHORT is not executable on Spot/, () => "Tài khoản Spot không cho phép Short (cấu hình allow_short đang tắt)"],
  [/^Superseded by newer signal/, () => "Bị thay bằng tín hiệu mới hơn của cùng coin"],
  [/^Auto-approval: simulated entry rejected (\d+) times \(last: (.+)\)/, (m) => `Tự duyệt: khớp lệnh giả lập bị từ chối ${m[1]} lần (lần cuối: ${m[2]})`],
  [/^Risk check failed: (.+)$/, (m) => `Kiểm tra rủi ro không đạt: ${riskText(m[1])}`],
];

function riskText(raw: string): string {
  for (const [re, f] of RISK) {
    const m = raw.match(re);
    if (m) return f(m);
  }
  return raw;
}

/** Vietnamese text for a stored rejection reason; `translated` is false when shown as written. */
export function reasonText(raw: string | null | undefined): { text: string; translated: boolean } | null {
  if (!raw) return null;
  for (const [re, f] of [...REASONS, ...RISK]) {
    const m = raw.match(re);
    if (m) return { text: f(m), translated: true };
  }
  return { text: raw, translated: false };
}

const APPROVAL: Record<string, [Check, string]> = {
  APPROVED: ["pass", "Đã được duyệt"],
  AUTO_APPROVED: ["pass", "Được tự động duyệt"],
  PENDING: ["wait", "Đang chờ duyệt"],
  REJECTED: ["fail", "Bị từ chối"],
  RISK_REJECTED: ["fail", "Bị loại vì rủi ro"],
  AUTO_REJECTED: ["fail", "Bị tự động loại"],
  NOT_ACTIONABLE: ["fail", "Không thể duyệt: tín hiệu không đủ điều kiện vào lệnh"],
  EXPIRED: ["fail", "Hết hạn trước khi được duyệt"],
  SUPERSEDED: ["fail", "Bị thay bằng tín hiệu mới hơn"],
  DISCARDED: ["fail", "Đã bỏ"],
  CANCELLED: ["fail", "Đã huỷ"],
};

export function approvalStep(status: string | null | undefined): { check: Check; text: string } {
  const hit = status ? APPROVAL[status.toUpperCase()] : undefined;
  if (hit) return { check: hit[0], text: hit[1] };
  return { check: "info", text: status ? status.replace(/_/g, " ").toLowerCase() : "Chưa có quyết định duyệt" };
}

export interface Verdict {
  traded: boolean;
  title: string;
  reason: string;
}

/** One-line answer: did this signal become a paper trade, and if not, why. */
export function verdictOf(d: ReplayDetail): Verdict {
  const { signal, decision, execution } = d;
  if (execution) {
    const open = execution.exit_price == null;
    return {
      traded: true,
      title: "Đã vào lệnh giả lập",
      reason: open
        ? "Tín hiệu đủ điều kiện, được duyệt và đã khớp lệnh giả lập. Lệnh vẫn đang mở."
        : "Tín hiệu đủ điều kiện, được duyệt, đã khớp lệnh giả lập và lệnh đã đóng.",
    };
  }
  const why = reasonText(decision.rejection_reason)?.text;
  if (!isProposal(signal.status)) {
    return {
      traded: false,
      title: "Không vào lệnh",
      reason: `Bot chỉ xếp tín hiệu này vào nhóm "${classLabel(signal.status)}", chưa đủ điều kiện để đề xuất vào lệnh.${why ? ` ${why}.` : ""}`,
    };
  }
  const a = approvalStep(decision.approval_status);
  if (a.check === "wait") {
    return { traded: false, title: "Chưa vào lệnh", reason: "Tín hiệu đang chờ duyệt, chưa có lệnh giả lập nào." };
  }
  if (a.check === "pass") {
    return { traded: false, title: "Không vào lệnh", reason: "Tín hiệu đã được duyệt nhưng không có lệnh giả lập nào được khớp." };
  }
  return { traded: false, title: "Không vào lệnh", reason: `${a.text}${why ? `: ${why}` : ""}.` };
}

/** True when the score has a breakdown (SMA rules store 100 with every part at 0). */
export function hasScoreParts(s: ReplayDetail["signal"]["score"]): boolean {
  return [s.trend, s.pullback, s.momentum, s.volume, s.rr].some((v) => v != null && v !== 0);
}

const p1 = (s: string) => {
  const v = Number(s);
  return Number.isFinite(v) ? money(v, { sign: false, d: 1 }) : s;
};
const px = (s: string) => {
  const v = Number(s);
  return Number.isFinite(v) ? money(v, { sign: false, d: Math.abs(v) >= 1 ? 2 : 4 }) : s;
};

const SETUPS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [
    /^SMA(\d+) trend: daily close ([\d.]+) > SMA\d+ ([\d.]+); size ([\d.]+)% of equity \(vol (\d+)%\/yr\)\. No stop\/target: exits on a daily close <= SMA\d+\.?$/,
    (m) => `Quy tắc SMA${m[1]}: giá đóng cửa ngày ${px(m[2])} nằm trên SMA${m[1]} (${px(m[3])}) → xu hướng tăng, đủ điều kiện mua. `
      + `Quy mô ${p1(m[4])}% vốn (biến động khoảng ${m[5]}%/năm). Không đặt cắt lỗ hay chốt lời: lệnh thoát khi giá đóng cửa ngày xuống bằng hoặc dưới SMA${m[1]}.`,
  ],
  [
    /^RS-1 short: BTC <= SMA(\d+) \(bear\), SMA(\d+) falling, rally to SMA\d+ failed \(close ([\d.]+) < SMA\d+ ([\d.]+) and < prior low\)\. Stop ([\d.]+) \(5-day high\), target ([\d.]+) \(([\d.]+)R\), max (\d+) days, cover if BTC closes above SMA\d+\. Size ([\d.]+)% of equity, 1x perp\.?$/,
    (m) => `Quy tắc RS-1 (Short giả định): BTC dưới SMA${m[1]} (thị trường giảm), SMA${m[2]} đang đi xuống và nhịp hồi lên SMA${m[2]} thất bại `
      + `(giá đóng cửa ${px(m[3])} dưới SMA${m[2]} ${px(m[4])} và dưới đáy trước). Cắt lỗ ${px(m[5])} (đỉnh 5 ngày), chốt lời ${px(m[6])} (${p1(m[7])}R), `
      + `giữ tối đa ${m[8]} ngày, đóng sớm nếu BTC đóng cửa trên SMA${m[1]}. Quy mô ${p1(m[9])}% vốn, hợp đồng vĩnh cửu 1x (giả định).`,
  ],
  [
    /^Score ([\d.]+)\/100 → (\w+)/,
    (m) => `Điểm ${p1(m[1])}/100 → phân loại "${classLabel(m[2])}".`,
  ],
];

/** Vietnamese text for the stored setup description; `translated` is false when shown as written. */
export function setupText(raw: string | null | undefined): { text: string; translated: boolean } | null {
  if (!raw) return null;
  for (const [re, f] of SETUPS) {
    const m = raw.match(re);
    if (m) return { text: f(m), translated: true };
  }
  return { text: raw, translated: false };
}
