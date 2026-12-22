/**
 * Vietnamese labels for learning data (runs, insights, proposals, experiments).
 * Only re-labels backend codes; no metric is computed here. Unknown codes stay readable.
 */

import { money } from "@/lib/num";
import { coinBase } from "@/lib/trading-labels";

export type Tone = "gain" | "loss" | "warn" | "ai" | "neutral";

/** fx-chip modifier for a tone ("" = neutral chip). */
export const chipClass = (t: Tone) => (t === "neutral" ? "fx-chip" : `fx-chip ${t}`);
/** text colour class for a tone */
export const toneText = (t: Tone) =>
  ({ gain: "c-gain", loss: "c-loss", warn: "c-warn", ai: "c-ai", neutral: "fx-muted-2" })[t];

/** Below this many trades a ratio (win rate, Profit Factor, expectancy) is not reliable. */
export const MIN_SAMPLE = 30;

const readable = (code: string) => {
  const w = code.replace(/_/g, " ").trim().toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
};

/* ---------- runs ---------- */

const RUN_TYPE: Record<string, string> = { DAILY: "Hằng ngày", WEEKLY: "Hằng tuần", MONTHLY: "Hằng tháng" };
export const runTypeLabel = (t: string | null | undefined) => (t ? RUN_TYPE[t.toUpperCase()] ?? readable(t) : "—");

const RUN_STATUS: Record<string, [string, Tone]> = {
  COMPLETED: ["Hoàn tất", "gain"],
  RUNNING: ["Đang chạy", "warn"],
  QUEUED: ["Đang chờ", "neutral"],
  PENDING: ["Đang chờ", "neutral"],
  FAILED: ["Thất bại", "loss"],
  ERROR: ["Lỗi", "loss"],
};
export const runStatus = (s: string | null | undefined): [string, Tone] =>
  s ? RUN_STATUS[s.toUpperCase()] ?? [readable(s), "neutral"] : ["—", "neutral"];

/** "45 giây", "2 phút 5 giây"; null while running or when the times are unusable. */
export function duration(start: string, end: string | null): string | null {
  if (!end) return null;
  const sec = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000);
  if (!Number.isFinite(sec) || sec < 0) return null;
  if (sec < 60) return `${sec} giây`;
  const m = Math.floor(sec / 60);
  return sec % 60 ? `${m} phút ${sec % 60} giây` : `${m} phút`;
}

/* ---------- insights ---------- */

const CATEGORY: Record<string, string> = {
  COST: "Chi phí",
  EDGE_STUDY: "Lợi thế tín hiệu",
  REGIME: "Trạng thái thị trường",
  ENTRY_QUALITY: "Chất lượng điểm vào",
  TIMING: "Thời điểm",
  EXIT: "Thoát lệnh",
  VOLUME: "Khối lượng",
  PATTERN: "Quy luật",
  PERFORMANCE: "Hiệu quả",
};
export const categoryLabel = (c: string | null | undefined) => (c ? CATEGORY[c.toUpperCase()] ?? readable(c) : "—");

const CONFIDENCE: Record<string, [string, Tone]> = {
  HIGH: ["Tin cậy cao", "neutral"],
  MEDIUM: ["Tin cậy vừa", "neutral"],
  LOW: ["Tin cậy thấp", "warn"],
};
export const confidenceLabel = (c: string | null | undefined): [string, Tone] =>
  c ? CONFIDENCE[c.toUpperCase()] ?? [readable(c), "neutral"] : ["—", "neutral"];

