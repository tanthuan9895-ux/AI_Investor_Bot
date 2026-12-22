import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { ICONS, ICON_SIZE, ICON_STROKE } from "../icons";

const SRC = join(__dirname, "../..");

function files(dir = SRC): string[] {
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) return n === "__tests__" || n === "node_modules" ? [] : files(f);
    return /\.(tsx?|css)$/.test(n) ? [f] : [];
  });
}
const rel = (f: string) => relative(SRC, f);

describe("design resource conventions", () => {
  it("imports icons from lucide-react only", () => {
    const other = /from\s+["'](react-icons|@heroicons|@radix-ui\/react-icons|@tabler\/icons|phosphor-react|@phosphor-icons|react-feather|@fortawesome)[^"']*["']/;
    expect(files().filter((f) => other.test(readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });

  it("uses no emoji or glyphs as interface icons", () => {
    // tsconfig targets ES5, so build the unicode regex at runtime
    const glyph = new RegExp("[\\u{1F300}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u2713\\u2714\\u2717\\u2718\\u2605]", "u");
    expect(files().filter((f) => f.endsWith(".tsx") && glyph.test(readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });

  it("keeps chart colours in lib/chart-theme.ts", () => {
    const charts = ["features/market/components/candlestick-chart.tsx", "features/replay/components/replay-chart.tsx"];
    const hard = /#[0-9a-fA-F]{6}\b|rgba\(/;
    expect(charts.filter((f) => hard.test(readFileSync(join(SRC, f), "utf8")))).toEqual([]);
  });

  it("loads one font family (Geist) and no Google fonts", () => {
    const layout = readFileSync(join(SRC, "app/layout.tsx"), "utf8");
    expect(layout).toMatch(/geist\/font\/sans/);
    expect(files().filter((f) => /next\/font\/google/.test(readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });

  it("defines one icon convention", () => {
    expect(ICON_STROKE).toBe(1.75);
    expect(Object.values(ICON_SIZE)).toEqual([14, 16, 18, 20]);
    expect(Object.keys(ICONS.nav)).toEqual(["overview", "trading", "ai", "system"]);
  });
});
