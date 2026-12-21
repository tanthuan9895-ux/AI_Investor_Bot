"""Trading Cost Engine — DB/network side: resolves fee schedules, assumption sets, observed
snapshots and candle statistics, then calls the pure engine. Not wired into backtests or
paper trading yet (Steps 3/4).
"""

import math
import statistics
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import structlog
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.collector.binance_client import BinanceClient
from app.collector.collector_service import SYMBOLS, TIMEFRAMES
from app.costs import engine as E
from app.costs.params import params_hash, to_assumptions
from app.database.models import (
    CostAssumptionSet,
    FeeSchedule,
    MarketSnapshot,
    OHLCVCandle,
    TradeCostRecord,
)

logger = structlog.get_logger()

SNAPSHOT_DEPTH = 50
SNAPSHOT_SOURCE = "binance_spot_public_depth"
TF_DELTA = {"1h": timedelta(hours=1), "4h": timedelta(hours=4), "1d": timedelta(days=1)}
CONTEXTS = ("ESTIMATE", "BACKTEST", "PAPER")

EXIT_PRICE_ASSUMED = "EXIT_PRICE_ASSUMED"
MID_FROM_CANDLE = "MID_FROM_LAST_CLOSED_CANDLE"


class CostConfigError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _check_symbol(symbol: str, timeframe: str | None = None) -> str:
    symbol = symbol.upper()
    if symbol not in SYMBOLS:
        raise CostConfigError("BAD_SYMBOL", f"symbol must be one of {SYMBOLS}")
    if timeframe is not None and timeframe not in TIMEFRAMES:
        raise CostConfigError("BAD_TIMEFRAME", f"timeframe must be one of {TIMEFRAMES}")
    return symbol


# ── Configuration lookups ────────────────────────────────


def resolve_fee_schedule(db: Session, symbol: str, at: datetime | None = None,
                         account_tier: str = "REGULAR") -> FeeSchedule:
    """Schedule in force at `at`: symbol-specific first, then the all-symbols default."""
    at = _utc(at)
    for sym_filter in (FeeSchedule.symbol == symbol, FeeSchedule.symbol.is_(None)):
        row = (
            db.query(FeeSchedule)
            .filter(sym_filter, FeeSchedule.account_tier == account_tier,
                    FeeSchedule.effective_from <= at,
                    or_(FeeSchedule.effective_to.is_(None), FeeSchedule.effective_to > at))
            .order_by(FeeSchedule.effective_from.desc())
            .first()
        )
        if row:
            return row
    raise CostConfigError("NO_FEE_SCHEDULE",
                          f"no {account_tier} fee schedule for {symbol} at {at.isoformat()}")


def fee_terms(row: FeeSchedule) -> E.FeeTerms:
    return E.FeeTerms(maker_rate=Decimal(row.maker_rate), taker_rate=Decimal(row.taker_rate),
                      bnb_discount_rate=Decimal(row.bnb_discount_rate),
                      confirmed=row.is_confirmed, schedule_id=row.id)


def verify_assumption_set(row: CostAssumptionSet) -> None:
    if params_hash(row.params) != row.params_hash:
        raise CostConfigError("ASSUMPTIONS_TAMPERED",
                              f"assumption set {row.name} v{row.version} params do not match their hash")


def resolve_assumption_set(db: Session, scenario: str = "NORMAL",
                           assumption_set_id: int | None = None) -> CostAssumptionSet:
    """A specific set by id (reproducing history), else the newest active one for scenario."""
    if assumption_set_id is not None:
        row = db.get(CostAssumptionSet, assumption_set_id)
    else:
        row = (db.query(CostAssumptionSet)
               .filter_by(scenario=scenario.upper(), is_active=True)
               .order_by(CostAssumptionSet.version.desc()).first())
    if row is None:
        raise CostConfigError("NO_ASSUMPTION_SET",
                              f"no assumption set for {assumption_set_id or scenario}")
    verify_assumption_set(row)
    return row


# ── Observed market data ─────────────────────────────────


