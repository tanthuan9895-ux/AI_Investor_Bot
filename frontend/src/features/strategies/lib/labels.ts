/**
 * Vietnamese labels for the strategy-lab pages. Only re-labels what the backend returns;
 * no metric is computed here. Unknown English text is kept as written.
 */

type Rule = [RegExp, (m: RegExpMatchArray) => string];

function applyRules(text: string, rules: Rule[]): string {
  for (const [re, f] of rules) {
    const m = text.match(re);
    if (m) return f(m);
  }
  return text;
}

/* ---------- backtests ---------- */

const SPLIT: Record<string, string> = {
  IN_SAMPLE: "Trong mẫu",
  OUT_OF_SAMPLE: "Ngoài mẫu",
  WALK_FORWARD: "Walk-forward",
  DEV: "Giai đoạn phát triển",
  DEVELOPMENT: "Giai đoạn phát triển",
  HOLDOUT: "Holdout (niêm phong)",
};

export function splitLabel(s: string | null | undefined): string {
  if (!s) return "—";
  return SPLIT[s.toUpperCase()] ?? s;
}

const SCENARIO: Record<string, string> = {
  NORMAL: "Chi phí thường",
  CONSERVATIVE: "Chi phí thận trọng",
  OPTIMISTIC: "Chi phí lạc quan",
  STRESS: "Chi phí khắc nghiệt",
};

export function scenarioLabel(s: string | null | undefined): string {
  if (!s) return "—";
  return SCENARIO[s.toUpperCase()] ?? s;
}

const INTRABAR: Record<string, string> = {
  SL_FIRST: "Cắt lỗ được tính trước khi cùng nến",
  TP_FIRST: "Chốt lời được tính trước khi cùng nến",
};

export function intrabarLabel(s: string | null | undefined): string {
  if (!s) return "—";
  return INTRABAR[s.toUpperCase()] ?? s;
}

/** Backend error text of POST /backtest and /walk-forward → Vietnamese. */
export function backtestErrorLabel(msg: string | null | undefined): string {
  if (!msg) return "Không chạy được. Hãy thử lại.";
  return applyRules(msg, [
    [/Strategy version (\d+) not found/i, (m) => `Không tìm thấy phiên bản chiến lược v${m[1]}.`],
    [/Backtester replays the PULLBACK engine; v(\d+) is (\w+)/i,
      (m) => `Công cụ backtest chỉ mô phỏng chiến lược loại PULLBACK; v${m[1]} là loại ${m[2]}. Backtest của loại này nằm trong báo cáo nghiên cứu.`],
    [/no (candle|data)/i, () => "Không có dữ liệu nến cho khoảng thời gian này."],
    [/Request failed|Failed to fetch|NetworkError/i, () => "Không kết nối được máy chủ. Hãy thử lại."],
  ]);
}

/* ---------- quality gate ---------- */

const CATEGORY: Record<string, string> = {
  AUDITABILITY: "Truy vết",
  DATA_INTEGRITY: "Toàn vẹn dữ liệu",
  IDEMPOTENCY: "Chống trùng lặp",
  RISK_CONTROLS: "Kiểm soát rủi ro",
  SOFTWARE: "Phần mềm",
};

export function categoryLabel(c: string | null | undefined): string {
  if (!c) return "Khác";
  return CATEGORY[c.toUpperCase()] ?? c;
}

const CHECK: Record<string, string> = {
  "No duplicate candles": "Không có nến trùng",
  "Minimal data gaps": "Dữ liệu ít khoảng trống",
  "Candle OHLC validity": "Nến có OHLC hợp lệ",
  "Max positions enforced": "Giới hạn số vị thế được tuân thủ",
  "No real order capability": "Không có khả năng đặt lệnh thật",
  "Risk per trade limit": "Giới hạn rủi ro mỗi lệnh",
  "No duplicate signals": "Không có tín hiệu trùng",
  "No duplicate trades": "Không có lệnh trùng",
  "Strategy versioning": "Đánh số phiên bản chiến lược",
  "Approval audit trail": "Lưu vết phê duyệt",
  "System events logging": "Ghi nhật ký sự kiện hệ thống",
  "Stale data blocks signals": "Dữ liệu trễ thì không tạo tín hiệu",
};

