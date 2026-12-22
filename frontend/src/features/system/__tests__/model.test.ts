import { describe, expect, it } from "vitest";
import { JOBS, duration, eventGroup, eventsQuery, jobRows, type ApiJob, type JobsResponse } from "../model";
import { describeEvent } from "@/features/overview/describe";

const NOW = Date.parse("2026-12-22T07:00:00Z");
const api = (id: string, over: Partial<ApiJob> = {}): ApiJob => ({
  id, name: id, kind: "interval", every_seconds: 300, cron: null, next_run_at: null,
  last_success_at: null, last_failure_at: null, last_error: null, ...over,
});
const res = (jobs: ApiJob[], running = true): JobsResponse => ({ scheduler_running: running, jobs });
const state = (r: JobsResponse, id: string) => jobRows(r, NOW).find((x) => x.job.id === id)!.run;

describe("system model", () => {
  it("mirrors every backend scheduler job once", () => {
    expect(JOBS).toHaveLength(15);
    expect(new Set(JOBS.map((j) => j.id)).size).toBe(15);
  });

  it("judges each backend job against its own cadence", () => {
    const r = res([
      api("strategy_scan", { every_seconds: 600, last_success_at: "2026-12-22T06:55:00Z" }),
      api("exit_check", { last_success_at: "2026-12-22T05:00:00Z" }),
      api("daily_learning", { kind: "cron", every_seconds: null, cron: "cron[hour='18']", last_success_at: "2026-12-21T18:00:00Z" }),
      api("funding_sync", { every_seconds: 900 }),
      api("collect_1h", { last_success_at: "2026-12-22T06:50:00Z", last_failure_at: "2026-12-22T06:58:00Z", last_error: "collection failed for BTCUSDT" }),
      api("cost_snapshots", { last_success_at: "2026-12-22T06:58:00Z", last_failure_at: "2026-12-22T06:50:00Z", last_error: "old" }),
    ]);
    expect(state(r, "strategy_scan").state).toBe("ok");
    expect(state(r, "exit_check").state).toBe("late");
    expect(state(r, "daily_learning").state).toBe("ok");
    expect(state(r, "funding_sync")).toMatchObject({ last: null, state: "unknown" });
    expect(state(r, "collect_1h")).toMatchObject({ state: "failed", error: "collection failed for BTCUSDT" });
    expect(state(r, "cost_snapshots")).toMatchObject({ state: "ok", error: null });   // recovered since
    expect(state(res([api("strategy_scan")], false), "strategy_scan").state).toBe("stopped");
  });

  it("keeps the documented order and still shows a job it has no description for", () => {
    const rows = jobRows(res([api("brand_new_job", { name: "New job", every_seconds: 120 }), api("experiments", { kind: "cron", every_seconds: null }), api("collect_1h")]), NOW);
    expect(rows.map((r) => r.job.id)).toEqual(["collect_1h", "experiments", "brand_new_job"]);
    expect(rows[2].job).toMatchObject({ title: "New job", group: "data", schedule: "Mỗi 2 phút" });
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
  it("builds the paged, type-filtered events path", () => {
    expect(eventsQuery(50, 50, null)).toBe("/api/system/events?limit=50&offset=50&activity_only=false");
    expect(eventsQuery(0, 50, ["paper_entry", "paper_exit"]))
      .toBe("/api/system/events?limit=50&offset=0&activity_only=false&type=paper_entry&type=paper_exit");
  });
});
