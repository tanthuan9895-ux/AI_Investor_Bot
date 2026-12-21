"""Apply the Trading Cost Engine to backtest trade paths (pure, no I/O).

The backtester first produces *paths*: entry/exit decisions on reference prices (bar close,
stop/target trigger level, or the bar open when price gapped through a level). Paths never
depend on costs, so every scenario — including NO_COSTS — prices exactly the same trades and
the with/without-cost comparison isolates the effect of costs.

Historical order books are not available, so each leg is priced with book=None: the
reference price stands in for the mid (ASSUMED), spread and slippage come from the
scenario's fallback bps (ASSUMED), impact from the square-root model on 1h candles that had
closed before the fill (ESTIMATED), fees from the fee schedule in force at the fill time.

SHORT paths are simulated as 1x USD-M perpetual positions: perp fee schedule, plus funding
from the stored public funding history (app.costs.funding). Funding is a carry cash flow,
not a trading cost: it is never scaled by cost stresses and is applied identically in every
scenario (NO_COSTS included), so the with/without-cost comparison still isolates costs.
Per trade: net = gross - (fees + spread + slippage + impact) + funding.
"""

import bisect
import math
import statistics
from dataclasses import dataclass, field, replace
from datetime import datetime
from decimal import Decimal
from typing import Callable

from app.costs import engine as E
from app.costs.funding import FundingSeries, settle

ZERO = Decimal(0)
NO_COSTS = "NO_COSTS"


@dataclass(frozen=True)
class TradePath:
    direction: str                 # LONG / SHORT
    entry_time: datetime           # decision time (close of the signal bar)
    entry_ref: Decimal
    stop: Decimal
    target: Decimal
    exit_time: datetime            # open time of the exit bar, or close of the last bar
    exit_ref: Decimal
    exit_reason: str               # SL / TP / SL_GAP / TP_GAP / END_OF_DATA
    marks: tuple = ()              # (close_time, close) of bars fully held, for MTM drawdown


@dataclass(frozen=True)
class Scenario:
    name: str
    assumptions: E.Assumptions
    fee_terms_at: Callable[[datetime], E.FeeTerms]               # SPOT (LONG trades)
    refs: dict = field(default_factory=dict)   # assumption_set_id, params_hash, ...
    perp_fee_terms_at: Callable[[datetime], E.FeeTerms] | None = None   # USDM_PERP (SHORT)

    def fees_for(self, direction: str):
        if direction == "SHORT" and self.perp_fee_terms_at is not None:
            return self.perp_fee_terms_at
        return self.fee_terms_at


def no_cost_scenario() -> Scenario:
    zero_fees = E.FeeTerms(ZERO, ZERO, ZERO, confirmed=True)
    a = E.Assumptions(scenario=NO_COSTS, spread_multiplier=ZERO, slippage_multiplier=ZERO,
                      impact_k=ZERO, fallback_half_spread_bps=ZERO, fallback_slippage_bps=ZERO)
    return Scenario(NO_COSTS, a, lambda t: zero_fees, perp_fee_terms_at=lambda t: zero_fees)


def stressed(base: Scenario, *, name: str, fee_multiplier=None, slippage_bps=None,
             extra_slippage_bps=None, cost_scale=None) -> Scenario:
    """Copy of `base` with scaled fees, a different per-side slippage (bps), or every cost
    component (fees, spread, slippage, impact) scaled by `cost_scale`."""
    a = base.assumptions
    if cost_scale is not None:
        lam = Decimal(str(cost_scale))
        a = replace(a, fallback_half_spread_bps=a.fallback_half_spread_bps * lam,
                    fallback_slippage_bps=a.fallback_slippage_bps * lam,
                    spread_multiplier=a.spread_multiplier * lam,
                    slippage_multiplier=a.slippage_multiplier * lam,
                    impact_k=a.impact_k * lam)
        fee_multiplier = cost_scale if fee_multiplier is None else fee_multiplier * cost_scale
    if slippage_bps is not None:
        a = replace(a, fallback_slippage_bps=Decimal(str(slippage_bps)))
    if extra_slippage_bps is not None:
        a = replace(a, fallback_slippage_bps=a.fallback_slippage_bps + Decimal(str(extra_slippage_bps)))
    fee_at, perp_at = base.fee_terms_at, base.perp_fee_terms_at
    if fee_multiplier is not None:
        m = Decimal(str(fee_multiplier))
        fee_at = _scaled_fees(base.fee_terms_at, m)
        perp_at = _scaled_fees(perp_at, m) if perp_at is not None else None
    return Scenario(name, replace(a, scenario=name), fee_at, dict(base.refs), perp_at)