def snapshot_from_depth(symbol: str, depth: dict, observed_at: datetime) -> MarketSnapshot:
    book = E.OrderBook.from_levels(depth["bids"], depth["asks"])
    bids = [[str(p), str(q)] for p, q in book.bids]
    asks = [[str(p), str(q)] for p, q in book.asks]
    return MarketSnapshot(
        symbol=symbol, observed_at=observed_at, source=SNAPSHOT_SOURCE,
        best_bid=book.best_bid, best_ask=book.best_ask,
        bid_qty=book.bids[0][1], ask_qty=book.asks[0][1], mid=book.mid,
        spread_bps=book.spread_bps, depth_limit=len(depth["bids"]),
        bids=bids, asks=asks, last_update_id=depth.get("lastUpdateId"),
    )


async def capture_snapshot(db: Session, client: BinanceClient, symbol: str) -> MarketSnapshot:
    symbol = _check_symbol(symbol)
    depth = await client.fetch_depth(symbol, SNAPSHOT_DEPTH)
    snap = snapshot_from_depth(symbol, depth, datetime.now(timezone.utc))
    db.add(snap)
    db.commit()
    db.refresh(snap)
    return snap


async def capture_all_snapshots(db: Session, client: BinanceClient) -> dict:
    result = {}
    for symbol in SYMBOLS:
        try:
            snap = await capture_snapshot(db, client, symbol)
            result[symbol] = {"id": snap.id, "spread_bps": str(round(snap.spread_bps, 4))}
        except Exception as e:  # one symbol failing must not stop the others
            db.rollback()
            logger.error("Snapshot capture failed", symbol=symbol, error=str(e))
            result[symbol] = {"error": str(e)}
    return result


def latest_snapshot(db: Session, symbol: str, at: datetime | None = None) -> MarketSnapshot | None:
    """Newest snapshot observed at or before `at` (never a future one)."""
    return (db.query(MarketSnapshot)
            .filter(MarketSnapshot.symbol == symbol, MarketSnapshot.observed_at <= _utc(at))
            .order_by(MarketSnapshot.observed_at.desc()).first())


def book_from_snapshot(snap: MarketSnapshot) -> E.OrderBook:
    return E.OrderBook.from_levels(snap.bids, snap.asks, observed_at=_utc(snap.observed_at),
                                   snapshot_id=snap.id)


def _closed_candles(db: Session, symbol: str, timeframe: str, at: datetime, n: int):
    """Last n candles of `timeframe` that had closed by `at` (oldest first)."""
    rows = (db.query(OHLCVCandle)
            .filter(OHLCVCandle.symbol == symbol, OHLCVCandle.timeframe == timeframe,
                    OHLCVCandle.is_closed.is_(True), OHLCVCandle.close_time <= at)
            .order_by(OHLCVCandle.open_time.desc()).limit(n).all())
    return rows[::-1]


def market_stats(db: Session, symbol: str, timeframe: str, at: datetime | None = None,
                 lookback: int = 20) -> E.MarketStats:
    """sigma = stdev of per-bar log returns; V = mean quote volume per bar (closed bars only)."""
    candles = _closed_candles(db, symbol, timeframe, _utc(at), lookback + 1)
    if len(candles) < 3:
        return E.MarketStats(timeframe, None, None, len(candles))
    rets = [math.log(b.close / a.close) for a, b in zip(candles, candles[1:])]
    vols = [c.quote_volume for c in candles[1:]]
    avg_vol = sum(vols) / len(vols)
    return E.MarketStats(
        timeframe=timeframe,
        sigma_bar=Decimal(repr(statistics.stdev(rets))),
        avg_quote_volume_bar=Decimal(repr(avg_vol)) if avg_vol > 0 else None,
        bars=len(rets),
    )


def spread_stats(db: Session, symbol: str, hours: int = 24, now: datetime | None = None) -> dict:
    symbol = _check_symbol(symbol)
    now = _utc(now)
    rows = (db.query(MarketSnapshot.spread_bps, MarketSnapshot.best_bid, MarketSnapshot.bid_qty,
                     MarketSnapshot.best_ask, MarketSnapshot.ask_qty)
            .filter(MarketSnapshot.symbol == symbol,
                    MarketSnapshot.observed_at > now - timedelta(hours=hours),
                    MarketSnapshot.observed_at <= now)
            .all())
    base = {"symbol": symbol, "window_hours": hours, "samples": len(rows), "provenance": E.OBSERVED}
    if not rows:
        return base
    spreads = sorted(Decimal(r.spread_bps) for r in rows)
    touch_depth = [min(r.best_bid * r.bid_qty, r.best_ask * r.ask_qty) for r in rows]

    def pct(p):
        return spreads[min(len(spreads) - 1, int(p * (len(spreads) - 1) + Decimal("0.5")))]

    return base | {
        "spread_bps": {
            "mean": str(round(sum(spreads) / len(spreads), 4)),
            "median": str(round(pct(Decimal("0.5")), 4)),
            "p95": str(round(pct(Decimal("0.95")), 4)),
            "max": str(round(spreads[-1], 4)),
        },
        "min_touch_depth_quote_avg": str(round(sum(touch_depth) / len(touch_depth), 2)),
    }


