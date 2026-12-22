import { describe, expect, it } from "vitest";
import { cn } from "../utils";

describe("cn", () => {
  it("keeps a custom text size and a text colour together", () => {
    expect(cn("text-label text-fg-2")).toBe("text-label text-fg-2");
    expect(cn("text-hero text-gain")).toBe("text-hero text-gain");
  });

  it("still resolves real conflicts", () => {
    expect(cn("text-small", "text-body")).toBe("text-body");
    expect(cn("text-fg-2", "text-fg")).toBe("text-fg");
    expect(cn("px-2", false && "px-4", "px-3")).toBe("px-3");
  });
});