def _scaled_fees(fee_terms_at, m: Decimal):
    def at(t):
        f = fee_terms_at(t)
        return replace(f, maker_rate=f.maker_rate * m, taker_rate=f.taker_rate * m)
    return at


class CandleStats:
    """sigma / average quote volume from 1h candles that had CLOSED by a given time."""

    def __init__(self, candles, timeframe: str = "1h", lookback: int = 20):
        rows = sorted(candles, key=lambda c: c.close_time)
        self.close_times = [c.close_time for c in rows]
        self.closes = [float(c.close) for c in rows]
        self.vols = [float(c.quote_volume) for c in rows]
        self.timeframe = timeframe
        self.lookback = lookback

    def at(self, t: datetime) -> E.MarketStats:
        end = bisect.bisect_right(self.close_times, t)          # bars with close_time <= t
        start = max(0, end - self.lookback - 1)
        closes, vols = self.closes[start:end], self.vols[start + 1:end]
        if len(closes) < 3:
            return E.MarketStats(self.timeframe, None, None, max(0, len(closes) - 1))
        rets = [math.log(b / a) for a, b in zip(closes, closes[1:])]
        avg = sum(vols) / len(vols)
        return E.MarketStats(self.timeframe, Decimal(repr(statistics.stdev(rets))),
                             Decimal(repr(avg)) if avg > 0 else None, len(rets))

    def close_at(self, t: datetime) -> Decimal | None:
        """Close of the last bar closed at/before t (funding mark-price fallback)."""
        i = bisect.bisect_right(self.close_times, t) - 1
        return Decimal(repr(self.closes[i])) if i >= 0 else None


def _d(x) -> Decimal:
    return x if isinstance(x, Decimal) else Decimal(repr(float(x)))


def apply_costs(paths, scenario: Scenario, *, initial_equity, risk_pct, symbol: str,
                stats: CandleStats | None = None, funding: FundingSeries | None = None,
                max_position_pct=None) -> dict:
    """Size, price and account every path under one scenario (one position at a time).

    SHORT paths pay/receive funding from `funding`; without data covering the holding
    period the trade is flagged FUNDING_DATA_INCOMPLETE (funding counted as 0 for the
    missing part) and counted in metrics["funding_incomplete_trades"].

    With max_position_pct the notional is capped at that share of equity (same rule as
    app.strategy.rules.cap_quantity); planned risk is then the capped quantity's risk.
    """
    equity0 = _d(initial_equity)
    risk_frac = _d(risk_pct) / 100
    equity = equity0
    peak = equity0
    max_dd = ZERO
    trades = []

    def mark(value):
        nonlocal peak, max_dd
        peak = max(peak, value)
        if peak > 0:
            max_dd = max(max_dd, (peak - value) / peak * 100)

    for i, p in enumerate(paths):
        risk_per_unit = abs(p.entry_ref - p.stop)
        if risk_per_unit <= 0 or equity <= 0:
            continue
        planned_risk = equity * risk_frac
        qty = planned_risk / risk_per_unit
        if max_position_pct is not None and p.entry_ref > 0:
            cap_qty = equity * _d(max_position_pct) / 100 / p.entry_ref
            if cap_qty < qty:
                qty = cap_qty
                planned_risk = qty * risk_per_unit
        s = 1 if p.direction == "LONG" else -1
        entry_side, exit_side = ("BUY", "SELL") if s == 1 else ("SELL", "BUY")
        a = scenario.assumptions
        fees_at = scenario.fees_for(p.direction)
        entry = E.price_leg(symbol=symbol, side=entry_side, quantity=qty,
                            fees=fees_at(p.entry_time), assumptions=a,
                            reference_mid=p.entry_ref,
                            stats=stats.at(p.entry_time) if stats else None)
        # MTM while held: sunk entry costs + move of the reference price
        for _t, close in p.marks:
            mark(equity - entry.total_cost_quote + s * (_d(close) - p.entry_ref) * entry.filled_qty)
        exit_ = E.price_leg(symbol=symbol, side=exit_side, quantity=entry.filled_qty,
                            fees=fees_at(p.exit_time), assumptions=a,
                            reference_mid=p.exit_ref,
                            stats=stats.at(p.exit_time) if stats else None)
        rt = E.round_trip(entry, exit_)
        fund = None
        if p.direction == "SHORT":
            fund = settle(funding, direction="SHORT", quantity=entry.filled_qty,
                          entry_time=p.entry_time, exit_time=p.exit_time,
                          mark_fallback=stats.close_at if stats else None)
        funding_pnl = fund.amount if fund else ZERO
        net = rt.net_pnl + funding_pnl
        equity += net
        mark(equity)
        trades.append({
            "index": i, "path": p, "entry_leg": entry, "exit_leg": exit_, "rt": rt,
            "funding": fund, "funding_pnl": funding_pnl, "net_pnl": net,
            "planned_risk": planned_risk, "r_multiple": net / planned_risk,
            "equity_after": equity,
        })

    return {"scenario": scenario.name, "trades": trades,
            "metrics": summarize(trades, equity0, equity, max_dd)}


