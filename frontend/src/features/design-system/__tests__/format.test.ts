import { describe, expect, it } from "vitest";
import { money, pct, tone } from "../primitives";
import { SAMPLE_DAYS, SAMPLE_LABEL } from "../sample-data";

describe("design-system number formatting", () => {
  it("never shows missing values as 0", () => {
    expect(money(null)).toBe("—");
    expect(money(undefined)).toBe("—");
    expect(money(Number.NaN)).toBe("—");
    expect(pct(null)).toBe("—");
  });

  it("uses Vietnamese grouping and a real minus sign", () => {
    expect(money(1284.5)).toBe("+1.284,50");
    expect(money(-888.08)).toBe("−888,08");
    expect(money(0)).toBe("0,00");
    expect(money(-12, { sign: false })).toBe("−12,00");
    expect(pct(54.166)).toBe("54,2%");
  });

  it("colours only real gains and losses", () => {
    expect(tone(5)).toBe("c-gain");
    expect(tone(-5)).toBe("c-loss");
    expect(tone(0)).toBe("");
    expect(tone(null)).toBe("");
  });

  it("sample data is labelled and marks the current period incomplete", () => {
    expect(SAMPLE_LABEL).toMatch(/Dữ liệu mẫu/);
    expect(SAMPLE_DAYS.at(-1)?.incomplete).toBe(true);
    expect(SAMPLE_DAYS.filter((d) => d.incomplete)).toHaveLength(1);
  });
});
