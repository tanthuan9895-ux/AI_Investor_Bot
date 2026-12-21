import { describe, expect, it } from "vitest";
import { chronological, latest } from "../series";

const desc = [
  { t: "2026-12-03T00:00:00Z", v: 3 },
  { t: "2026-12-02T00:00:00Z", v: 2 },
  { t: "2026-12-01T00:00:00Z", v: 1 },
];

describe("chronological", () => {
  it("orders DESC API rows oldest first without mutating the input", () => {
    const out = chronological(desc, (r) => r.t);
    expect(out.map((r) => r.v)).toEqual([1, 2, 3]);
    expect(desc.map((r) => r.v)).toEqual([3, 2, 1]);
  });

  it("drops rows without a valid time and handles empty input", () => {
    expect(chronological([{ t: "bad" }, { t: null }], (r) => r.t)).toEqual([]);
    expect(chronological(undefined, (r: { t: string }) => r.t)).toEqual([]);
  });
});

describe("latest", () => {
  it("returns the newest row for DESC and ASC input alike", () => {
    expect(latest(desc, (r) => r.t)?.v).toBe(3);
    expect(latest([...desc].reverse(), (r) => r.t)?.v).toBe(3);
    expect(latest([], (r: { t: string }) => r.t)).toBeUndefined();
  });
});
