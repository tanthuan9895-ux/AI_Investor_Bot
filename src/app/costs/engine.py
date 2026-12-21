"""Trading Cost Engine — pure functions (no I/O). See docs/architecture/TRADING_COST_ENGINE.md.

Decomposition of one order leg (s = +1 BUY, -1 SELL), on disjoint price segments:

    mid M --spread--> touch T --slippage--> book VWAP --impact--> simulated price P

    spread   = s * (T - M) * Qf        * spread_multiplier
    slippage = s * (VWAP - T) * Qf     * slippage_multiplier
    impact   = max(0, k*sigma*sqrt(N/V)*N - slippage)   (only the part the book walk
                                                          does not already explain)
    P        = M + s * (spread + slippage + impact) / Qf
    fee      = fee_rate * P * Qf

All arithmetic is Decimal. Missing data is never invented: it produces warnings and
ASSUMED/UNAVAILABLE provenance instead.
"""

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

ZERO = Decimal(0)
ONE = Decimal(1)
BPS = Decimal(10000)

# Provenance tags
CONFIGURED = "CONFIGURED"
OBSERVED = "OBSERVED"
DERIVED = "DERIVED_FROM_OBSERVED"
ESTIMATED = "ESTIMATED"
ASSUMED = "ASSUMED"
NOT_APPLIED = "NOT_APPLIED"
UNAVAILABLE = "UNAVAILABLE"

# Warnings
NO_ORDER_BOOK = "NO_ORDER_BOOK"
STALE_SNAPSHOT = "STALE_SNAPSHOT"
INSUFFICIENT_DEPTH = "INSUFFICIENT_DEPTH"
FEE_SCHEDULE_UNCONFIRMED = "FEE_SCHEDULE_UNCONFIRMED"
NO_VOLUME_DATA = "NO_VOLUME_DATA"
ASSUMED_FULL_FILL = "ASSUMED_FULL_FILL"
LIMIT_NOT_REACHED = "LIMIT_NOT_REACHED"

SIDES = {"BUY": 1, "SELL": -1}


def D(value) -> Decimal:
    """Exact Decimal from str/int/Decimal; floats go through repr to avoid binary noise."""
    if isinstance(value, Decimal):
        return value
    if isinstance(value, float):
        return Decimal(repr(value))
    return Decimal(value)


def fmt(x: Decimal | None, places: int = 8) -> str | None:
    """Fixed-point string for APIs: no exponent, no "-0" from 1e-24 division noise."""
    if x is None:
        return None
    r = round(x, places)
    return "0" if r == 0 else format(r.normalize(), "f")


# ── Inputs ───────────────────────────────────────────────


@dataclass(frozen=True)
class OrderBook:
    """Observed order book. Levels are (price, qty), best first."""
    bids: tuple[tuple[Decimal, Decimal], ...]
    asks: tuple[tuple[Decimal, Decimal], ...]
    observed_at: datetime | None = None
    snapshot_id: int | None = None

    @property
    def best_bid(self) -> Decimal:
        return self.bids[0][0]

    @property
    def best_ask(self) -> Decimal:
        return self.asks[0][0]

    @property
    def mid(self) -> Decimal:
        return (self.best_bid + self.best_ask) / 2

    @property
    def spread_bps(self) -> Decimal:
        return (self.best_ask - self.best_bid) / self.mid * BPS

    def recentred(self, new_mid) -> "OrderBook":
        """Same relative shape (spread/depth in bps and base qty) around a different mid.

        Used to price a hypothetical exit at a target price: the shape is OBSERVED today,
        the level is ASSUMED.
        """
        r = D(new_mid) / self.mid
        return OrderBook(tuple((p * r, q) for p, q in self.bids),
                         tuple((p * r, q) for p, q in self.asks),
                         self.observed_at, self.snapshot_id)

    @classmethod
    def from_levels(cls, bids, asks, observed_at=None, snapshot_id=None) -> "OrderBook":
        b = tuple((D(p), D(q)) for p, q in bids if D(q) > 0)
        a = tuple((D(p), D(q)) for p, q in asks if D(q) > 0)
        if not b or not a:
            raise ValueError("order book needs at least one bid and one ask level")
        return cls(tuple(sorted(b, key=lambda x: -x[0])), tuple(sorted(a, key=lambda x: x[0])),
                   observed_at, snapshot_id)