# ── Pricing ──────────────────────────────────────────────


def _reference_mid_from_candles(db, symbol, timeframe, at) -> Decimal | None:
    candles = _closed_candles(db, symbol, timeframe, at, 1)
    return Decimal(repr(candles[0].close)) if candles else None


def price(
    db: Session, *, symbol: str, side: str, quantity=None, notional_quote=None,
    order_type: str = "MARKET", limit_price=None, scenario: str = "NORMAL",
    assumption_set_id: int | None = None, timeframe: str = "1h", at: datetime | None = None,
    reference_mid=None, exit_mid=None,
) -> E.LegCost:
    """Price one leg with everything resolved as of `at`.

    Mid source, in order: observed snapshot at/before `at`; caller's reference_mid; last
    closed candle close (both ASSUMED). `exit_mid` prices a hypothetical leg at a target
    price using today's observed book shape (mid tagged ASSUMED).
    """
    symbol = _check_symbol(symbol, timeframe)
    at = _utc(at)
    fee_row = resolve_fee_schedule(db, symbol, at)
    set_row = resolve_assumption_set(db, scenario, assumption_set_id)
    assumptions = to_assumptions(set_row.scenario, set_row.params, set_row.id)
    stats = market_stats(db, symbol, timeframe, at, int(set_row.params.get("impact_lookback_bars", 20)))

    snap = latest_snapshot(db, symbol, at)
    book = book_from_snapshot(snap) if snap else None
    extra_warnings = []
    if exit_mid is not None:
        if book is not None:
            book = book.recentred(exit_mid)
        else:
            reference_mid = exit_mid
        extra_warnings.append(EXIT_PRICE_ASSUMED)
    elif book is None and reference_mid is None:
        reference_mid = _reference_mid_from_candles(db, symbol, timeframe, at)
        if reference_mid is None:
            raise CostConfigError("NO_MARKET_DATA", f"no snapshot or closed candle for {symbol}")
        extra_warnings.append(MID_FROM_CANDLE)

    mid = book.mid if book is not None else E.D(reference_mid)
    if quantity is None:
        if notional_quote is None:
            raise CostConfigError("BAD_REQUEST", "quantity or notional_quote is required")
        quantity = E.D(notional_quote) / mid

    bnb_price = None
    if assumptions.pay_fees_in_bnb:
        bnb_snap = latest_snapshot(db, "BNBUSDT", at)
        bnb_price = bnb_snap.mid if bnb_snap else None

    try:
        leg = E.price_leg(symbol=symbol, side=side, quantity=quantity, fees=fee_terms(fee_row),
                          assumptions=assumptions, book=book, reference_mid=reference_mid,
                          order_type=order_type, limit_price=limit_price, stats=stats, now=at,
                          bnb_price=bnb_price)
    except ValueError as e:
        raise CostConfigError("BAD_REQUEST", str(e)) from e
    if exit_mid is not None:
        leg.provenance["mid"] = E.ASSUMED
    leg.warnings.extend(extra_warnings)
    leg.refs["params_hash"] = set_row.params_hash
    leg.refs["priced_at"] = at.isoformat()
    return leg


