/**
 * DESIGN-ONLY SAMPLE DATA for the Stage 0 v2 prototype.
 * Never imported by a production page. Every screen that uses it shows SAMPLE_LABEL.
 * Shapes follow the real API payloads (/api/trading/portfolio, /api/analytics/pnl-series,
 * /api/learning/experiments) so the approved layout maps 1:1 onto real data in Stage 2/4.
 */

export const SAMPLE_LABEL = "Dữ liệu mẫu — chỉ để duyệt thiết kế, không phải kết quả thật";

/** deterministic pseudo-random so screenshots are reproducible */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface PnlPoint {
  label: string;
  day: number;
  cum: number;
}

export function samplePnl(days: number): PnlPoint[] {
  const r = rng(days * 7 + 11);
  // ends at the sample portfolio's net PnL so every card on the page agrees
  const target = 342.18;
  const raw = Array.from({ length: days }, () => (r() < 0.35 ? 0 : (r() - 0.4) * 120));
  const drift = (target - raw.reduce((a, b) => a + b, 0)) / raw.filter((x) => x !== 0).length;
  const out: PnlPoint[] = [];
  let cum = 0;
  const end = Date.UTC(2026, 11, 22);
  raw.forEach((x, i) => {
    const day = x === 0 ? 0 : Math.round((x + drift) * 100) / 100;
    cum = Math.round((cum + day) * 100) / 100;
    const d = new Date(end - (days - 1 - i) * 86400000);
    out.push({ label: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, day, cum });
  });
  return out;
}

export const SAMPLE_PORTFOLIO = {
  equity: 10342.18,
  initial: 10000,
  netPnl: 342.18,
  netPnlPct: 3.42,
  openPositions: 2,
  maxPositions: 4,
  exposurePct: 31,
};

export const SAMPLE_METRICS = {
  closed: 23,
  wins: 9,
  losses: 14,
  winRate: 39.1,
  profitFactor: 1.18,
  maxDrawdownPct: -2.8,
  costs: 86.4,
  costShareOfGross: 25,
};

export const SAMPLE_AI = {
  experiments: 7,
  beatBaseline: 0,
  inconclusive: 1,
  latest: "H6",
  latestReason: "net R sau phí vẫn âm (−42,3 R)",
};

export type ActivityKind = "close" | "open" | "skip" | "experiment" | "warning";

export const SAMPLE_ACTIVITY: {
  kind: ActivityKind;
  title: string;
  detail: string;
  time: string;
  value: number | null;
  status: string;
  tone: "gain" | "loss" | "warn" | "muted" | "neutral";
}[] = [
  { kind: "close", title: "Đóng lệnh Long", detail: "BTC/USDT · chốt lời", time: "22/12 · 09:14", value: 48.2, status: "Đã đóng", tone: "gain" },
  { kind: "open", title: "Mở lệnh Short giả định", detail: "ETH/USDT · RS-1", time: "22/12 · 07:02", value: null, status: "Đang mở", tone: "neutral" },
  { kind: "skip", title: "Tín hiệu không vào lệnh", detail: "SOL/USDT · điểm 54 < 60", time: "22/12 · 05:00", value: null, status: "Bỏ qua", tone: "muted" },
  { kind: "experiment", title: "Thí nghiệm H6 hoàn tất", detail: "Chờ 24h + stop rộng", time: "21/12 · 23:10", value: null, status: "Bị loại", tone: "loss" },
  { kind: "warning", title: "Dữ liệu BNB 1h đến trễ", detail: "Tự thu lại sau 4 phút", time: "21/12 · 18:00", value: null, status: "Đã xử lý", tone: "warn" },
];

export const SAMPLE_MARKET = [
  { base: "BTC", name: "Bitcoin", price: 96420.15, chg24h: -2.81, botPnl: 212.4 },
  { base: "ETH", name: "Ethereum", price: 3312.4, chg24h: -2.13, botPnl: 96.1 },
  { base: "SOL", name: "Solana", price: 187.62, chg24h: 1.42, botPnl: -38.5 },
  { base: "BNB", name: "BNB", price: 702.35, chg24h: 0.36, botPnl: 72.18 },
];

/* ---------------- experiments ---------------- */

