import { describe, expect, it } from "vitest";
import {
  assessmentLabel, backtestErrorLabel, checkDetailLabel, checkNameLabel, overrideChips, parseReportText, splitLabel,
} from "../lib/labels";
import { validateBacktestForm } from "../components/backtest-form";

describe("strategy-lab labels", () => {
  it("translates known gate checks and keeps unknown text", () => {
    expect(checkNameLabel("No real order capability")).toBe("Không có khả năng đặt lệnh thật");
    expect(checkNameLabel("Brand new check")).toBe("Brand new check");
    expect(checkDetailLabel("Historical max 0/4 simultaneous open positions")).toBe("Tối đa từng có 0/4 vị thế mở cùng lúc");
    expect(checkDetailLabel("something else")).toBe("something else");
    expect(checkDetailLabel(null)).toBeNull();
  });

  it("translates assessment reasons joined by semicolons", () => {
    expect(assessmentLabel("No closed trades")).toBe("Chưa có lệnh nào đóng");
    expect(assessmentLabel("Profit factor 0.9 < 1.2; Negative expectancy: -0.1000R"))
      .toBe("Profit Factor 0.9 < 1.2 · Kỳ vọng mỗi lệnh không dương: -0.1000R");
  });

  it("reads thresholds from the report text, falling back to defaults", () => {
    const text = "  Closed trades:    3 (min: 60, target: 100)\n  Profit factor:     0 (threshold: >= 1.5)\n  Assessment: No closed trades";
    const { thresholds, assessment } = parseReportText(text);
    expect(thresholds.minTrades).toBe(60);
    expect(thresholds.minProfitFactor).toBe(1.5);
    expect(thresholds.maxDrawdownPct).toBe(10);
    expect(assessment).toBe("No closed trades");
  });

  it("labels splits, overrides and backend errors", () => {
    expect(splitLabel("OUT_OF_SAMPLE")).toBe("Ngoài mẫu");
    expect(splitLabel("XYZ")).toBe("XYZ");
    expect(overrideChips("cooldown_hours=24, allow_short=False")).toEqual(["Nghỉ giữa hai lệnh (giờ): 24", "Cho phép Short: không"]);
    expect(backtestErrorLabel("Backtester replays the PULLBACK engine; v12 is SMA_TREND (see docs/reports)"))
      .toContain("v12 là loại SMA_TREND");
  });
});

describe("validateBacktestForm", () => {
  const base = { mode: "backtest" as const, version: "4", startDate: "2024-01-01", endDate: "2024-06-01", trainMonths: "6", testMonths: "2", today: "2026-12-22" };

  it("accepts a valid backtest", () => {
    expect(validateBacktestForm(base)).toEqual({});
  });

  it("rejects bad versions and date order", () => {
    expect(validateBacktestForm({ ...base, version: "0" }).version).toBeDefined();
    expect(validateBacktestForm({ ...base, endDate: "2023-12-01" }).endDate).toBe("Ngày kết thúc phải sau ngày bắt đầu.");
    expect(validateBacktestForm({ ...base, endDate: "2027-01-01" }).endDate).toBe("Ngày kết thúc không được ở tương lai.");
  });

  it("needs room for one walk-forward window", () => {
    const e = validateBacktestForm({ ...base, mode: "walk_forward" });
    expect(e.endDate).toContain("8 tháng");
    expect(validateBacktestForm({ ...base, mode: "walk_forward", trainMonths: "30" }).trainMonths).toBeDefined();
  });
});
