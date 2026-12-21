import { describe, expect, it } from "vitest";
import { formatNumber, formatPercent, formatPnl, formatPrice, formatRR } from "@/lib/formatters";

describe("formatters", () => {
  it("shows a placeholder for missing or non-finite values (never fabricates 0)", () => {
    for (const v of [null, undefined, NaN, Infinity, -Infinity]) {
      expect(formatNumber(v as number)).toBe("--");
      expect(formatPnl(v as number)).toBe("--");
      expect(formatPercent(v as number)).toBe("--");
    }
  });

  it("keeps real zero distinct from unavailable", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatPnl(0)).toBe("+$0.00");
  });

  it("formats signed PnL, percent, price and R", () => {
    expect(formatPnl(-45.678)).toBe("-$45.68");
    expect(formatPnl(1234.5)).toBe("+$1,234.50");
    expect(formatPercent(12.345)).toBe("+12.35%");
    expect(formatPercent(-5)).toBe("-5.00%");
    expect(formatPrice(65432.1)).toBe("65,432.10");
    expect(formatRR(2.04)).toBe("2.0R");
  });

  it("renders an undefined profit factor (null) as a placeholder", () => {
    expect(formatNumber(null, 2)).toBe("--");
  });
});
