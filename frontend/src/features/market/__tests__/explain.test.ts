import { describe, expect, it } from "vitest";
import type { IndicatorData } from "@/types";
import { ageText, normalizeSymbol, readIndicators, rsiReading, trendReading, volumeReading } from "../lib/explain";

const ind = (o: Partial<IndicatorData> = {}): IndicatorData => ({
  open_time: "2026-12-22T09:00:00Z", ema_20: null, ema_50: null, ema_200: null, rsi_14: null,
  macd_line: null, macd_signal: null, macd_histogram: null, atr_14: null, atr_percent: null, volume_ratio: null, ...o,
});

describe("market indicator reading", () => {
  it("explains price vs EMA50", () => {
    expect(trendReading(105, ind({ ema_50: 100 })).text).toBe("Giá (105,00) trên EMA50 (100,00) → xu hướng tăng.");
    expect(trendReading(95, ind({ ema_50: 100 })).tone).toBe("loss");
    expect(trendReading(null, ind({ ema_50: 100 })).tone).toBe("neutral");
  });

  it("labels RSI zones", () => {
    expect(rsiReading(75).title).toBe("Quá mua");
    expect(rsiReading(25).title).toBe("Quá bán");
    expect(rsiReading(55).title).toContain("nghiêng tăng");
    expect(rsiReading(null).title).toBe("RSI chưa có");
  });

  it("labels volume", () => {
    expect(volumeReading(2).title).toBe("Khối lượng cao");
    expect(volumeReading(0.3).title).toBe("Khối lượng thấp");
    expect(volumeReading(1).text).toContain("1,00 lần");
  });

  it("never prints 0 for missing values", () => {
    const all = readIndicators(ind(), null, "nến 1 giờ");
    expect(all).toHaveLength(7);
    expect(all.every((r) => r.tone === "neutral")).toBe(true);
    expect(all.map((r) => r.text).join(" ")).not.toMatch(/\b0\b/);
  });

  it("normalizes symbols and ages", () => {
    expect(normalizeSymbol("eth")).toBe("ETHUSDT");
    expect(normalizeSymbol("SOLUSDT")).toBe("SOLUSDT");
    expect(normalizeSymbol("doge")).toBe("BTCUSDT");
    expect(ageText(120)).toBe("2 phút");
    expect(ageText(7200)).toBe("2 giờ");
    expect(ageText(null)).toBe("—");
  });
});
