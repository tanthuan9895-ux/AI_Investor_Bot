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
export function reasonLabel(r: string | null | undefined): string {
  if (!r) return "—";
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
