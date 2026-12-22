import { describe, expect, it } from "vitest";
import { frequencyNote } from "../model";

describe("frequency note", () => {
  it("maps the backend note code to Vietnamese", () => {
    expect(frequencyNote("LOW_FREQUENCY_BY_DESIGN")).toMatch(/không bao giờ bị hạ/);
  });
  it("returns null for a missing or unknown code", () => {
    expect(frequencyNote(undefined)).toBeNull();
    expect(frequencyNote("SOMETHING_NEW")).toBeNull();
  });
});