export function checkNameLabel(n: string): string {
  return CHECK[n] ?? n;
}

const DETAIL_RULES: Rule[] = [
  [/^(\d+) events in last 7 days$/i, (m) => `${m[1]} sự kiện trong 7 ngày qua`],
  [/^All trades have approved signals$/i, () => "Mọi lệnh đều có tín hiệu đã duyệt"],
  [/^(\d+) trades without approved signals$/i, (m) => `${m[1]} lệnh không có tín hiệu đã duyệt`],
  [/^Versions (\d+)-(\d+) sequential$/i, (m) => `Phiên bản ${m[1]}–${m[2]} liên tục`],
  [/^Missing versions: (.*)$/i, (m) => `Thiếu phiên bản: ${m[1]}`],
  [/^(\d+) duplicates found$/i, (m) => `Tìm thấy ${m[1]} bản trùng`],
  [/^Found (\d+) duplicate candle groups$/i, (m) => `Tìm thấy ${m[1]} nhóm nến trùng`],
  [/^(\d+) gaps \(acceptable\)$/i, (m) => `${m[1]} khoảng trống (chấp nhận được)`],
  [/^(\d+) total gaps across all pairs$/i, (m) => `Tổng ${m[1]} khoảng trống trên các cặp`],
  [/^All candles valid$/i, () => "Mọi nến đều hợp lệ"],
  [/^(\d+) candles with invalid OHLC$/i, (m) => `${m[1]} nến có OHLC không hợp lệ`],
  [/^All signal UIDs unique$/i, () => "Mọi mã tín hiệu đều duy nhất"],
  [/^(\d+) duplicate signal UIDs$/i, (m) => `${m[1]} mã tín hiệu bị trùng`],
  [/^All trade UIDs unique$/i, () => "Mọi mã lệnh đều duy nhất"],
  [/^(\d+) duplicate trade UIDs$/i, (m) => `${m[1]} mã lệnh bị trùng`],
  [/^All approved signals within risk limit$/i, () => "Mọi tín hiệu đã duyệt nằm trong giới hạn rủi ro"],
  [/^(\d+) approved signals exceeded risk limit$/i, (m) => `${m[1]} tín hiệu đã duyệt vượt giới hạn rủi ro`],
  [/^No active config$/i, () => "Chưa có cấu hình đang chạy"],
  [/^No strategy configs$/i, () => "Chưa có cấu hình chiến lược"],
  [/^Static scan: no order\/account\/withdraw endpoints/i,
    () => "Quét mã nguồn: không có lệnh gọi đặt lệnh, tài khoản, rút tiền, khoá API hay ký yêu cầu"],
  [/^Historical max (\d+)\/(\d+) simultaneous open positions$/i, (m) => `Tối đa từng có ${m[1]}/${m[2]} vị thế mở cùng lúc`],
  [/^Historical max (\d+) simultaneous open > max (\d+)$/i, (m) => `Từng có ${m[1]} vị thế mở cùng lúc, vượt mức tối đa ${m[2]}`],
  [/^All (\d+) signals were created within (\d+) min after their trigger bar closed$/i,
    (m) => `Cả ${m[1]} tín hiệu được tạo trong vòng ${m[2]} phút sau khi nến kích hoạt đóng`],
];

export function checkDetailLabel(d: string | null | undefined): string | null {
  if (!d) return null;
  return applyRules(d, DETAIL_RULES);
}

