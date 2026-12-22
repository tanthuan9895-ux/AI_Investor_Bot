import { describe, expect, it } from "vitest";
import {
  assessmentLabel, backtestErrorLabel, checkDetailLabel, checkNameLabel, criterionRow, overrideChips, reportAssessment, shortRuleText, splitLabel,
  thresholdsFromCriteria, versionRoleLabel,
} from "../lib/labels";
import type { GateCriterion } from "@/types/strategy";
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

  it("reads the assessment line of the report text", () => {
    expect(reportAssessment("  Closed trades: 3\n  Assessment: No closed trades")).toBe("No closed trades");
    expect(reportAssessment(null)).toBeNull();
  });

  const crit = (c: Partial<GateCriterion> & { key: string }): GateCriterion =>
    ({ kind: "sample", value: null, operator: ">=", threshold: 0, met: null, ...c });

  it("takes gate thresholds from the API criteria, defaults otherwise", () => {
    const t = thresholdsFromCriteria([crit({ key: "closed_trades", threshold: 60 }), crit({ key: "profit_factor", threshold: 1.5 })]);
    expect(t.minTrades).toBe(60);
    expect(t.minProfitFactor).toBe(1.5);
    expect(t.maxDrawdownPct).toBe(10);
    expect(thresholdsFromCriteria(undefined).minForwardDays).toBe(90);
  });

  it("renders criteria from the API verdicts without judging them itself", () => {
    const trades = criterionRow(crit({ key: "closed_trades", value: 3, threshold: 50, met: false }));
    expect(trades).toMatchObject({ label: "Lệnh đã đóng", state: "fail", value: "3", required: "cần ≥ 50" });
    expect(trades.reason).toBe("Thiếu 47 lệnh để mẫu đủ lớn");
    const pf = criterionRow(crit({ key: "profit_factor", kind: "performance", value: null, threshold: 1.2, met: true }));
    expect(pf).toMatchObject({ state: "pass", value: "—", reason: "Không có lệnh thua, lời ròng dương" });
    const dd = criterionRow(crit({ key: "max_drawdown_pct", operator: "<=", value: null, threshold: 10, met: null }));
    expect(dd).toMatchObject({ state: "open", value: "—", required: "cần ≤ 10%", reason: "Chưa có lệnh đóng" });
    const e = criterionRow(crit({ key: "expectancy_r", operator: ">", value: 0.3, threshold: 0, met: true }));
    expect(e).toMatchObject({ state: "pass", required: "cần > 0R" });
    expect(criterionRow(crit({ key: "regime_count", value: 1, threshold: 2, met: false }), ["BULL"]).reason).toBeTruthy();
  });

  it("describes the RS-1 short book from the API rules", () => {
    expect(shortRuleText(null)).toBeNull();
    const t = shortRuleText({
      module: "FAILED_RALLY", regime_symbol: "BTCUSDT", regime_sma_length: 100, sma_length: 50, slope_lag_days: 5,
      touch_window_days: 3, stop_window_days: 5, min_stop_pct: 0.5, target_r: 2, max_days: 15,
    })!;
    expect(t.regime).toBe("BTC ≤ SMA100");
    expect(t.target).toBe("2R");
    expect(t.stop).toContain("5 ngày");
    expect(t.early).toContain("15 ngày");
  });

  it("labels version roles", () => {
    expect(versionRoleLabel("CANDIDATE")).toBe("Ứng viên thí nghiệm");
    expect(versionRoleLabel(null)).toBe("—");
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