@dataclass(frozen=True)
class FeeTerms:
    maker_rate: Decimal
    taker_rate: Decimal
    bnb_discount_rate: Decimal = ZERO
    confirmed: bool = False
    schedule_id: int | None = None


@dataclass(frozen=True)
class Assumptions:
    scenario: str
    pay_fees_in_bnb: bool = False
    spread_multiplier: Decimal = ONE
    slippage_multiplier: Decimal = ONE
    impact_k: Decimal = ZERO
    fallback_half_spread_bps: Decimal = ONE
    fallback_slippage_bps: Decimal = Decimal(2)
    max_snapshot_age_seconds: int = 600
    assumption_set_id: int | None = None


@dataclass(frozen=True)
class MarketStats:
    """Per-bar volatility (std of log returns, fraction) and average quote volume per bar."""
    timeframe: str
    sigma_bar: Decimal | None
    avg_quote_volume_bar: Decimal | None
    bars: int = 0


# ── Output ───────────────────────────────────────────────


@dataclass
class LegCost:
    symbol: str
    side: str
    order_type: str
    liquidity: str
    quantity: Decimal
    filled_qty: Decimal
    unfilled_qty: Decimal
    mid: Decimal
    touch: Decimal
    vwap: Decimal
    simulated_price: Decimal
    notional: Decimal
    fee_rate: Decimal
    fee_asset: str
    fee_amount_asset: Decimal | None
    fee_quote: Decimal
    spread_quote: Decimal
    slippage_quote: Decimal
    impact_quote: Decimal
    impact_model_quote: Decimal | None
    provenance: dict = field(default_factory=dict)
    warnings: list = field(default_factory=list)
    refs: dict = field(default_factory=dict)

    @property
    def execution_cost_quote(self) -> Decimal:
        """Non-fee costs: spread + slippage + impact."""
        return self.spread_quote + self.slippage_quote + self.impact_quote

    @property
    def total_cost_quote(self) -> Decimal:
        return self.fee_quote + self.execution_cost_quote

    def to_dict(self, places: int = 8) -> dict:
        def q(x):
            return fmt(x, places)

        return {
            "symbol": self.symbol, "side": self.side, "order_type": self.order_type,
            "liquidity": self.liquidity, "quantity": q(self.quantity),
            "filled_qty": q(self.filled_qty), "unfilled_qty": q(self.unfilled_qty),
            "mid": q(self.mid), "touch": q(self.touch), "vwap": q(self.vwap),
            "simulated_price": q(self.simulated_price), "notional": q(self.notional),
            "fee": {"rate": q(self.fee_rate), "asset": self.fee_asset,
                    "amount_asset": q(self.fee_amount_asset), "quote": q(self.fee_quote)},
            "spread_quote": q(self.spread_quote), "slippage_quote": q(self.slippage_quote),
            "impact_quote": q(self.impact_quote), "impact_model_quote": q(self.impact_model_quote),
            "execution_cost_quote": q(self.execution_cost_quote),
            "total_cost_quote": q(self.total_cost_quote),
            "total_cost_bps": q(self.total_cost_quote / self.notional * BPS) if self.notional else None,
            "provenance": self.provenance, "warnings": self.warnings, "refs": self.refs,
        }


# ── Building blocks ──────────────────────────────────────


def split_symbol(symbol: str) -> tuple[str, str]:
    for quote in ("USDT", "USDC", "FDUSD", "BUSD", "BTC", "ETH", "BNB"):
        if symbol.endswith(quote) and len(symbol) > len(quote):
            return symbol[: -len(quote)], quote
    raise ValueError(f"cannot split symbol {symbol!r}")


def walk_book(levels, quantity: Decimal, side: str, limit_price: Decimal | None = None):
    """Consume levels best-first. Returns (filled_qty, vwap or None, fills).

    For a BUY, levels above limit_price are not taken; for a SELL, levels below it.
    """
    remaining = quantity
    cost = ZERO
    fills = []
    for price, qty in levels:
        if remaining <= 0:
            break
        if limit_price is not None and (
            (side == "BUY" and price > limit_price) or (side == "SELL" and price < limit_price)
        ):
            break
        take = min(qty, remaining)
        cost += take * price
        remaining -= take
        fills.append((price, take))
    filled = quantity - remaining
    if filled == 0:
        return filled, None, fills
    vwap = fills[0][0] if len(fills) == 1 else cost / filled  # exact when one level
    return filled, vwap, fills


