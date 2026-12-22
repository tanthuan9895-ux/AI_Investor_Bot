import { describe, expect, it } from "vitest";
import { bucketLabel, bucketTitle, exitCode, niceTicks, periodLabel, shift } from "../model";

describe("owner dashboard model", () => {
  it("shifts periods in UTC", () => {
    expect(shift("2026-12-21", "day", 1)).toBe("2026-12-22");
    expect(shift("2026-01-31", "month", 1)).toBe("2026-02-01");
    expect(shift("2026-12-21", "month", 1)).toBe("2027-01-01");
    expect(shift("2026-12-21", "year", -1)).toBe("2025-01-01");
  });

  it("labels periods and buckets", () => {
    expect(periodLabel("2026-12-21", "day")).toBe("21/12/2026");
    expect(periodLabel("2026-03-01", "month")).toBe("Tháng 3/2026");
    expect(periodLabel("2026-03-01", "year")).toBe("Năm 2026");
    expect(bucketLabel("2026-03-01T07:00:00+00:00", "hour")).toBe("07h");
    expect(bucketLabel("2026-03-09T00:00:00+00:00", "day")).toBe("9");
    expect(bucketLabel("2026-11-01T00:00:00+00:00", "month")).toBe("T11");
    expect(bucketTitle("2026-03-09T00:00:00+00:00", "day")).toBe("09/03/2026");
    expect(bucketTitle("2026-11-01T00:00:00+00:00", "month")).toBe("Tháng 11/2026");
  });

  it("builds round axis ticks that include zero", () => {
    expect(niceTicks([58, 49])).toEqual([0, 20, 40, 60]);
    expect(niceTicks([-30, 10])).toEqual([-30, -20, -10, 0, 10]);
    expect(niceTicks([])).toContain(0);
  });

  it("strips the CLOSED_ prefix from exit codes", () => {
    expect(exitCode("CLOSED_TP")).toBe("TP");
    expect(exitCode("SL")).toBe("SL");
  });
});
