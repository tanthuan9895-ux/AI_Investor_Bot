import { describe, expect, it } from "vitest";
import { pct, profitFactorText, sampleNote, usdt, type OverviewPerformance } from "../model";

const perf = (o: Partial<OverviewPerformance>): OverviewPerformance => ({
  closed_trades: 0, wins: 0, losses: 0, win_rate_pct: null, net_pnl: null, gross_pnl: null,
  net_return_pct: null, starting_equity: 10000, profit_factor: null,
  profit_factor_undefined_reason: "NO_TRADES", max_drawdown_pct: null, ...o,
});

describe("overview display rules", () => {
  it("shows missing values as a dash, never as zero", () => {
    expect(usdt(null)).toBe("—");
    expect(pct(undefined)).toBe("—");
    expect(usdt(0, true)).toBe("0.00");
    expect(usdt(12.5, true)).toBe("+12.50");
    expect(usdt(-3, true)).toBe("-3.00");
  });

  it("warns about small samples, including a 100% win rate on 2 trades", () => {
    expect(sampleNote(0)).toBe("Chưa có lệnh nào đóng");
    expect(sampleNote(2)).toContain("Chưa đủ mẫu (2/30");
    expect(sampleNote(30)).toBeNull();
  });

  it("never shows an undefined profit factor as 0", () => {
    expect(profitFactorText(perf({})).value).toBe("—");
    const noLoss = profitFactorText(perf({ closed_trades: 2, profit_factor_undefined_reason: "NO_LOSING_TRADES" }));
    expect(noLoss.value).toBe("—");
    expect(noLoss.note).toContain("Chưa có lệnh thua");
    expect(profitFactorText(perf({ closed_trades: 40, profit_factor: 1.456 })).value).toBe("1.46");
  });
});
