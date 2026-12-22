import { describe, expect, it } from "vitest";
import { JOBS, duration, eventGroup, jobRun, type SystemStatusFull } from "../model";
import { describeEvent } from "@/features/overview/describe";

const NOW = Date.parse("2026-12-22T07:00:00Z");
const status = (over: Partial<SystemStatusFull> = {}): SystemStatusFull => ({
  mode: "PAPER", checked_at: "", scheduler_running: true,
  data: { series: 12, stale: [], all_fresh: true },
  last_success: { strategy_scan: "2026-12-22T06:55:00Z", exit_check: "2026-12-22T05:00:00Z" },
  cron_last_run: { daily_learning: "2026-12-21T18:00:00Z" },
  last_analysis: null, strategy: null, ...over,
});
const job = (id: string) => JOBS.find((j) => j.id === id)!;

describe("system model", () => {
  it("mirrors every backend scheduler job once", () => {
    expect(JOBS).toHaveLength(15);
    expect(new Set(JOBS.map((j) => j.id)).size).toBe(15);
  });

  it("judges whether a job ran on schedule", () => {
    expect(jobRun(job("strategy_scan"), status(), NOW).state).toBe("ok");
    expect(jobRun(job("exit_check"), status(), NOW).state).toBe("late");
    expect(jobRun(job("daily_learning"), status(), NOW).state).toBe("ok");
    expect(jobRun(job("funding_sync"), status(), NOW)).toEqual({ last: null, state: "unknown" });
    expect(jobRun(job("strategy_scan"), status({ scheduler_running: false }), NOW).state).toBe("stopped");
  });

  it("formats durations in Vietnamese", () => {
    expect(duration(45)).toBe("45 giây");
    expect(duration(3180)).toBe("53 phút");
    expect(duration(3590)).toBe("1 giờ");
    expect(duration(93600)).toBe("26 giờ");
    expect(duration(10380)).toBe("2,9 giờ");
    expect(duration(400000)).toBe("5 ngày");
    expect(duration(null)).toBe("—");
  });

  it("groups events for the audit filter", () => {
    expect(eventGroup("paper_exit")).toBe("trading");
    expect(eventGroup("signal_risk_rejected")).toBe("signal");
    expect(eventGroup("experiment_rejected")).toBe("learning");
    expect(eventGroup("backfill_complete")).toBe("data");
    expect(eventGroup("collection_error")).toBe("error");
  });

  it("describes stored history candles", () => {
    const a = describeEvent({ id: 1, type: "backfill_complete", source: "collector", message: "BNBUSDT/1h: 79854 candles stored", created_at: "" });
    expect(a.title).toBe("Lưu nến lịch sử");
    expect(a.detail).toBe("BNB/USDT · nến 1 giờ · 79.854 nến");
  });
});