def effective_fee_rate(fees: FeeTerms, liquidity: str, pay_in_bnb: bool) -> Decimal:
    rate = fees.maker_rate if liquidity == "MAKER" else fees.taker_rate
    return rate * (ONE - fees.bnb_discount_rate) if pay_in_bnb else rate


def impact_model_quote(notional: Decimal, stats: MarketStats | None, k: Decimal) -> Decimal | None:
    """Square-root law: k * sigma_bar * sqrt(N / V_bar) * N. None if inputs are missing."""
    if stats is None or stats.sigma_bar is None or not stats.avg_quote_volume_bar:
        return None
    return k * stats.sigma_bar * (notional / stats.avg_quote_volume_bar).sqrt() * notional


# ── Main entry point ─────────────────────────────────────


def price_leg(
    *,
    symbol: str,
    side: str,
    quantity,
    fees: FeeTerms,
    assumptions: Assumptions,
    book: OrderBook | None = None,
    reference_mid=None,
    order_type: str = "MARKET",
    limit_price=None,
    stats: MarketStats | None = None,
    now: datetime | None = None,
    bnb_price=None,
) -> LegCost:
    """Price one order leg. Needs either an observed `book` or a `reference_mid` fallback."""
    side = side.upper()
    order_type = order_type.upper()
    if side not in SIDES:
        raise ValueError("side must be BUY or SELL")
    if order_type not in ("MARKET", "LIMIT"):
        raise ValueError("order_type must be MARKET or LIMIT")
    qty = D(quantity)
    if qty <= 0:
        raise ValueError("quantity must be positive")
    if order_type == "LIMIT" and limit_price is None:
        raise ValueError("limit_price is required for LIMIT orders")
    limit = D(limit_price) if limit_price is not None else None
    s = SIDES[side]
    base, quote = split_symbol(symbol)
    warnings: list[str] = []
    prov: dict[str, str] = {"fee": CONFIGURED}
    if not fees.confirmed:
        warnings.append(FEE_SCHEDULE_UNCONFIRMED)

    # ── Reference prices ──
    if book is not None:
        mid = book.mid
        touch = book.best_ask if side == "BUY" else book.best_bid
        prov["mid"] = OBSERVED
        if now and book.observed_at and (now - book.observed_at).total_seconds() > assumptions.max_snapshot_age_seconds:
            warnings.append(STALE_SNAPSHOT)
    else:
        if reference_mid is None:
            raise ValueError("either an order book or a reference_mid is required")
        mid = D(reference_mid)
        touch = mid + s * mid * assumptions.fallback_half_spread_bps / BPS
        prov["mid"] = ASSUMED
        warnings.append(NO_ORDER_BOOK)

    # ── Execution path ──
    passive = order_type == "LIMIT" and (
        (side == "BUY" and limit < touch) or (side == "SELL" and limit > touch)
    )
    impact_model = None
    if passive:
        liquidity = "MAKER"
        filled, vwap = qty, limit
        spread = s * (limit - mid) * filled  # may be negative: improvement vs mid
        slippage = impact = ZERO
        prov.update(spread=DERIVED if book is not None else ASSUMED, slippage=NOT_APPLIED,
                    impact=NOT_APPLIED)
        warnings.append(ASSUMED_FULL_FILL)
    else:
        liquidity = "TAKER"
        if book is not None:
            levels = book.asks if side == "BUY" else book.bids
            filled, vwap, _ = walk_book(levels, qty, side, limit)
            if filled == 0:
                warnings.append(LIMIT_NOT_REACHED if limit is not None else INSUFFICIENT_DEPTH)
                vwap = touch
            elif filled < qty:
                warnings.append(LIMIT_NOT_REACHED if limit is not None else INSUFFICIENT_DEPTH)
            spread = s * (touch - mid) * filled * assumptions.spread_multiplier
            slippage = s * (vwap - touch) * filled * assumptions.slippage_multiplier
            prov.update(spread=DERIVED, slippage=DERIVED)
        else:
            filled = qty
            spread = s * (touch - mid) * filled
            slippage = mid * assumptions.fallback_slippage_bps / BPS * filled
            vwap = touch + s * slippage / filled
            prov.update(spread=ASSUMED, slippage=ASSUMED)

        # ── Impact beyond what the book walk already explains ──
        impact = ZERO
        if assumptions.impact_k == 0:
            prov["impact"] = NOT_APPLIED
        elif filled > 0:
            impact_model = impact_model_quote(filled * mid, stats, assumptions.impact_k)
            if impact_model is None:
                prov["impact"] = UNAVAILABLE
                warnings.append(NO_VOLUME_DATA)
            else:
                impact = max(ZERO, impact_model - slippage)
                prov["impact"] = ESTIMATED
        else:
            prov["impact"] = NOT_APPLIED

    # ── Simulated price & fees ──
    if filled > 0:
        simulated = mid + s * (spread + slippage + impact) / filled
    else:
        simulated = touch
    notional = simulated * filled
    rate = effective_fee_rate(fees, liquidity, assumptions.pay_fees_in_bnb)
    fee_quote = rate * notional
    if assumptions.pay_fees_in_bnb:
        fee_asset = "BNB"
        fee_amount = fee_quote / D(bnb_price) if bnb_price else None
    elif side == "BUY":
        fee_asset, fee_amount = base, rate * filled  # charged in the received base asset
    else:
        fee_asset, fee_amount = quote, fee_quote

    refs = {
        "snapshot_id": book.snapshot_id if book is not None else None,
        "snapshot_observed_at": book.observed_at.isoformat() if book is not None and book.observed_at else None,
        "assumption_set_id": assumptions.assumption_set_id,
        "scenario": assumptions.scenario,
        "fee_schedule_id": fees.schedule_id,
        "timeframe": stats.timeframe if stats else None,
    }
    return LegCost(
        symbol=symbol, side=side, order_type=order_type, liquidity=liquidity, quantity=qty,
        filled_qty=filled, unfilled_qty=qty - filled, mid=mid, touch=touch, vwap=vwap,
        simulated_price=simulated, notional=notional, fee_rate=rate, fee_asset=fee_asset,
        fee_amount_asset=fee_amount, fee_quote=fee_quote, spread_quote=spread,
        slippage_quote=slippage, impact_quote=impact, impact_model_quote=impact_model,
        provenance=prov, warnings=warnings, refs=refs,
    )