def summarize(trades, equity0: Decimal, final_equity: Decimal, max_dd: Decimal) -> dict:
    n = len(trades)
    rts = [t["rt"] for t in trades]
    tot = lambda attr: sum((getattr(r, attr) for r in rts), ZERO)  # noqa: E731
    gross, fees, spread = tot("gross_pnl"), tot("fees"), tot("spread")
    slippage, impact = tot("slippage"), tot("impact")
    total_cost = fees + spread + slippage + impact
    funding = sum((t.get("funding_pnl", ZERO) for t in trades), ZERO)
    net = final_equity - equity0
    nets = [t.get("net_pnl", t["rt"].net_pnl) for t in trades]
    wins = [x for x in nets if x > 0]
    losses = [x for x in nets if x <= 0]
    gp, gl = sum(wins, ZERO), -sum(losses, ZERO)
    entry_notional = sum((r.entry_notional for r in rts), ZERO)
    f = lambda x, k=6: None if x is None else round(float(x), k)  # noqa: E731
    pf = None if gl == 0 else gp / gl
    return {
        "total_trades": n,
        "win_count": len(wins),
        "loss_count": len(losses),
        "gross_pnl": f(gross),
        "fees": f(fees),
        "spread_cost": f(spread),
        "slippage_cost": f(slippage),
        "market_impact_estimate": f(impact),
        "total_cost": f(total_cost),
        "funding_pnl": f(funding),
        "short_trades": sum(1 for t in trades if t["path"].direction == "SHORT"),
        "funding_events": sum(t["funding"].events for t in trades if t.get("funding")),
        "funding_assumed_marks": sum(t["funding"].assumed_marks for t in trades if t.get("funding")),
        "funding_incomplete_trades": sum(1 for t in trades
                                         if t.get("funding") and not t["funding"].complete),
        "net_pnl": f(net),
        "net_return_pct": f(net / equity0 * 100),
        "profit_factor": f(pf, 4),
        "profit_factor_undefined_reason": ("no losing trades" if n and gl == 0 else
                                           "no trades" if not n else None),
        "win_rate_pct": f(Decimal(len(wins)) / n * 100, 2) if n else None,
        "expectancy_quote": f(net / n) if n else None,
        "expectancy_r": f(sum((t["r_multiple"] for t in trades), ZERO) / n, 4) if n else None,
        "max_drawdown_pct": f(max_dd, 4),
        "avg_round_trip_cost_bps": f(total_cost / entry_notional * 10000, 4) if entry_notional else None,
        "costs_pct_of_gross": f(total_cost / gross * 100, 2) if gross > 0 else None,
        "final_equity": f(final_equity, 2),
    }


