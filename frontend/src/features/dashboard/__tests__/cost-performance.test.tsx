import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CostOverviewPanel,
  PerformanceOverviewPanel,
  SymbolComparisonPanel,
  formatBps,
  formatRatio,
} from "../components/cost-performance";
import { KpiRow } from "../components/kpi-row";
import type { AnalyticsOverview, DashboardData } from "@/types";

const EMPTY_SYMBOL = {
  closed_trades: 0, gross_pnl: null, net_pnl: null, total_costs: null,
  avg_slippage_bps: null, win_rate_pct: null, profit_factor: null,
};

function overview(over: Partial<AnalyticsOverview> = {}): AnalyticsOverview {
  return {
    timezone: "UTC",
    period: { start: null, end: null },
    filters: { symbol: null, strategy_version: null, timeframe: null },
    costs: {
      total_fees: 4, spread_cost: 1, slippage_cost: 0.5, market_impact_estimate: 0,
      total_costs: 5.6, avg_cost_per_trade: 1.8667, avg_slippage_bps: 2.5,
      costs_pct_of_gross: null, cost_breakdown_trades: 2, fees_only_trades: 1,
    },
    performance: {
      closed_trades: 3, wins: 1, losses: 2, win_rate_pct: 33.33, gross_pnl: -4.4,
      net_pnl: -10, net_return_pct: -0.099, starting_equity: 10100, profit_factor: 0.8571,
      profit_factor_undefined_reason: null, expectancy_quote: -3.3333, expectancy_r: -0.0667,
      max_drawdown_pct: 0.689, max_drawdown_basis: "CLOSED_TRADE_EQUITY",
    },
    by_symbol: {
      BTCUSDT: { closed_trades: 3, gross_pnl: -4.4, net_pnl: -10, total_costs: 5.6,
                 avg_slippage_bps: 2.5, win_rate_pct: 33.33, profit_factor: 0.8571 },
      ETHUSDT: EMPTY_SYMBOL, SOLUSDT: EMPTY_SYMBOL, BNBUSDT: EMPTY_SYMBOL,
    },
    open_positions_excluded: 1,
    conventions: "",
    ...over,
  };
}

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("formatters for unavailable values", () => {
  it("renders null as -- and keeps real zeros", () => {
    expect(formatBps(null)).toBe("--");
    expect(formatBps(0)).toBe("0.00 bps");
    expect(formatRatio(undefined)).toBe("--");
    expect(formatRatio(0)).toBe("0.00");
  });
});

describe("CostOverviewPanel", () => {
  it("shows every cost component and flags fees-only trades", () => {
    const t = text(renderToStaticMarkup(<CostOverviewPanel data={overview()} loading={false} />));
    for (const label of ["Total Fees", "Spread", "Slippage", "Est. Market Impact",
                         "Total Trading Costs", "Avg Cost / Trade"]) {
      expect(t).toContain(label);
    }
    expect(t).toContain("$5.60");
    expect(t).toContain("$0.00");            // impact computed as zero is shown as zero
    expect(t).toContain("2.50 bps");
    expect(t).toContain("1 of 3 trades predate the cost engine");
  });

  it("says unavailable, not zero, without closed trades", () => {
    const o = overview({
      costs: { ...overview().costs, total_fees: null, spread_cost: null, slippage_cost: null,
               market_impact_estimate: null, total_costs: null, avg_cost_per_trade: null,
               avg_slippage_bps: null, cost_breakdown_trades: 0, fees_only_trades: 0 },
      performance: { ...overview().performance, closed_trades: 0 },
    });
    const t = text(renderToStaticMarkup(<CostOverviewPanel data={o} loading={false} />));
    expect(t).not.toContain("$0.00");
    expect(t).toContain("unavailable, not zero");
  });
});

describe("PerformanceOverviewPanel", () => {
  it("renders the backend percentage as-is (no x100) and all required metrics", () => {
    const t = text(renderToStaticMarkup(<PerformanceOverviewPanel data={overview()} loading={false} />));
    expect(t).toContain("33.3%");
    expect(t).not.toContain("3333");
    for (const label of ["Gross PnL", "Net PnL", "Net Return", "Profit Factor", "Win Rate",
                         "Expectancy", "Max Drawdown"]) {
      expect(t).toContain(label);
    }
    expect(t).toContain("-$10.00");
    expect(t).toContain("0.86");
    expect(t).toContain("1 open position(s) not included");
  });

  it("explains an undefined profit factor", () => {
    const o = overview({ performance: { ...overview().performance, profit_factor: null,
                                        profit_factor_undefined_reason: "NO_LOSING_TRADES" } });
    const t = text(renderToStaticMarkup(<PerformanceOverviewPanel data={o} loading={false} />));
    expect(t).toContain("undefined: no losing trades");
  });
});

describe("SymbolComparisonPanel", () => {
  it("lists the four symbols and shows -- for symbols without closed trades", () => {
    const t = text(renderToStaticMarkup(<SymbolComparisonPanel data={overview()} loading={false} />));
    for (const s of ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]) expect(t).toContain(s);
    expect(t).toMatch(/ETHUSDT 0 -- -- -- --/);
  });
});

describe("KpiRow", () => {
  const base: DashboardData = {
    equity: 9990, cash: 9000, unrealized_pnl: 0, realized_pnl: -10, open_positions: 1,
    total_trades: 3, win_count: 1, loss_count: 2, win_rate: 55.5, max_drawdown_pct: 0.1,
    historical_max_drawdown_pct: 0.7, peak_equity: 10100, aggregate_risk_usdt: 50,
    snapshot_at: "2026-12-21T00:00:00Z", source: "PORTFOLIO_SNAPSHOT",
  };

  it("shows win rate as a percentage without multiplying and no fake sparkline", () => {
    const html = renderToStaticMarkup(<KpiRow data={base} loading={false} />);
    expect(text(html)).toContain("55.5%");
    expect(html).not.toContain("<polyline");
  });

  it("renders unavailable portfolio values as --", () => {
    const html = renderToStaticMarkup(
      <KpiRow
        data={{ ...base, equity: null, realized_pnl: null, win_rate: null, win_count: null,
                loss_count: null, source: "UNAVAILABLE" }}
        loading={false}
      />,
    );
    const t = text(html);
    expect(t).not.toContain("$10,000");
    expect(t).toContain("no snapshot yet");
    expect((t.match(/--/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
