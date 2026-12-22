import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NAV_SECTIONS, activeItem } from "../navigation";

/** Every static page route under src/app (dynamic segments become a sample value). */
function appRoutes(dir = join(__dirname, "../../app"), base = ""): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name.startsWith("_") || name.startsWith("(") || name === "__tests__") continue;
      const seg = name.startsWith("[") ? "x" : name;
      out.push(...appRoutes(full, `${base}/${seg}`));
    } else if (name === "page.tsx") {
      out.push(base || "/");
    }
  }
  return out;
}

describe("navigation", () => {
  it("has exactly four primary sections", () => {
    expect(NAV_SECTIONS.map((s) => s.label)).toEqual(["Tổng quan", "Giao dịch", "Trí tuệ AI", "Hệ thống"]);
  });

  it("keeps every existing page reachable (except the internal design preview and prototypes)", () => {
    const routes = appRoutes().filter((r) => r !== "/design-system" && !r.startsWith("/design-system/"));
    expect(routes.length).toBeGreaterThan(20);
    const lost = routes.filter((r) => activeItem(r) === null);
    expect(lost).toEqual([]);
  });

  it("points every link at a real page", () => {
    const routes = new Set(appRoutes());
    const hrefs = NAV_SECTIONS.flatMap((s) => [s.href, ...s.items.map((i) => i.href)]);
    expect(hrefs.filter((h) => !routes.has(h))).toEqual([]);
  });

  it("marks the most specific item active", () => {
    expect(activeItem("/learning")?.item?.label).toBe("Tổng quan học máy");
    expect(activeItem("/learning/insights")?.item?.label).toBe("Nhận định");
    expect(activeItem("/learning/reports")?.item?.label).toBe("Tổng quan học máy");
    expect(activeItem("/strategy-lab")?.item?.label).toBe("Khám phá chiến lược");
    expect(activeItem("/strategy-lab/backtests")?.item?.label).toBe("Backtest");
    expect(activeItem("/signals/abc")?.item?.label).toBe("Tín hiệu");
    expect(activeItem("/market/BTCUSDT")?.item?.label).toBe("Thị trường");
    // merged in stage 3: approvals is a tab of signals; replay opens from signals and trades
    expect(activeItem("/approvals")?.item?.label).toBe("Tín hiệu");
    expect(activeItem("/replay/abc")?.item?.label).toBe("Tín hiệu");
    expect(activeItem("/performance")?.section.id).toBe("overview");
    expect(activeItem("/")?.section.id).toBe("overview");
    expect(activeItem("/system")?.item?.label).toBe("Tình trạng");
  });

  it("uses Vietnamese labels only", () => {
    const labels = NAV_SECTIONS.flatMap((s) => [s.label, ...s.items.map((i) => i.label)]);
    const english = /\b(Overview|Signals|Trades|Portfolio|Learning|Reports|Settings|Health|Scheduler|Insights|Proposals|Versions|Experiments)\b/;
    expect(labels.filter((l) => english.test(l))).toEqual([]);
  });
});
