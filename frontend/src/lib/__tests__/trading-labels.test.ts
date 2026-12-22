import { describe, expect, it } from "vitest";
import { coinBase, directionLabel, exitReasonLabel, isProposal, pairLabel } from "@/lib/trading-labels";
import { formatRelativeTime } from "@/lib/formatters";
import { price, rMultiple } from "@/lib/num";

describe("trading labels", () => {
  it("always calls a short hypothetical", () => {
    expect(directionLabel("SHORT")).toBe("Short giả định");
    expect(directionLabel("LONG")).toBe("Long");
    expect(directionLabel(null)).toBe("—");
  });
  it("formats pairs and coins", () => {
    expect(pairLabel("BTCUSDT")).toBe("BTC/USDT");
    expect(coinBase("SOLUSDT")).toBe("SOL");
  });
  it("only trade proposals ask for a trade", () => {
    expect(isProposal("STRONG_PROPOSAL")).toBe(true);
    expect(isProposal("WATCHLIST")).toBe(false);
  });
  it("labels exit reasons", () => {
    expect(exitReasonLabel("TP")).toBe("Chốt lời");
    expect(exitReasonLabel(null)).toBe("—");
  });
});

describe("Vietnamese time and prices", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  it("formats relative time", () => {
    expect(formatRelativeTime("2026-12-22T11:59:30Z", now)).toBe("vừa xong");
    expect(formatRelativeTime("2026-12-22T11:55:00Z", now)).toBe("5 phút trước");
    expect(formatRelativeTime("2026-12-21T17:00:00Z", now)).toBe("19 giờ trước");
    expect(formatRelativeTime("2026-12-19T12:00:00Z", now)).toBe("3 ngày trước");
    expect(formatRelativeTime(null, now)).toBe("--");
  });
  it("formats prices and R", () => {
    expect(price(45341.18)).toBe("45.341,18");
    expect(price(0.5123)).toBe("0,5123");
    expect(rMultiple(2)).toBe("2,0R");
    expect(rMultiple(-1, true)).toBe("−1,0R");
  });
});