export const SAMPLE_LATEST_EXPERIMENT = {
  hypothesis: "H6",
  changes: ["Chờ 24h sau khi thoát lệnh", "Stop 2,5 × ATR khung 4h"],
  rationale: "Gộp H1 + H5: ít lệnh hơn, stop rộng hơn — cả hai nhằm giảm chi phí giao dịch.",
  verdict: "Bị loại",
  candidateR: -42.3,
  baselineR: -95.1,
  baselineVersion: 4,
  trades: 676,
  criteria: [
    { pass: true, label: "Số lệnh giai đoạn phát triển", value: "676", required: "cần ≥ 100" },
    { pass: false, label: "Net R của ứng viên sau phí", value: "−42,3 R", required: "cần > 0" },
    { pass: true, label: "Chênh lệch R theo tuần so với gốc (cận dưới)", value: "+5,21", required: "cần > 0 · α 0,0083" },
    { pass: false, label: "Tỉ lệ quý có net R dương", value: "35%", required: "cần ≥ 50%" },
    { pass: false, label: "Số coin có net R dương", value: "1 / 4", required: "cần ≥ 3" },
  ],
};

export interface RPoint {
  label: string;
  candidate: number | null;
  baseline: number | null;
}

/** quarterly cumulative R, development window 2021-07 → 2026-06; holdout sealed afterwards */
export const SAMPLE_R_CURVE: RPoint[] = (() => {
  const r = rng(42);
  const out: RPoint[] = [];
  let c = 0;
  let b = 0;
  const quarters: [number, number][] = [];
  for (let y = 2021; y <= 2026; y++) for (let q = 1; q <= 4; q++) if (!(y === 2021 && q < 3) && !(y === 2026 && q > 2)) quarters.push([y, q]);
  const n = quarters.length;
  quarters.forEach(([y, q], i) => {
    const t = (i + 1) / n;
    // a random walk pinned to the final values, so the end of the curve has no artificial jump
    c += (r() - 0.5) * 6;
    b += (r() - 0.5) * 7;
    const cand = -42.3 * t + c * Math.sin(Math.PI * t);
    const base = -95.1 * t + b * Math.sin(Math.PI * t);
    out.push({ label: `Q${q}/${String(y).slice(2)}`, candidate: Math.round(cand * 10) / 10, baseline: Math.round(base * 10) / 10 });
  });
  out.push({ label: "Q3/26", candidate: null, baseline: null });
  out.push({ label: "Q4/26", candidate: null, baseline: null });
  return out;
})();

export const SAMPLE_EXPERIMENTS = [
  { id: "H6", change: "Chờ 24h + stop 2,5×ATR 4h", trades: 676, netR: -42.3, vsBase: 5.21, verdict: "Bị loại", reason: "Net R sau phí âm" },
  { id: "H5", change: "Stop 2,5×ATR 4h", trades: 912, netR: -61.8, vsBase: 3.4, verdict: "Bị loại", reason: "Net R sau phí âm" },
  { id: "H4", change: "Tắt lệnh Short", trades: 498, netR: -55.0, vsBase: -0.8, verdict: "Bị loại", reason: "Không vượt gốc" },
  { id: "H3", change: "Giữ lệnh tối đa 48h", trades: 1204, netR: -88.6, vsBase: 0.9, verdict: "Bị loại", reason: "Net R sau phí âm" },
  { id: "H2", change: "Chờ 72h sau khi thoát", trades: 731, netR: -70.2, vsBase: 1.7, verdict: "Bị loại", reason: "Chỉ 1/4 coin dương" },
  { id: "H1", change: "Chờ 24h sau khi thoát", trades: 1046, netR: -79.9, vsBase: 1.1, verdict: "Bị loại", reason: "Net R sau phí âm" },
  { id: "E1", change: "Ngưỡng điểm 65 → 70", trades: 84, netR: 3.1, vsBase: null, verdict: "Chưa kết luận", reason: "Chưa đủ 100 lệnh" },
];

/** real protocol values from /api/learning/experiments → policy (not sample) */
export const POLICY = [
  ["Số lệnh tối thiểu", "100 lệnh"],
  ["Mức ý nghĩa thống kê", "α 0,05"],
  ["Số coin có lời tối thiểu", "3 / 4"],
  ["Tỉ lệ quý có lời tối thiểu", "50%"],
  ["Chi phí áp dụng", "Kịch bản thận trọng"],
  ["Dữ liệu kiểm tra kín", "Niêm phong từ 01/07/2026"],
] as const;
