import { describe, expect, it } from "vitest";
import { coinBase, directionLabel, exitReasonLabel, isProposal, pairLabel, reasonLabel } from "@/lib/trading-labels";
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

describe("reasonLabel", () => {
  it("uses the backend reason code when there is one", () => {
    expect(reasonLabel("Risk check failed: Max concurrent positions reached (4/4)", "MAX_POSITIONS")).toBe("Đã đủ số vị thế tối đa");
    expect(reasonLabel("Signal score 55 is below the approval threshold", "SCORE_NOT_APPROVABLE")).toBe("Điểm tín hiệu chưa đủ để duyệt");
    expect(reasonLabel("Short signals are disabled for this strategy version", "SHORT_DISABLED")).toBe("Short giả định đang tắt");
  });

  it("keeps the amounts of the insufficient-cash message", () => {
    expect(reasonLabel("Insufficient virtual cash: position 3200.5 > available 1200", "INSUFFICIENT_CASH"))
      .toBe("Không đủ tiền ảo: lệnh cần 3200.5 USDT, còn 1200 USDT");
  });

  it("falls back to text matching for rows without a code, and to the text for OTHER", () => {
    expect(reasonLabel("signal expired", null)).toBe("Tín hiệu đã hết hạn");
    expect(reasonLabel("Risk check failed: something new", "OTHER")).toBe("Kiểm tra rủi ro không đạt: something new");
    expect(reasonLabel(null, "EXPIRED")).toBe("—");
  });
});
