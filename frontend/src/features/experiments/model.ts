/**
 * Strategy experiments (learning protocol v2): API shapes and Vietnamese descriptions.
 * Every number shown comes from /api/learning/experiments; nothing is recomputed here.
 */

export interface ScenarioMetrics {
  trades: number;
  net_r: number | null;
  net_pnl: number | null;
  profit_factor: number | null;
  win_rate_pct: number | null;
  expectancy_r: number | null;
  by_symbol?: Record<string, { trades: number; net_r: number | null; net_pnl: number | null }>;
}

export interface Criterion {
  criterion?: string;
  value?: number | string | boolean | null;
  required?: string;
  pass?: boolean;
  hypothesis?: string;
}

export interface PairedTest {
  weeks: number;
  alpha: number;
  diff_r_per_week: number;
  diff_lower_bound: number;
}

export interface Experiment {
  id: number;
  description: string;
  spec?: { overrides?: Record<string, unknown> } | null;
  baseline_version: number;
  candidate_version: number | null;
  status: string;
  verdict: string | null;
  reasons: Criterion[] | null;
  dev_start: string | null;
  holdout_start: string | null;
  data_end: string | null;
  dev_results: {
    scenario: string;
    baseline: { scenarios: Record<string, ScenarioMetrics> };
    candidate: { scenarios: Record<string, ScenarioMetrics> };
    paired_test?: PairedTest;
    /** candidate net R per quarter ("2024-P1"), in the policy scenario */
    quarters?: Record<string, number>;
  } | null;
  holdout_results: {
    scenarios: Record<string, ScenarioMetrics>;
    baseline?: { scenarios: Record<string, ScenarioMetrics> };
    paired_test?: PairedTest;
    look?: number;
  } | null;
  rewrite_proposal_id: number | null;
  error_message: string | null;
  created_at: string | null;
  completed_at: string | null;
}

export interface Policy {
  protocol: number;
  auto_approval: string;
  adoption: string;
  scenario: string;
  min_dev_trades: number;
  alpha: number;
  min_positive_symbols: number;
  min_positive_period_share: number;
  holdout_start: string;
  holdout_min_trades: number;
  holdout_looks: number;
  preregistered: { id: string; rationale: string; spec: { overrides: Record<string, unknown> } }[];
}

export interface ExperimentsResponse {
  policy: Policy;
  experiments_tried: number;
  experiments: Experiment[];
}

export const SCENARIO_LABEL: Record<string, string> = {
  CONSERVATIVE: "chi phí thận trọng",
  NORMAL: "chi phí thông thường",
  OPTIMISTIC: "chi phí lạc quan",
  NO_COSTS: "không tính phí",
};

const n = (v: unknown) => (typeof v === "number" ? String(v).replace(".", ",") : String(v));

/** One plain-language phrase per changed parameter. */
export function describeOverrides(o: Record<string, unknown> | undefined | null): string[] {
  if (!o) return [];
  const out: string[] = [];
  if (o.cooldown_hours != null) out.push(`Chờ ${n(o.cooldown_hours)} giờ sau khi thoát lệnh`);
  if (o.stop_atr_multiplier != null)
    out.push(`Dừng lỗ ${n(o.stop_atr_multiplier)} × ATR${o.stop_atr_timeframe ? ` khung ${o.stop_atr_timeframe}` : ""}`);
  else if (o.stop_atr_timeframe != null) out.push(`ATR khung ${o.stop_atr_timeframe}`);
  if (o.max_hold_hours != null) out.push(`Giữ lệnh tối đa ${n(o.max_hold_hours)} giờ`);
  if (o.allow_short != null) out.push(o.allow_short ? "Bật lệnh Short" : "Tắt lệnh Short");
  if (o.min_reward_risk_ratio != null) out.push(`Lời/lỗ tối thiểu ${n(o.min_reward_risk_ratio)}R`);
  if (o.watchlist_below != null) out.push(`Ngưỡng đề xuất ${n(o.watchlist_below)} điểm`);
  if (o.strong_above != null) out.push(`Ngưỡng đề xuất mạnh ${n(o.strong_above)} điểm`);
  if (o.min_volume_ratio != null) out.push(`Khối lượng ≥ ${n(o.min_volume_ratio)}× trung bình`);
  const known = ["cooldown_hours", "stop_atr_multiplier", "stop_atr_timeframe", "max_hold_hours", "allow_short",
    "min_reward_risk_ratio", "watchlist_below", "strong_above", "min_volume_ratio"];
  for (const [k, v] of Object.entries(o)) if (!known.includes(k)) out.push(`${k} = ${n(v)}`);
  return out;
}

