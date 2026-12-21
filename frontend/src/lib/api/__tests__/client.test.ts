import { describe, expect, it } from "vitest";
import { extractErrorMessage } from "@/lib/api/client";

describe("extractErrorMessage", () => {
  it("reads FastAPI string detail (e.g. 409 conflicts)", () => {
    expect(extractErrorMessage({ detail: "Signal already APPROVED" }, "Conflict")).toBe(
      "Signal already APPROVED",
    );
  });

  it("reads FastAPI validation errors", () => {
    expect(
      extractErrorMessage({ detail: [{ msg: "field required" }, { msg: "bad date" }] }, "Unprocessable"),
    ).toBe("field required; bad date");
  });

  it("reads the blueprint error envelope", () => {
    expect(extractErrorMessage({ error: { code: "X", message: "boom" } }, "Bad")).toBe("boom");
  });

  it("falls back to the status text", () => {
    expect(extractErrorMessage(undefined, "Bad Gateway")).toBe("Bad Gateway");
    expect(extractErrorMessage("not json", "")).toBe("Request failed");
  });
});
