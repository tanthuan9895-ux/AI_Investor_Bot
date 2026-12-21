import { describe, expect, it } from "vitest";
import { bucketLabel, cumulative, money, periodLabel, shift, type PnlSummary } from "../model";

const m = (net: number) => ({
  trades: 1, wins: net > 0 ? 1 : 0, losses: net > 0 ? 0 : 1, win_rate_pct: null,
  profit: Math.max(net, 0), loss: Math.min(net, 0), net, gross: net, funding: 0,
  costs: { fees: 0, spread: 0, slippage: 0, impact: 0, total: 0 },
});

describe("owner dashboard model", () => {
  it("shifts periods in UTC", () => {
    expect(shift("2026-12-21", "day", 1)).toBe("2026-12-22");
    expect(shift("2026-01-31", "month", 1)).toBe("2026-02-01");
    expect(shift("2026-12-21", "month", 1)).toBe("2027-01-01");
    expect(shift("2026-12-21", "year", -1)).toBe("2025-01-01");
  });

  it("labels periods and buckets", () => {
    expect(periodLabel("2026-12-21", "day")).toBe("21/12/2026");
    expect(periodLabel("2026-03-01", "month")).toBe("Tháng 3/2026");
    expect(periodLabel("2026-03-01", "year")).toBe("Năm 2026");
    expect(bucketLabel("2026-03-01T07:00:00+00:00", "hour")).toBe("07h");
    expect(bucketLabel("2026-03-09T00:00:00+00:00", "day")).toBe("9");
    expect(bucketLabel("2026-11-01T00:00:00+00:00", "month")).toBe("T11");
  });

  it("accumulates net per coin and in total", () => {
    const s = {
      granularity: "day",
      series: [
        { bucket: "2026-03-01T00:00:00+00:00", all: m(10), by_symbol: { BTCUSDT: m(10) } },
        { bucket: "2026-03-02T00:00:00+00:00", all: m(-4), by_symbol: { ETHUSDT: m(-4) } },
      ],
    } as unknown as PnlSummary;
    expect(cumulative(s, ["BTCUSDT", "ETHUSDT"])).toEqual([
      { label: "1", ALL: 10, BTCUSDT: 10, ETHUSDT: 0 },
      { label: "2", ALL: 6, BTCUSDT: 10, ETHUSDT: -4 },
    ]);
  });

  it("formats money with sign", () => {
    expect(money(1234.5, true)).toBe("+1,234.50");
    expect(money(-3, true)).toBe("-3.00");
    expect(money(0, true)).toBe("0.00");
    expect(money(null)).toBe("—");
  });
});
