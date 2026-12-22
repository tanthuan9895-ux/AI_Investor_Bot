import { describe, expect, it } from "vitest";
import type { ReplayDetail } from "@/types/replay";
import { approvalStep, badgeStatus, reasonText, regimeLabel, setupText, verdictOf } from "../lib/describe";

const detail = (o: { status?: string; approval?: string; reason?: string | null; traded?: boolean } = {}): ReplayDetail => ({
  signal: {
    signal_uid: "s1", symbol: "BTCUSDT", direction: "LONG", status: o.status ?? "STRONG_PROPOSAL",
    created_at: "2026-12-22T00:00:00Z", strategy_version: 12,
    score: { total: 100, trend: 0, pullback: 0, momentum: 0, volume: 0, rr: 0 },
    trade_plan: { entry_price: 100, stop_loss: null, take_profit: null, position_size_usdt: 250, position_size_qty: 2.5, planned_rr: 0, risk_usdt: 250 },
    setup_description: null, trend_1d: "UP", trend_4h: null,
  },
  decision: { approval_status: o.approval ?? "AUTO_APPROVED", approved_by: null, approval_note: null, approved_at: null, rejection_reason: o.reason ?? null },
  feature_snapshot: null,
  candles_at_signal_time: [],
  execution: o.traded ? {
    trade_uid: "t1", status: "OPEN", actual_entry: 100.1, entry_slippage: 0.1, entry_fee: 0.25, entry_time: "2026-12-22T00:05:00Z",
    exit_price: null, exit_time: null, exit_reason: null, net_pnl: null, net_pnl_pct: null, realized_rr: null, total_fees: null, hold_duration_hours: null,
  } : null,
  outcome: null,
  subsequent_price_evolution: { _note: "", candles: [] },
  strategy_config: null,
});

describe("replay verdict", () => {
  it("says a traded signal became a paper trade", () => {
    expect(verdictOf(detail({ traded: true }))).toMatchObject({ traded: true, title: "Đã vào lệnh giả lập" });
  });

  it("explains a watchlist signal did not trade", () => {
    const v = verdictOf(detail({ status: "WATCHLIST", approval: "NOT_ACTIONABLE", reason: "Score class WATCHLIST is not approvable" }));
    expect(v.traded).toBe(false);
    expect(v.title).toBe("Không vào lệnh");
    expect(v.reason).toContain('"Theo dõi"');
  });

  it("uses the rejection reason for rejected proposals", () => {
    const v = verdictOf(detail({ approval: "REJECTED", reason: "Risk check failed: Max positions reached (3/3)" }));
    expect(v.reason).toBe("Bị từ chối: Kiểm tra rủi ro không đạt: Đã đủ số vị thế mở tối đa (3/3).");
  });

  it("marks pending signals as waiting", () => {
    expect(verdictOf(detail({ approval: "PENDING" })).title).toBe("Chưa vào lệnh");
    expect(approvalStep("PENDING").check).toBe("wait");
    expect(approvalStep("EXPIRED").check).toBe("fail");
  });
});

describe("replay labels", () => {
  it("translates known reasons and keeps unknown ones verbatim", () => {
    expect(reasonText("Insufficient virtual cash: position 300.50 > available 120.00")?.text).toBe("Không đủ tiền ảo: cần 300,50 USDT, chỉ còn 120,00 USDT");
    expect(reasonText("SHORT is not executable on Spot (allow_short=false)")?.translated).toBe(true);
    expect(reasonText("something new")).toEqual({ text: "something new", translated: false });
    expect(reasonText(null)).toBeNull();
  });

  it("translates the SMA trend setup", () => {
    const s = setupText("SMA50 trend: daily close 97000.5000 > SMA50 95000.2500; size 24.5% of equity (vol 48%/yr). No stop/target: exits on a daily close <= SMA50.");
    expect(s?.translated).toBe(true);
    expect(s?.text).toContain("Quy tắc SMA50");
    expect(s?.text).toContain("97.000,50");
  });

  it("labels regimes and score classes", () => {
    expect(regimeLabel("UPTREND_HIGH_VOL")).toBe("Xu hướng tăng, biến động mạnh");
    expect(regimeLabel(null)).toBe("—");
    expect(badgeStatus("REJECT")).toBe("REJECTED");
  });
});
