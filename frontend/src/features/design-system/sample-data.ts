/**
 * DESIGN-ONLY SAMPLE DATA for the /design-system preview.
 * Not real results, never fetched from or sent to the API, never used by production pages.
 * Every place that shows these values carries the "Dữ liệu mẫu" label.
 */

export const SAMPLE_LABEL = "Dữ liệu mẫu — chỉ để duyệt thiết kế, không phải kết quả thật";

export interface SampleDay {
  day: string; // dd/MM
  net: number; // USDT, after costs
  cumulative: number;
  drawdown: number; // % below peak, <= 0
  incomplete?: boolean;
}

// 30 days of made-up P&L, generated once and frozen (deterministic, no Math.random).
const NETS = [
  42, -18, 0, 65, -31, 12, 0, -54, 88, 23, -12, 0, 40, -27, 15, 71, -64, 0, 19, 33,
  -22, 0, 58, -15, 26, -40, 0, 47, 12, 9,
];

export const SAMPLE_DAYS: SampleDay[] = (() => {
  let cum = 0;
  let peak = 0;
  const start = Date.UTC(2026, 10, 23);
  return NETS.map((net, i) => {
    cum += net;
    peak = Math.max(peak, 10_000 + cum);
    const d = new Date(start + i * 86_400_000);
    return {
      day: `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
      net,
      cumulative: cum,
      drawdown: Math.min(0, ((10_000 + cum - peak) / peak) * 100),
      incomplete: i === NETS.length - 1,
    };
  });
})();

export const SAMPLE_KPI = {
  net: SAMPLE_DAYS[SAMPLE_DAYS.length - 1].cumulative,
  returnPct: (SAMPLE_DAYS[SAMPLE_DAYS.length - 1].cumulative / 10_000) * 100,
  previousNet: 212.4,
  closed: 24,
  wins: 13,
  losses: 11,
  open: 2,
  winRate: (13 / 24) * 100,
  profitFactor: 1.38,
  maxDrawdown: Math.min(...SAMPLE_DAYS.map((d) => d.drawdown)),
  costs: 61.2,
  costsPctOfGross: 14.1,
};

export interface SampleCoin {
  symbol: string;
  net: number;
  closed: number;
  winRate: number | null;
  profitFactor: number | null;
}

export const SAMPLE_COINS: SampleCoin[] = [
  { symbol: "BTC/USDT", net: 186.3, closed: 8, winRate: 62.5, profitFactor: 1.9 },
  { symbol: "ETH/USDT", net: 74.1, closed: 7, winRate: 57.1, profitFactor: 1.4 },
  { symbol: "SOL/USDT", net: -41.5, closed: 6, winRate: 33.3, profitFactor: 0.7 },
  { symbol: "BNB/USDT", net: 12.0, closed: 3, winRate: 66.7, profitFactor: null },
];

export interface SampleEvent {
  time: string;
  kind: "trade" | "experiment" | "data" | "system";
  text: string;
  tone: "gain" | "loss" | "neutral" | "warn" | "ai";
}

export const SAMPLE_EVENTS: SampleEvent[] = [
  { time: "08:15", kind: "trade", text: "Đóng lệnh Long BTC/USDT · +42,30 USDT", tone: "gain" },
  { time: "06:00", kind: "experiment", text: "Thí nghiệm “Lọc theo xu hướng BTC” bị loại: không hơn chiến lược gốc", tone: "ai" },
  { time: "04:40", kind: "trade", text: "Đóng lệnh Short giả định SOL/USDT · −18,20 USDT", tone: "loss" },
  { time: "02:05", kind: "data", text: "Dữ liệu nến 1h ETH/USDT trễ 12 phút, đã tự thu thập lại", tone: "warn" },
  { time: "01:00", kind: "system", text: "Học máy hằng ngày chạy xong", tone: "neutral" },
];

export const SAMPLE_AI = {
  experiments: 18,
  evaluated: 264,
  passed: 2,
  rejected: 16,
  baselinePf: 0.86,
  candidatePf: 1.21,
  researching: "Short khi thị trường giảm (RS-1): đang chạy thử tiền ảo, cần 30 lệnh",
};
