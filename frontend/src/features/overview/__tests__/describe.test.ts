import { describe, expect, it } from "vitest";
import { criterionLabel, describeEvent, firstFailure, hypothesisOf, passed } from "../describe";
import type { Experiment, SystemEvent } from "../api";
import { money, pct, dayTime } from "@/lib/num";
import { strategyLong, strategyShort } from "@/lib/strategy-label";

const ev = (type: string, message: string): SystemEvent => ({ id: 1, type, source: "x", message, created_at: "2026-12-21T14:48:25+00:00" });

describe("describeEvent", () => {
  it("reads the net result of a closed paper trade from the executor message", () => {
    const r = describeEvent(ev("paper_exit", "TP BTCUSDT @ 44775.6960 (ref 44774.2) | gross 62.03 costs 4.03 funding +0.0000 net 58.0030 USDT"));
    expect(r).toMatchObject({ title: "Đóng lệnh", detail: "BTC/USDT · chốt lời", value: 58.003, tone: "gain", status: "Đã đóng" });
  });

  it("marks a stop-loss exit with a negative net as a loss", () => {
    const r = describeEvent(ev("paper_exit", "SL ETHUSDT @ 1 | net -12.5 USDT"));
    expect(r.tone).toBe("loss");
    expect(r.detail).toBe("ETH/USDT · cắt lỗ");
  });

  it("labels a short entry as hypothetical", () => {
    expect(describeEvent(ev("paper_entry", "SHORT SOLUSDT qty 3")).title).toBe("Mở lệnh Short giả định");
  });

  it("explains risk rejections in Vietnamese", () => {
    const r = describeEvent(ev("signal_risk_rejected", "BTCUSDT SHORT: Insufficient virtual cash: position 2505.00 > available 1744.26"));
    expect(r.detail).toBe("BTC/USDT · Short giả định · không đủ tiền ảo");
    expect(r.value).toBeNull();
  });

  it("never invents a value for non-trade events", () => {
    expect(describeEvent(ev("history_backfill", "from 2017")).value).toBeNull();
  });
});

describe("experiments", () => {
  const e: Experiment = {
    id: 7, description: "", status: "COMPLETED", verdict: "REJECTED", baseline_version: 4, candidate_version: 10,
    reasons: [
      { hypothesis: "H6" },
      { pass: true, value: 676, required: ">= 100", criterion: "development trades (CONSERVATIVE, all symbols)" },
      { pass: false, value: -42.334, required: "> 0", criterion: "candidate net R after CONSERVATIVE costs" },
    ],
  };
  it("finds the hypothesis and the first failed criterion", () => {
    expect(hypothesisOf(e)).toBe("H6");
    expect(firstFailure(e)?.value).toBe(-42.334);
    expect(criterionLabel(firstFailure(e)!.criterion!)).toBe("Net R của ứng viên sau phí");
    expect(passed(e)).toBe(false);
  });
});

describe("Vietnamese numbers", () => {
  it("formats money, percent and missing values", () => {
    expect(money(1234.5)).toBe("+1.234,50");
    expect(money(-3.2, { sign: false })).toBe("−3,20");
    expect(money(null)).toBe("—");
    expect(pct(39.13)).toBe("39,1%");
    expect(dayTime("2026-12-22T09:14:00+00:00")).toBe("22/12 · 09:14");
  });

  it("labels the active strategy in Vietnamese", () => {
    expect(strategyShort("SMA50 Trend + RS-1 bear-regime short")).toBe("SMA50 + Short RS-1");
    expect(strategyLong("Something else")).toBe("Something else");
  });
});