/** Overrides from the spec, or parsed from "key=value, key=value" descriptions of older rows. */
export function overridesOf(e: Experiment): Record<string, unknown> {
  if (e.spec?.overrides && Object.keys(e.spec.overrides).length) return e.spec.overrides;
  const out: Record<string, unknown> = {};
  for (const part of e.description.split(",")) {
    const [k, v] = part.split("=").map((x) => x?.trim());
    if (!k || v == null) continue;
    out[k] = v === "True" || v === "true" ? true : v === "False" || v === "false" ? false : Number.isFinite(Number(v)) ? Number(v) : v;
  }
  return out;
}

/** Pre-registered hypotheses (fixed in the protocol), translated. Unknown ids keep the backend text. */
const RATIONALE: Record<string, string> = {
  H1: "69% lần vào lại xảy ra trong vòng 1 giờ sau khi thoát: vào ra liên tục tốn phí mà không thêm thông tin. Chờ một ngày.",
  H2: "Giống H1 nhưng chờ lâu hơn (khoảng một nhịp hồi khung 4 giờ).",
  H3: "Lệnh vào ở nhịp hồi phải chạy nhanh; lệnh kéo dài giữ rủi ro và tốn phí funding. Thoát sau hai ngày.",
  H4: "75% lệnh năm 2026 là Short trong cùng một giai đoạn thị trường; kiểm tra xem riêng Long có lợi thế qua nhiều giai đoạn không.",
  H5: "Chi phí khoảng 0,3R mỗi lệnh với dừng lỗ 1,5 × ATR khung 1 giờ; dừng lỗ rộng hơn làm chi phí trên mỗi R nhỏ lại.",
  H6: "H1 + H5: ít lệnh hơn, dừng lỗ rộng hơn — cả hai nhắm vào chi phí giao dịch.",
};

export function rationaleOf(id: string | undefined, policy: Policy | undefined): string | null {
  if (!id) return null;
  return RATIONALE[id] ?? policy?.preregistered.find((p) => p.id === id)?.rationale ?? null;
}

export function hypothesisOf(e: Experiment): string | null {
  return e.reasons?.find((r) => r.hypothesis)?.hypothesis ?? null;
}

export function criteriaOf(e: Experiment): Criterion[] {
  return (e.reasons ?? []).filter((r) => r.criterion);
}

/** "2024-P1" → "Q1/24" */
export function quarterLabel(k: string): string {
  const m = k.match(/^(\d{4})-P(\d)$/);
  return m ? `Q${m[2]}/${m[1].slice(2)}` : k;
}

/** "> 0 (alpha 0.0083)" → "> 0 (α 0,0083)"; ">=" → "≥". */
export function requiredText(r: string | undefined): string {
  if (!r) return "—";
  return r.replace(/>=/g, "≥").replace(/<=/g, "≤").replace(/alpha /g, "α ").replace(/(\d)\.(\d)/g, "$1,$2");
}

const EDGE: Record<string, string> = {
  "no edge after costs": "Không có lợi thế sau phí",
  "no_edge_after_costs": "Không có lợi thế sau phí",
  unclear: "Chưa rõ",
  edge: "Có lợi thế",
  "edge after costs": "Có lợi thế sau phí",
  "edge_after_costs": "Có lợi thế sau phí",
  "negative edge": "Kém hơn ngẫu nhiên",
  insufficient: "Chưa đủ dữ liệu",
};

export function edgeVerdict(v: string): { label: string; tone: "gain" | "loss" | "warn" | "" } {
  const key = v.toLowerCase();
  const label = EDGE[key] ?? EDGE[key.replace(/ /g, "_")] ?? v;
  const tone = /no.?edge|negative/.test(key) ? "loss" : /unclear|insufficient/.test(key) ? "warn" : /edge/.test(key) ? "gain" : "";
  return { label, tone };
}