/** Known research questions (cost analysis, edge study), keyed by details.key or metric_name. */
const QUESTION: Record<string, { title: string; question: string }> = {
  HIGHEST_COST_SYMBOLS: { title: "Chi phí giao dịch theo coin", question: "Coin nào có chi phí giao dịch cao nhất?" },
  HIGH_SLIPPAGE_CONDITIONS: { title: "Trượt giá theo điều kiện thị trường", question: "Điều kiện thị trường nào gây trượt giá cao?" },
  LOW_VOLUME_PROFITABILITY: { title: "Lợi nhuận lúc khối lượng thấp", question: "Giai đoạn khối lượng thấp có làm giảm lợi nhuận không?" },
  ORDER_SIZE_IMPACT: { title: "Quy mô lệnh và trượt giá", question: "Lệnh lớn cỡ nào thì bắt đầu gây trượt giá đáng kể?" },
  CONSERVATIVE_PROFITABILITY: { title: "Lợi nhuận với chi phí thận trọng", question: "Chiến lược còn có lời khi giả định chi phí thận trọng không?" },
  GROSS_CONSUMED_BY_COSTS: { title: "Chi phí ăn mòn lời gộp", question: "Chi phí có ăn hết lời gộp không?" },
  EDGE_STUDY: { title: "Nghiên cứu lợi thế: tín hiệu so với vào lệnh ngẫu nhiên", question: "Tín hiệu của chiến lược có tốt hơn vào lệnh ngẫu nhiên cùng hướng không?" },
};

export interface InsightLike {
  category: string;
  title: string;
  metric_name: string | null;
  details?: { key?: string; question?: string; status?: string } | null;
}

/** Stable identity of the question an insight answers (same question across runs). */
export function insightKey(i: InsightLike): string {
  if (i.category?.toUpperCase() === "EDGE_STUDY") return "EDGE_STUDY";
  return (i.details?.key ?? i.metric_name ?? i.title).toUpperCase();
}

export function insightTitle(i: InsightLike): string {
  const q = QUESTION[insightKey(i)];
  if (q) return q.title;
  const edge = i.title.match(/^Edge study v(\d+)/i);
  return edge ? `Nghiên cứu lợi thế v${edge[1]}` : i.title;
}

export function insightQuestion(i: InsightLike): string | null {
  return QUESTION[insightKey(i)]?.question ?? i.details?.question ?? null;
}

const INSIGHT_STATUS: Record<string, [string, Tone]> = {
  ANSWERED: ["Đã có câu trả lời", "neutral"],
  INSUFFICIENT_DATA: ["Thiếu dữ liệu", "warn"],
};
export const insightStatus = (s: string | null | undefined): [string, Tone] | null =>
  s ? INSIGHT_STATUS[s.toUpperCase()] ?? [readable(s), "neutral"] : null;

const SOURCE: Record<string, string> = {
  BACKTEST: "backtest",
  PAPER: "giao dịch giả lập",
  "SNAPSHOTS(OBSERVED)": "sổ lệnh quan sát",
  "CANDLES(OBSERVED)": "nến quan sát",
};
export const sourceLabel = (s: string) => SOURCE[s.toUpperCase()] ?? s;

/* ---------- proposals ---------- */

const PROPOSAL_STATUS: Record<string, [string, Tone]> = {
  PENDING: ["Chờ bạn quyết định", "warn"],
  AUTO_APPROVED: ["Tự duyệt để backtest", "ai"],
  TESTING: ["Đang thử nghiệm", "ai"],
  VALIDATED: ["Đã kiểm chứng", "gain"],
  INCONCLUSIVE: ["Chưa kết luận", "warn"],
  APPROVED: ["Bạn đã đồng ý", "gain"],
  PROMOTED: ["Đã áp dụng", "gain"],
  REJECTED: ["Bị loại", "loss"],
  DISCARDED: ["Đã bỏ", "neutral"],
  EXPIRED: ["Hết hạn", "neutral"],
  SUPERSEDED: ["Bị thay thế", "neutral"],
};
export const proposalStatus = (s: string | null | undefined): [string, Tone] =>
  s ? PROPOSAL_STATUS[s.toUpperCase()] ?? [readable(s), "neutral"] : ["—", "neutral"];

/** Filter groups for the proposals page. */
export const PROPOSAL_GROUPS = [
  { value: "all", label: "Tất cả", statuses: null },
  { value: "pending", label: "Chờ bạn", statuses: ["PENDING"] },
  { value: "testing", label: "Đang thử", statuses: ["AUTO_APPROVED", "TESTING"] },
  { value: "done", label: "Đã có kết quả", statuses: ["VALIDATED", "INCONCLUSIVE", "APPROVED", "PROMOTED"] },
  { value: "rejected", label: "Bị loại / đã bỏ", statuses: ["REJECTED", "DISCARDED", "EXPIRED", "SUPERSEDED"] },
] as const;
export type ProposalGroup = (typeof PROPOSAL_GROUPS)[number]["value"];

