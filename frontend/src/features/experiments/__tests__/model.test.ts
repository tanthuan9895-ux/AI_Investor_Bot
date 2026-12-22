import { describe, expect, it } from "vitest";
import { describeOverrides, edgeVerdict, overridesOf, quarterLabel, rationaleOf, requiredText, type Experiment } from "../model";

const base = { id: 1, baseline_version: 4, candidate_version: 10, status: "COMPLETED", verdict: "REJECTED", reasons: null,
  dev_start: null, holdout_start: null, data_end: null, dev_results: null, holdout_results: null,
  rewrite_proposal_id: null, error_message: null, created_at: null, completed_at: null };

describe("experiments model", () => {
  it("describes parameter changes in Vietnamese", () => {
    expect(describeOverrides({ cooldown_hours: 24, stop_atr_multiplier: 2.5, stop_atr_timeframe: "4h" }))
      .toEqual(["Chờ 24 giờ sau khi thoát lệnh", "Dừng lỗ 2,5 × ATR khung 4h"]);
    expect(describeOverrides({ allow_short: false })).toEqual(["Tắt lệnh Short"]);
    expect(describeOverrides({ new_knob: 3 })).toEqual(["new_knob = 3"]);
  });

  it("falls back to parsing the description when the spec is missing", () => {
    const e = { ...base, description: "allow_short=False, max_hold_hours=48" } as unknown as Experiment;
    expect(overridesOf(e)).toEqual({ allow_short: false, max_hold_hours: 48 });
  });

  it("formats quarters, requirements, rationale and edge verdicts", () => {
    expect(quarterLabel("2024-P1")).toBe("Q1/24");
    expect(requiredText("> 0 (alpha 0.0083)")).toBe("> 0 (α 0,0083)");
    expect(requiredText(">= 100")).toBe("≥ 100");
    expect(rationaleOf("H4", undefined)).toMatch(/Long/);
    expect(rationaleOf("H9", undefined)).toBeNull();
    expect(edgeVerdict("NO_EDGE_AFTER_COSTS")).toEqual({ label: "Không có lợi thế sau phí", tone: "loss" });
    expect(edgeVerdict("UNCLEAR").tone).toBe("warn");
  });
});