def trade_log(result: dict) -> list[dict]:
    out = []
    for t in result["trades"]:
        p, rt = t["path"], t["rt"]
        out.append({
            "entry_time": p.entry_time.isoformat(), "exit_time": p.exit_time.isoformat(),
            "direction": p.direction, "exit_reason": p.exit_reason,
            "entry_ref": E.fmt(p.entry_ref), "exit_ref": E.fmt(p.exit_ref),
            "entry_price": E.fmt(t["entry_leg"].simulated_price),
            "exit_price": E.fmt(t["exit_leg"].simulated_price),
            "quantity": E.fmt(rt.quantity),
            "gross_pnl": E.fmt(rt.gross_pnl, 6), "fees": E.fmt(rt.fees, 6),
            "spread": E.fmt(rt.spread, 6), "slippage": E.fmt(rt.slippage, 6),
            "impact": E.fmt(rt.impact, 6),
            "funding": E.fmt(t.get("funding_pnl", ZERO), 6),
            "net_pnl": E.fmt(t.get("net_pnl", rt.net_pnl), 6),
            "market": "USDM_PERP" if p.direction == "SHORT" else "SPOT",
            "warnings": (list(t["funding"].warnings) if t.get("funding") else []),
            "r_multiple": E.fmt(t["r_multiple"], 4),
        })
    return out


# ── Sensitivity ──────────────────────────────────────────

FEE_MULTIPLIERS = (0, 0.5, 1, 1.5, 2, 3)
SLIPPAGE_BPS = (0, 2, 5, 10, 20, 50)


def sensitivity(paths, base: Scenario, **kw) -> dict:
    """Fee and slippage sweeps around `base`, plus the cost level where the edge is lost."""
    def row(sc, **label):
        m = apply_costs(paths, sc, **kw)["metrics"]
        return label | {k: m[k] for k in ("net_pnl", "net_return_pct", "profit_factor",
                                          "win_rate_pct", "expectancy_r", "total_cost")}

    fee_sweep = [row(stressed(base, name=f"fee_x{m}", fee_multiplier=m), fee_multiplier=m)
                 for m in FEE_MULTIPLIERS]
    slip_sweep = [row(stressed(base, name=f"slip_{b}", slippage_bps=b), slippage_bps_per_side=b)
                  for b in SLIPPAGE_BPS]
    return {"base_scenario": base.name, "fee_sweep": fee_sweep, "slippage_sweep": slip_sweep,
            "break_even": break_even(paths, base, **kw)}


def break_even(paths, base: Scenario, *, tol: float = 1e-4, max_scale: float = 1024, **kw) -> dict:
    """Cost level at which the edge is lost.

    Every cost component of `base` is scaled by lambda (lambda = 0: no costs, 1: base
    scenario). Net PnL is monotonically decreasing in lambda, so bisection finds lambda*
    where net PnL = 0 — which is also where profit factor crosses 1 (net > 0 <=> PF > 1).
    Reported as lambda* and as the average round-trip cost in bps at lambda*.
    """
    def run(lam):
        return apply_costs(paths, stressed(base, name="be", cost_scale=lam), **kw)["metrics"]

    base_m = run(1)
    if not base_m["total_trades"]:
        return {"status": "NO_TRADES"}
    out = {"method": "all costs scaled by lambda (fees, spread, slippage, impact)",
           "base_round_trip_cost_bps": base_m["avg_round_trip_cost_bps"]}
    zero_m = run(0)
    if zero_m["net_pnl"] <= 0:
        return out | {"status": "NO_GROSS_EDGE", "gross_pnl_without_costs": zero_m["net_pnl"],
                      "note": "strategy loses money even with zero costs"}
    if base_m["net_pnl"] > 0:
        status, lo, hi = "EDGE_SURVIVES_BASE_COSTS", 1.0, 2.0
        while run(hi)["net_pnl"] > 0:
            lo, hi = hi, hi * 2
            if hi > max_scale:
                return out | {"status": status, "cost_scale": None,
                              "note": f"edge survives {max_scale}x base costs"}
    else:
        status, lo, hi = "EDGE_LOST_AT_BASE_COSTS", 0.0, 1.0
    while hi - lo > tol:
        mid = (lo + hi) / 2
        if run(mid)["net_pnl"] > 0:
            lo = mid
        else:
            hi = mid
    lam = round((lo + hi) / 2, 6)
    m = run(lam)
    return out | {
        "status": status,
        "cost_scale": lam,
        "break_even_round_trip_cost_bps": m["avg_round_trip_cost_bps"],
        "taker_fee_rate_at_break_even": float(base.fee_terms_at(paths[0].entry_time).taker_rate) * lam,
        "taker_fee_rate_note": "spot taker rate x lambda; SHORT legs use the perp rate x lambda",
    }