export function inGroup(status: string, g: ProposalGroup): boolean {
  const def = PROPOSAL_GROUPS.find((x) => x.value === g);
  if (!def || !def.statuses) return true;
  return (def.statuses as readonly string[]).includes(status.toUpperCase());
}

const CHANGE_TYPE: Record<string, string> = {
  EXPERIMENT: "Thí nghiệm",
  STRATEGY_REWRITE: "Đổi chiến lược",
  COST_MODEL: "Mô hình chi phí",
  FILTER: "Bộ lọc",
  THRESHOLD: "Ngưỡng",
  WEIGHT: "Trọng số",
  PARAMETER: "Tham số",
  NEW_RULE: "Quy tắc mới",
};
export const changeTypeLabel = (t: string | null | undefined) => (t ? CHANGE_TYPE[t.toUpperCase()] ?? readable(t) : "—");

export function reviewerLabel(by: string | null | undefined): string {
  if (!by) return "—";
  if (by.startsWith("auto:experiment")) return "Tự động theo chính sách thí nghiệm";
  if (by.startsWith("auto")) return "Tự động";
  if (by === "user" || by === "owner") return "Bạn";
  return by;
}

/* ---------- outcomes / populations ---------- */

const POPULATION: Record<string, string> = {
  EXECUTED: "Đã vào lệnh",
  WATCHLIST: "Theo dõi (giả định)",
  REJECTED: "Bị loại (giả định)",
};
export const populationLabel = (p: string | null | undefined) => (p ? POPULATION[p.toUpperCase()] ?? readable(p) : "—");

export function regimeLabel(r: string | null | undefined): string {
  if (!r) return "—";
  const u = r.toUpperCase();
  const high = u.endsWith("_HIGH_VOL");
  const low = u.endsWith("_LOW_VOL");
  const base = u.replace(/_(HIGH|LOW)_VOL$/, "");
  const name = ({ UPTREND: "Xu hướng tăng", DOWNTREND: "Xu hướng giảm", SIDEWAYS: "Đi ngang" } as Record<string, string>)[base]
    ?? readable(base);
  return high ? `${name}, biến động mạnh` : low ? `${name}, biến động thấp` : name;
}

/* ---------- experiments ---------- */

export const VERDICT: Record<string, [string, Tone]> = {
  VALIDATED: ["Đạt", "gain"],
  ACCEPTED: ["Đạt", "gain"],
  REJECTED: ["Bị loại", "loss"],
  INCONCLUSIVE: ["Chưa kết luận", "warn"],
};
export const verdictOf = (v: string | null | undefined, status?: string): [string, Tone] =>
  v ? VERDICT[v.toUpperCase()] ?? [readable(v), "neutral"]
    : status && /RUNNING|QUEUED|PENDING/i.test(status) ? ["Đang chạy", "ai"]
    : status && /FAIL|ERROR/i.test(status) ? ["Lỗi khi chạy", "loss"] : ["Chưa có kết quả", "neutral"];

const CRITERIA: [RegExp, string][] = [
  [/^development trades/i, "Số lệnh giai đoạn phát triển"],
  [/^candidate net R/i, "Net R của ứng viên sau phí thận trọng"],
  [/paired weekly R vs baseline/i, "Chênh lệch R theo tuần so với gốc (cận dưới)"],
  [/share of quarters/i, "Tỉ lệ quý có net R dương"],
  [/symbols with positive OOS/i, "Số coin có lời ngoài mẫu"],
  [/symbols with positive/i, "Số coin có net R dương"],
  [/^OOS trades/i, "Số lệnh ngoài mẫu"],
  [/^OOS net PnL/i, "Lời/lỗ ròng ngoài mẫu sau phí thận trọng"],
  [/^OOS profit factor/i, "Profit Factor ngoài mẫu"],
  [/^OOS expectancy/i, "Kỳ vọng R ngoài mẫu so với gốc"],
  [/holdout trades/i, "Số lệnh trên dữ liệu niêm phong"],
  [/holdout/i, "Kiểm tra trên dữ liệu niêm phong"],
];
export const criterionLabel = (c: string) => CRITERIA.find(([re]) => re.test(c))?.[1] ?? c;