/** Backend "Assessment:" reasons of the trading track (several joined by "; "). */
export function assessmentLabel(r: string | null | undefined): string | null {
  if (!r) return null;
  const rules: Rule[] = [
    [/^No closed trades$/i, () => "Chưa có lệnh nào đóng"],
    [/^Insufficient trades: (\d+) < (\d+)$/i, (m) => `Chưa đủ lệnh: ${m[1]} < ${m[2]}`],
    [/^Insufficient regime coverage: (\d+) < (\d+)$/i, (m) => `Chưa đủ trạng thái thị trường: ${m[1]} < ${m[2]}`],
    [/^Insufficient forward paper time: (\d+) < (\d+) days$/i, (m) => `Chưa đủ thời gian chạy thử: ${m[1]} < ${m[2]} ngày`],
    [/^Profit factor (\S+) < (\S+)$/i, (m) => `Profit Factor ${m[1]} < ${m[2]}`],
    [/^Max drawdown (\S+) > (\S+)$/i, (m) => `Sụt giảm lớn nhất ${m[1]} > ${m[2]}`],
    [/^Negative expectancy: (\S+)$/i, (m) => `Kỳ vọng mỗi lệnh không dương: ${m[1]}`],
    [/^All provisional criteria met$/i, () => "Đạt mọi ngưỡng tạm thời"],
  ];
  return r.split(/;\s*/).map((part) => applyRules(part.trim(), rules)).join(" · ");
}

export interface GateThresholds {
  minTrades: number;
  minProfitFactor: number;
  maxDrawdownPct: number;
  minForwardDays: number;
  minRegimes: number;
}

/** Mirrors the backend constants (src/app/quality_gate/quality_gate.py); report text wins when it states them. */
export const GATE_DEFAULTS: GateThresholds = {
  minTrades: 50, minProfitFactor: 1.2, maxDrawdownPct: 10, minForwardDays: 90, minRegimes: 2,
};

