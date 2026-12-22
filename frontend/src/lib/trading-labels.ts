/**
 * Trading vocabulary shown to the owner (Vietnamese). Owner decision 2026-12-22:
 * shorts are always labelled "Short giả định" (hypothetical; spot account, paper only).
 */

export type Direction = "LONG" | "SHORT" | string;

export function directionLabel(d: Direction | null | undefined): string {
  if (d === "LONG") return "Long";
  if (d === "SHORT") return "Short giả định";
  return "—";
}

/** "BTCUSDT" → "BTC/USDT" */
export function pairLabel(symbol: string | null | undefined): string {
  if (!symbol) return "—";
  return symbol.endsWith("USDT") ? `${symbol.slice(0, -4)}/USDT` : symbol;
}

/** "BTCUSDT" → "BTC" */
export function coinBase(symbol: string): string {
  return symbol.endsWith("USDT") ? symbol.slice(0, -4) : symbol;
}

/** Signal classification → whether it asks for a trade. Anything else is "không vào lệnh". */
export function isProposal(status: string | null | undefined): boolean {
  return status === "TRADE_PROPOSAL" || status === "STRONG_PROPOSAL";
}

const EXIT: Record<string, string> = {
  TP: "Chốt lời", TAKE_PROFIT: "Chốt lời", SL: "Cắt lỗ", STOP_LOSS: "Cắt lỗ",
  TIME: "Hết thời gian giữ", MAX_HOLD: "Hết thời gian giữ", MANUAL: "Đóng tay", SIGNAL: "Theo tín hiệu",
};

export function exitReasonLabel(r: string | null | undefined): string {
  if (!r) return "—";
  return EXIT[r.toUpperCase()] ?? r.replace(/_/g, " ").toLowerCase();
}

/** Backend rejection/risk reasons (English) → Vietnamese; unknown text is kept as written. */
/** Vietnamese label per backend reason code (`rejection_code`, app/api/reason_codes.py). */
export const REASON_CODE_LABEL: Record<string, string> = {
  MAX_POSITIONS: "Đã đủ số vị thế tối đa",
  RISK_PER_TRADE: "Rủi ro mỗi lệnh vượt giới hạn",
  AGGREGATE_RISK: "Tổng rủi ro vượt giới hạn",
  INSUFFICIENT_CASH: "Không đủ tiền ảo",
  LOW_REWARD_RISK: "Tỷ lệ lời/lỗ (R) quá thấp",
  DUPLICATE_POSITION: "Đã có vị thế cùng coin",
  SHORT_DISABLED: "Short giả định đang tắt",
  SCORE_NOT_APPROVABLE: "Điểm tín hiệu chưa đủ để duyệt",
  SUPERSEDED: "Có tín hiệu mới hơn thay thế",
  ENTRY_REJECTED: "Lệnh vào bị từ chối khi khớp",
  EXPIRED: "Tín hiệu đã hết hạn",
};

/** Reason shown to the owner: the detailed cash message keeps its amounts; otherwise the
 *  backend code decides; text matching is the fallback for rows without a code. */
export function reasonLabel(r: string | null | undefined, code?: string | null): string {
  if (!r) return "—";
  const cash = r.match(/insufficient virtual cash: position ([\d.]+) > available ([\d.]+)/i);
  if (cash) return `Không đủ tiền ảo: lệnh cần ${cash[1]} USDT, còn ${cash[2]} USDT`;
  if (code && REASON_CODE_LABEL[code]) return REASON_CODE_LABEL[code];
  const rules: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/insufficient virtual cash: position ([\d.]+) > available ([\d.]+)/i,
      (m) => `Không đủ tiền ảo: lệnh cần ${m[1]} USDT, còn ${m[2]} USDT`],
    [/insufficient virtual cash/i, () => "Không đủ tiền ảo"],
    [/max(imum)? (concurrent )?positions?/i, () => "Đã đủ số vị thế tối đa"],
    [/expired/i, () => "Tín hiệu đã hết hạn"],
    [/superseded/i, () => "Có tín hiệu mới hơn thay thế"],
    [/aggregate risk|total risk/i, () => "Tổng rủi ro vượt giới hạn"],
  ];
  for (const [re, f] of rules) {
    const m = r.match(re);
    if (m) return f(m);
  }
  return r.replace(/^Risk check failed:\s*/i, "Kiểm tra rủi ro không đạt: ");
}