/** "> 0 (alpha 0.0083)" → "> 0 (α 0,0083)", ">=" → "≥", "baseline" → "gốc" */
export function requiredText(r: string | null | undefined): string {
  if (!r) return "—";
  return r
    .replace(/>=/g, "≥").replace(/<=/g, "≤")
    .replace(/alpha /g, "α ").replace(/\bbaseline\b/g, "gốc")
    .replace(/-(\d)/g, "−$1")
    .replace(/(\d)\.(\d)/g, "$1,$2");
}

/** Criterion value exactly as reported, Vietnamese decimals (integers stay integers). */
export function criterionValue(v: number | null | undefined): string {
  if (v == null) return "—";
  return money(v, { sign: false, d: Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1 });
}

/* ---------- strategy overrides (experiment specs) ---------- */

type Overrides = Record<string, unknown>;

const num = (v: unknown) => (typeof v === "number" ? money(v, { sign: false, d: Number.isInteger(v) ? 0 : 1 }) : String(v));

/** {stop_atr_multiplier: 2.5, stop_atr_timeframe: "4h", cooldown_hours: 24} → Vietnamese phrases. */
export function describeOverrides(o: Overrides | null | undefined): string[] {
  if (!o) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  if ("stop_atr_multiplier" in o || "stop_atr_timeframe" in o) {
    const m = o.stop_atr_multiplier != null ? num(o.stop_atr_multiplier) : "?";
    const tf = o.stop_atr_timeframe != null ? ` (${o.stop_atr_timeframe})` : "";
    out.push(`Dừng lỗ ${m} × ATR${tf}`);
    seen.add("stop_atr_multiplier").add("stop_atr_timeframe");
  }
  for (const [k, v] of Object.entries(o)) {
    if (seen.has(k)) continue;
    switch (k) {
      case "cooldown_hours": out.push(`Nghỉ ${num(v)} giờ trước khi vào lại`); break;
      case "max_hold_hours": out.push(`Giữ lệnh tối đa ${num(v)} giờ`); break;
      case "allow_short": out.push(v === false || v === "False" || v === "false" ? "Bỏ lệnh Short" : "Cho phép Short"); break;
      case "min_reward_risk_ratio": out.push(`Lời/rủi ro tối thiểu ${num(v)}`); break;
      case "watchlist_below": out.push(`Chỉ theo dõi khi điểm dưới ${num(v)}`); break;
      case "strong_above": out.push(`Tín hiệu mạnh khi điểm trên ${num(v)}`); break;
      case "min_volume_ratio": out.push(`Khối lượng tối thiểu ${num(v)} lần trung bình`); break;
      default: out.push(`${k} = ${String(v)}`);
    }
  }
  return out;
}

/** Parse "cooldown_hours=24, stop_atr_multiplier=2.5" (backend describe()); null if not that shape. */
export function parseOverrideText(s: string | null | undefined): Overrides | null {
  if (!s) return null;
  const parts = s.split(/,\s*/);
  const o: Overrides = {};
  for (const p of parts) {
    const m = p.trim().match(/^([a-z_]+)=(\S+)$/);
    if (!m) return null;
    const raw = m[2];
    o[m[1]] = raw === "True" || raw === "true" ? true : raw === "False" || raw === "false" ? false
      : Number.isFinite(Number(raw)) ? Number(raw) : raw;
  }
  return o;
}

/** Symbols "BNBUSDT,BTCUSDT" / "ALL" → "BNB, BTC" / "Tất cả coin". */
export function symbolsLabel(s: string | string[] | null | undefined): string {
  if (!s || (Array.isArray(s) && s.length === 0)) return "—";
  const list = Array.isArray(s) ? s : s.split(",").map((x) => x.trim()).filter(Boolean);
  if (list.length === 1 && list[0].toUpperCase() === "ALL") return "Tất cả coin";
  return list.map(coinBase).join(", ");
}

/** "21/07/2021" in UTC; "—" when missing. */
export function dayMonthYear(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

export function periodLabel(start: string | null | undefined, end: string | null | undefined): string {
  if (!start && !end) return "—";
  return `${dayMonthYear(start)} – ${dayMonthYear(end)}`;
}
