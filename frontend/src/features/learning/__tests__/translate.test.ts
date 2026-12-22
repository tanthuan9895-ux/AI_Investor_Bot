import { describe, expect, it } from "vitest";
import { limitationsOf, untranslated, vi } from "../lib/translate";
import {
  criterionLabel, describeOverrides, duration, insightKey, insightTitle, inGroup, parseOverrideText, proposalStatus,
  regimeLabel, requiredText, symbolsLabel,
} from "../lib/labels";
import { latestPerQuestion, promising } from "../lib/research";
import type { ExperimentRow, InsightRow } from "../api/learning-api";

describe("vi (backend sentences)", () => {
  it("translates the conservative-cost answer and keeps the numbers", () => {
    expect(vi("Profitable under CONSERVATIVE costs on 0/4 symbols. Break-even status: BTCUSDT=NO_GROSS_EDGE, ETHUSDT=EDGE_LOST_AT_BASE_COSTS."))
      .toBe("Có lời khi tính chi phí thận trọng trên 0/4 coin. Điểm hoà vốn: BTC không có lợi thế ngay cả trước phí; ETH mất lợi thế ở mức chi phí cơ bản.");
  });
  it("formats decimals the Vietnamese way", () => {
    expect(vi("Per trade in R, BTCUSDT is the most expensive (0.223272 R per round trip). By observed quoted spread, BNBUSDT is widest (2.264493 bps median) and BTCUSDT tightest (0.002212 bps)."))
      .toBe("Tính theo R, BTC có chi phí cao nhất (0,223 R mỗi lượt mua–bán). Theo chênh lệch giá quan sát, BNB rộng nhất (trung vị 2,26 bps) và BTC hẹp nhất (0,002 bps).");
  });
  it("translates the edge study summary", () => {
    const s = vi("Signal forward return minus random same-direction entries, by horizon: 4h -0.42 bps [-4.91, 3.33] -> NO_EDGE_AFTER_COSTS, 72h -8.7 bps [-48.34, 26.14] -> UNCLEAR. Round-trip cost 18.5 bps.");
    expect(s).toContain("4h: −0,42 bps [−4,91; 3,33] → không có lợi thế sau phí");
    expect(s).toContain("72h: −8,7 bps [−48,34; 26,14] → chưa rõ");
    expect(s).toContain("18,5 bps");
  });
  it("translates sentence by sentence and keeps unknown sentences as written", () => {
    expect(vi("Costs consume or exceed gross profit. Something brand new here."))
      .toBe("Chi phí ăn hết hoặc vượt lời gộp. Something brand new here.");
  });
  it("leaves unknown text unchanged and reports it", () => {
    expect(vi("Totally unknown finding")).toBe("Totally unknown finding");
    expect(untranslated("Totally unknown finding")).toBe(true);
    expect(untranslated("No cost data yet.")).toBe(false);
  });
  it("splits newline-separated limitations", () => {
    expect(limitationsOf("Terciles are within each symbol.\nUnknown caveat")).toEqual(["Chia ba nhóm trong từng coin.", "Unknown caveat"]);
    expect(limitationsOf(null)).toEqual([]);
  });
  it("translates review notes and rewrite titles", () => {
    expect(vi("Experiment #1: INCONCLUSIVE")).toBe("Thí nghiệm #1: chưa kết luận");
    expect(vi("Validated experiment #9: rewrite strategy with cooldown_hours=24"))
      .toBe("Thí nghiệm #9 đã kiểm chứng: đổi chiến lược với Nghỉ 24 giờ trước khi vào lại");
  });
});

describe("labels", () => {
  it("describes strategy overrides", () => {
    expect(describeOverrides({ cooldown_hours: 24, stop_atr_multiplier: 2.5, stop_atr_timeframe: "4h" }))
      .toEqual(["Dừng lỗ 2,5 × ATR (4h)", "Nghỉ 24 giờ trước khi vào lại"]);
    expect(describeOverrides({ allow_short: false })).toEqual(["Bỏ lệnh Short"]);
    expect(parseOverrideText("allow_short=False, max_hold_hours=48")).toEqual({ allow_short: false, max_hold_hours: 48 });
    expect(parseOverrideText("free text")).toBeNull();
  });
  it("translates experiment criteria and requirements", () => {
    expect(criterionLabel("candidate net R after CONSERVATIVE costs")).toBe("Net R của ứng viên sau phí thận trọng");
    expect(criterionLabel("OOS profit factor")).toBe("Profit Factor ngoài mẫu");
    expect(criterionLabel("something new")).toBe("something new");
    expect(requiredText("> 0 (alpha 0.0083)")).toBe("> 0 (α 0,0083)");
    expect(requiredText("> baseline -0.2961")).toBe("> gốc −0,2961");
    expect(requiredText(">= 100")).toBe("≥ 100");
  });
  it("labels statuses, regimes and symbols", () => {
    expect(proposalStatus("PENDING")[0]).toBe("Chờ bạn quyết định");
    expect(proposalStatus("SOMETHING_ELSE")[0]).toBe("Something else");
    expect(regimeLabel("DOWNTREND_HIGH_VOL")).toBe("Xu hướng giảm, biến động mạnh");
    expect(symbolsLabel("BNBUSDT,BTCUSDT")).toBe("BNB, BTC");
    expect(symbolsLabel("ALL")).toBe("Tất cả coin");
    expect(inGroup("AUTO_APPROVED", "testing")).toBe(true);
    expect(inGroup("REJECTED", "pending")).toBe(false);
  });
  it("formats run duration and never invents a value", () => {
    expect(duration("2026-12-21T18:00:00Z", "2026-12-21T18:00:23Z")).toBe("23 giây");
    expect(duration("2026-12-21T18:00:00Z", "2026-12-21T18:02:05Z")).toBe("2 phút 5 giây");
    expect(duration("2026-12-21T18:00:00Z", null)).toBeNull();
  });
});

const ins = (id: number, key: string, extra: Partial<InsightRow> = {}): InsightRow => ({
  id, run_id: 1, category: "COST", title: key, description: "", evidence: "", symbol: null, market_regime: null,
  sample_size: 100, confidence: "HIGH", metric_name: key.toLowerCase(), metric_value: null, created_at: "", details: { key }, ...extra,
});

describe("research", () => {
  it("keeps the latest insight per question", () => {
    const out = latestPerQuestion([ins(1, "A"), ins(3, "A"), ins(2, "B")]);
    expect(out.map((i) => i.id)).toEqual([3, 2]);
    expect(insightKey(ins(5, "X", { category: "EDGE_STUDY" }))).toBe("EDGE_STUDY");
    expect(insightTitle(ins(6, "GROSS_CONSUMED_BY_COSTS"))).toBe("Chi phí ăn mòn lời gộp");
  });
  it("finds promising experiments without counting validated or unfinished ones", () => {
    const e = (id: number, verdict: string | null, reasons: ExperimentRow["reasons"]): ExperimentRow => ({
      id, proposal_id: null, spec: null, description: "", baseline_version: 4, candidate_version: 5, status: "COMPLETED", verdict, reasons,
    });
    const beats = [{ criterion: "paired weekly R vs baseline, lower bound", pass: true }, { criterion: "candidate net R", pass: false }];
    const list = [e(1, "REJECTED", [{ criterion: "candidate net R", pass: false }]), e(2, "REJECTED", beats), e(3, "VALIDATED", beats), e(4, null, beats)];
    expect(promising(list).map((x) => x.id)).toEqual([2]);
  });
});