@dataclass
class RoundTrip:
    direction: str
    quantity: Decimal
    gross_pnl: Decimal
    fees: Decimal
    spread: Decimal
    slippage: Decimal
    impact: Decimal
    entry_notional: Decimal

    @property
    def total_costs(self) -> Decimal:
        return self.fees + self.spread + self.slippage + self.impact

    @property
    def net_pnl(self) -> Decimal:
        return self.gross_pnl - self.total_costs

    @property
    def net_return_pct(self) -> Decimal:
        return self.net_pnl / self.entry_notional * 100

    def to_dict(self, places: int = 8) -> dict:
        def r(x):
            return fmt(x, places)

        return {
            "direction": self.direction, "quantity": r(self.quantity),
            "gross_pnl": r(self.gross_pnl),
            "costs": {"fees": r(self.fees), "spread": r(self.spread), "slippage": r(self.slippage),
                      "market_impact": r(self.impact), "total": r(self.total_costs)},
            "net_pnl": r(self.net_pnl), "net_return_pct": r(self.net_return_pct),
            "entry_notional": r(self.entry_notional),
        }


def round_trip(entry: LegCost, exit_: LegCost) -> RoundTrip:
    """Gross PnL at mid prices, minus every cost on both legs = net PnL.

    LONG = BUY then SELL; SHORT = SELL then BUY. Both legs must have the same filled qty.
    """
    if {entry.side, exit_.side} != {"BUY", "SELL"}:
        raise ValueError("entry and exit must be opposite sides")
    if entry.filled_qty != exit_.filled_qty or entry.filled_qty <= 0:
        raise ValueError("round trip requires equal, positive filled quantities on both legs")
    q = entry.filled_qty
    direction = "LONG" if entry.side == "BUY" else "SHORT"
    gross = (exit_.mid - entry.mid) * q if direction == "LONG" else (entry.mid - exit_.mid) * q
    legs = (entry, exit_)
    return RoundTrip(
        direction=direction, quantity=q, gross_pnl=gross,
        fees=sum((leg.fee_quote for leg in legs), ZERO),
        spread=sum((leg.spread_quote for leg in legs), ZERO),
        slippage=sum((leg.slippage_quote for leg in legs), ZERO),
        impact=sum((leg.impact_quote for leg in legs), ZERO),
        entry_notional=entry.notional,
    )
