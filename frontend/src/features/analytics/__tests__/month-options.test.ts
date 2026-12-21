import { describe, expect, it } from "vitest";
import { buildMonthOptions, currentUtcMonth } from "../components/month-selector";

const NOW = new Date("2026-12-21T10:00:00Z");

describe("buildMonthOptions", () => {
  it("offers recorded months plus the current UTC month, newest first, never the future", () => {
    const opts = buildMonthOptions(
      [
        { year: 2026, month: 10 },
        { year: 2027, month: 1 },   // future: must not be offered
        { year: 2026, month: 12 },  // duplicate of current
        { year: 2025, month: 12 },
      ],
      NOW,
    );
    expect(opts.map((o) => `${o.year}-${o.month}`)).toEqual(["2026-12", "2026-10", "2025-12"]);
    expect(opts[0].label).toBe("December 2026");
  });

  it("falls back to the current month when nothing is recorded", () => {
    expect(buildMonthOptions(undefined, NOW).map((o) => o.month)).toEqual([12]);
  });

  it("uses UTC, not local time, at month boundaries", () => {
    expect(currentUtcMonth(new Date("2026-12-31T23:30:00Z"))).toEqual({ year: 2026, month: 12 });
    expect(currentUtcMonth(new Date("2027-01-01T00:00:00Z"))).toEqual({ year: 2027, month: 1 });
  });
});