def record_leg(db: Session, leg: E.LegCost, *, context: str, priced_at: datetime,
               ref_type: str | None = None, ref_id: str | None = None,
               leg_name: str | None = None) -> TradeCostRecord:
    """Persist a priced leg with links to the exact snapshot, fee schedule and assumption set."""
    if context not in CONTEXTS:
        raise ValueError(f"context must be one of {CONTEXTS}")
    rec = TradeCostRecord(
        context=context, ref_type=ref_type, ref_id=ref_id, leg=leg_name, symbol=leg.symbol,
        side=leg.side, order_type=leg.order_type, liquidity=leg.liquidity,
        quantity=leg.quantity, filled_qty=leg.filled_qty, unfilled_qty=leg.unfilled_qty,
        mid=leg.mid, touch=leg.touch, vwap=leg.vwap, simulated_price=leg.simulated_price,
        notional=leg.notional, fee_rate=leg.fee_rate, fee_asset=leg.fee_asset,
        fee_amount_asset=leg.fee_amount_asset, fee_quote=leg.fee_quote,
        spread_quote=leg.spread_quote, slippage_quote=leg.slippage_quote,
        impact_quote=leg.impact_quote, total_cost_quote=leg.total_cost_quote,
        provenance=leg.provenance, warnings=leg.warnings,
        snapshot_id=leg.refs.get("snapshot_id"), assumption_set_id=leg.refs["assumption_set_id"],
        fee_schedule_id=leg.refs["fee_schedule_id"], priced_at=_utc(priced_at),
    )
    db.add(rec)
    db.flush()
    return rec


def round_trip(db: Session, *, symbol: str, direction: str = "LONG", quantity=None,
               notional_quote=None, exit_mid, scenario: str = "NORMAL",
               assumption_set_id: int | None = None, timeframe: str = "1h",
               at: datetime | None = None, reference_mid=None) -> dict:
    """Entry now (observed), exit at a target mid (assumed level, observed book shape)."""
    direction = direction.upper()
    if direction not in ("LONG", "SHORT"):
        raise CostConfigError("BAD_REQUEST", "direction must be LONG or SHORT")
    sides = ("BUY", "SELL") if direction == "LONG" else ("SELL", "BUY")
    common = dict(symbol=symbol, scenario=scenario, assumption_set_id=assumption_set_id,
                  timeframe=timeframe, at=at)
    entry = price(db, side=sides[0], quantity=quantity, notional_quote=notional_quote,
                  reference_mid=reference_mid, **common)
    exit_ = price(db, side=sides[1], quantity=entry.filled_qty, exit_mid=exit_mid, **common)
    try:
        rt = E.round_trip(entry, exit_)
    except ValueError as e:
        raise CostConfigError("BAD_REQUEST", str(e)) from e
    return {"entry": entry.to_dict(), "exit": exit_.to_dict(), "summary": rt.to_dict()}


def fee_terms_resolver(db: Session, symbol: str, account_tier: str = "REGULAR"):
    """In-memory equivalent of resolve_fee_schedule for many lookups (backtests).

    Returns t -> FeeTerms; raises CostConfigError for a time with no schedule in force.
    """
    rows = (db.query(FeeSchedule)
            .filter(FeeSchedule.account_tier == account_tier,
                    or_(FeeSchedule.symbol == symbol, FeeSchedule.symbol.is_(None)))
            .order_by(FeeSchedule.effective_from.desc()).all())
    specific = [r for r in rows if r.symbol == symbol]
    default = [r for r in rows if r.symbol is None]
    cache: dict[int, E.FeeTerms] = {}

    def at(t: datetime) -> E.FeeTerms:
        t = _utc(t)
        for group in (specific, default):
            for r in group:
                if _utc(r.effective_from) <= t and (r.effective_to is None or t < _utc(r.effective_to)):
                    if r.id not in cache:
                        cache[r.id] = fee_terms(r)
                    return cache[r.id]
        raise CostConfigError("NO_FEE_SCHEDULE",
                              f"no {account_tier} fee schedule for {symbol} at {t.isoformat()}")

    return at


def backtest_scenarios(db: Session, symbol: str, names=("OPTIMISTIC", "NORMAL", "CONSERVATIVE")):
    """Cost scenarios for a backtest, resolved and hash-verified once."""
    from app.costs.backtest import Scenario

    out = []
    for name in names:
        row = resolve_assumption_set(db, name)
        tier = row.params.get("account_tier", "REGULAR")
        out.append(Scenario(
            name=name,
            assumptions=to_assumptions(row.scenario, row.params, row.id),
            fee_terms_at=fee_terms_resolver(db, symbol, tier),
            refs={"assumption_set_id": row.id, "version": row.version,
                  "params_hash": row.params_hash, "params": row.params, "account_tier": tier},
        ))
    return out