/** Thresholds and assessment as written in the backend report text. */
export function parseReportText(text: string | null | undefined): { thresholds: GateThresholds; assessment: string | null } {
  const t = { ...GATE_DEFAULTS };
  if (!text) return { thresholds: t, assessment: null };
  const num = (re: RegExp) => {
    const m = text.match(re);
    return m ? Number(m[1]) : null;
  };
  t.minTrades = num(/Closed trades:.*\(min: ([\d.]+)/) ?? t.minTrades;
  t.minProfitFactor = num(/Profit factor:.*threshold: >= ([\d.]+)/) ?? t.minProfitFactor;
  t.maxDrawdownPct = num(/Max drawdown:.*threshold: <= ([\d.]+)/) ?? t.maxDrawdownPct;
  t.minForwardDays = num(/Forward paper:.*\(min: ([\d.]+)/) ?? t.minForwardDays;
  t.minRegimes = num(/Regimes covered:.*\(min: ([\d.]+)/) ?? t.minRegimes;
  const a = text.match(/Assessment: (.*)/);
  return { thresholds: t, assessment: a ? a[1].trim() : null };
}

const DECISION: Record<string, string> = {
  CONTINUE_PAPER: "Tiếp tục chạy thử PAPER",
  CONSIDER_LIVE: "Đưa vào xem xét giao dịch thật",
  REJECT: "Loại chiến lược",
};

export function decisionLabel(d: string | null | undefined): string {
  if (!d) return "—";
  return DECISION[d.toUpperCase()] ?? d;
}

/* ---------- research ---------- */

const EDGE_VERDICT: Record<string, { label: string; tone: "gain" | "loss" | "warn" }> = {
  EDGE: { label: "Có lợi thế", tone: "gain" },
  EDGE_AFTER_COSTS: { label: "Có lợi thế sau phí", tone: "gain" },
  NO_EDGE_AFTER_COSTS: { label: "Không có lợi thế sau phí", tone: "loss" },
  NO_EDGE: { label: "Không có lợi thế", tone: "loss" },
  UNCLEAR: { label: "Chưa rõ", tone: "warn" },
};

export function edgeVerdict(v: string | null | undefined): { label: string; tone: "gain" | "loss" | "warn" | "" } {
  if (!v) return { label: "—", tone: "" };
  return EDGE_VERDICT[v.toUpperCase()] ?? { label: v, tone: "" };
}

const EVENT: Record<string, string> = {
  SIGNAL: "Tín hiệu",
  TREND: "Nến xu hướng",
  PULLBACK: "Nhịp hồi",
};

export function edgeEventLabel(e: string): string {
  return EVENT[e.toUpperCase()] ?? e;
}

const CRITERIA: [RegExp, string][] = [
  [/development trades/i, "Số lệnh giai đoạn phát triển"],
  [/candidate net R/i, "Net R của ứng viên sau phí"],
  [/paired weekly R vs baseline/i, "Chênh lệch R theo tuần so với gốc"],
  [/share of quarters/i, "Tỉ lệ quý có net R dương"],
  [/symbols with positive OOS/i, "Số coin có lãi ròng ngoài mẫu"],
  [/symbols with positive/i, "Số coin có net R dương"],
  [/OOS trades/i, "Số lệnh ngoài mẫu"],
  [/OOS net PnL/i, "Lời/lỗ ròng ngoài mẫu sau phí"],
  [/OOS profit factor/i, "Profit Factor ngoài mẫu"],
  [/OOS expectancy/i, "Kỳ vọng R ngoài mẫu so với gốc"],
  [/holdout/i, "Kiểm tra trên dữ liệu niêm phong"],
];

export function criterionLabel(c: string): string {
  return CRITERIA.find(([re]) => re.test(c))?.[1] ?? c;
}

export const EXPERIMENT_VERDICT: Record<string, { label: string; tone: "gain" | "loss" | "warn" }> = {
  VALIDATED: { label: "Đạt", tone: "gain" },
  ACCEPTED: { label: "Đạt", tone: "gain" },
  REJECTED: { label: "Bị loại", tone: "loss" },
  INCONCLUSIVE: { label: "Chưa kết luận", tone: "warn" },
};

const OVERRIDE: Record<string, string> = {
  cooldown_hours: "Nghỉ giữa hai lệnh (giờ)",
  stop_atr_multiplier: "Hệ số ATR của cắt lỗ",
  stop_atr_timeframe: "Khung ATR của cắt lỗ",
  max_hold_hours: "Giữ lệnh tối đa (giờ)",
  allow_short: "Cho phép Short",
  min_reward_risk_ratio: "Tỉ lệ lời/rủi ro tối thiểu",
  watchlist_below: "Ngưỡng theo dõi",
  strong_above: "Ngưỡng đề xuất mạnh",
  min_volume_ratio: "Tỉ lệ khối lượng tối thiểu",
};

/** "cooldown_hours=24, allow_short=False" → ["Nghỉ giữa hai lệnh (giờ) 24", "Cho phép Short: không"] */
export function overrideChips(description: string | null | undefined): string[] {
  if (!description) return [];
  return description.split(/,\s*/).filter(Boolean).map((part) => {
    const [k, v] = part.split("=");
    if (v === undefined) return part;
    const key = OVERRIDE[k.trim()] ?? k.trim();
    const val = v.trim() === "True" ? "có" : v.trim() === "False" ? "không" : v.trim();
    return `${key}: ${val}`;
  });
}

/** Regime names the backend stores; unknown names pass through. */
const REGIME: Record<string, string> = {
  BULL: "Tăng", BEAR: "Giảm", SIDEWAYS: "Đi ngang", RANGE: "Đi ngang", RANGING: "Đi ngang",
  TRENDING_UP: "Xu hướng tăng", TRENDING_DOWN: "Xu hướng giảm", UPTREND: "Xu hướng tăng", DOWNTREND: "Xu hướng giảm",
  HIGH_VOLATILITY: "Biến động mạnh", LOW_VOLATILITY: "Biến động thấp", VOLATILE: "Biến động mạnh",
};

export function regimeLabel(r: string | null | undefined): string {
  if (!r) return "—";
  return REGIME[r.toUpperCase()] ?? r;
}
