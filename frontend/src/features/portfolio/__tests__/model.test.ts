import { describe, expect, it } from "vitest";
import { coinsOf, filterTrades, holdTime, rangeTicks, tradeResult } from "../model";

const t = (symbol: string, direction: string, net_pnl: number | null) => ({ symbol, direction, net_pnl });

describe("holdTime", () => {
  it("formats minutes, hours and days in Vietnamese", () => {
    expect(holdTime(0.5)).toBe("30 phút");
    expect(holdTime(5)).toBe("5 giờ");
    expect(holdTime(5.5)).toBe("5,5 giờ");
    expect(holdTime(51)).toBe("2 ngày 3 giờ");
    expect(holdTime(48)).toBe("2 ngày");
  });
  it("shows a dash for missing values, never 0", () => {
    expect(holdTime(null)).toBe("—");
    expect(holdTime(undefined)).toBe("—");
  });
});

describe("filterTrades", () => {
  const list = [t("BTCUSDT", "LONG", 10), t("ETHUSDT", "SHORT", -5), t("BTCUSDT", "SHORT", null)];
  it("filters by coin, direction and result", () => {
    expect(filterTrades(list, { coin: "BTCUSDT", dir: "all", result: "all" })).toHaveLength(2);
    expect(filterTrades(list, { coin: "all", dir: "SHORT", result: "all" })).toHaveLength(2);
    expect(filterTrades(list, { coin: "all", dir: "all", result: "win" })).toEqual([list[0]]);
    expect(filterTrades(list, { coin: "all", dir: "all", result: "loss" })).toEqual([list[1]]);
  });
  it("does not count a missing PnL as a win or a loss", () => {
    expect(tradeResult({ net_pnl: null })).toBeNull();
  });
  it("lists distinct coins", () => {
    expect(coinsOf(list)).toEqual(["BTCUSDT", "ETHUSDT"]);
  });
});

describe("rangeTicks", () => {
  it("gives round ticks covering the range", () => {
    const ticks = rangeTicks(9870, 10120);
    expect(ticks[0]).toBeLessThanOrEqual(9870);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(10120);
    expect(ticks.every((v) => v % 50 === 0)).toBe(true);
  });
});
