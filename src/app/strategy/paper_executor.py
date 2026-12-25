"""
Paper trading executor — SIMULATED orders priced by the Trading Cost Engine.

SAFETY: This module is TECHNICALLY UNABLE to send real Binance orders.
There is no Binance trading client, no API key, and no order submission code. It reads
public market data already stored in the database and writes simulated rows.

Execution model (docs/architecture/TRADING_COST_ENGINE.md §9):
- Entry: at approval time, against the newest stored order book snapshot (public depth,
  top 50 levels). MARKET walks the book; LIMIT is immediate-or-cancel (fills only levels at
  or better than the limit; never rests). Any unfilled remainder is cancelled, so a fill
  can be partial. Fees from fee_schedules, cost assumptions from the NORMAL scenario.
- Entries are refused (a REJECTED simulated order is recorded) when 1h candles are stale,
  the order book snapshot is missing or stale, price is already beyond stop/target, a LIMIT
  is not marketable, nothing fills, or virtual cash is insufficient.
- Exits: every 1h bar opening at/after the entry (plus 5-minute snapshot mids for the rest
  of the entry hour) is checked with the shared stop/target rule (gaps fill at the open,
  stop first when ambiguous). The exit is priced with the observed book shape recentred
  on the trigger price; without a fresh book (or with too little depth) the fallback
  assumptions are used and flagged — closing is never blocked by missing data.
- PnL: gross at mid/reference prices; net = gross - fees - spread - slippage - impact
  (+ funding for perp positions).
- Markets: LONG trades are simulated on SPOT. SHORT trades are simulated as 1x USD-M
  perpetual positions (USDM_PERP): perp fee schedule, the perp order book's shape
  recentred on the spot reference price (signals, stops and targets are spot levels, so
  gross PnL stays on spot prices; the perp/spot basis at entry and exit is recorded, not
  traded), and funding from stored public funding rates, settled for every event with
  entry < funding_time <= exit. Entries are refused without a fresh perp book as well.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import structlog
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.collector.validator import check_data_freshness
from app.costs import engine as E
from app.costs.params import to_assumptions
from app.costs.service import (
    CostConfigError,
    book_from_snapshot,
    fee_terms_resolver,
    latest_snapshot,
    market_stats,
    record_leg,
    resolve_assumption_set,
)
from app.database.database import SessionLocal
from app.notify import telegram
from app.database.models import (
    MARKET_PERP,
    MARKET_SPOT,
    DataFreshness,
    MarketSnapshot,
    OHLCVCandle,
    PaperOrder,
    PaperTrade,
    Signal,
    StrategyConfig,
    SystemEvent,
)
from app.strategy.exit_rules import exit_hit, price_hit
from app.strategy.marks import mark_price, settle_funding
from app.strategy.risk_manager import available_cash, update_portfolio_snapshot
from app.strategy.rules import time_exit_due
from app.strategy.sma_trend import find_short_signal_exit, find_sma_exit, is_sma_trend

logger = structlog.get_logger()

PAPER_COST_SCENARIO = "NORMAL"
IMPACT_LOOKBACK_BARS = 20
EXIT_STATUS = {"SL": "CLOSED_SL", "SL_GAP": "CLOSED_SL", "TP": "CLOSED_TP", "TP_GAP": "CLOSED_TP",
               "MANUAL": "CLOSED_MANUAL", "TIME": "CLOSED_TIME", "SIGNAL": "CLOSED_SIGNAL",
               "REGIME": "CLOSED_SIGNAL"}
MID_AT_TRIGGER = "MID_AT_TRIGGER_PRICE"
MARK_FROM_CANDLE = "MID_FROM_LAST_1H_CANDLE"
PERP_SHAPE_ON_SPOT_MID = "PERP_BOOK_SHAPE_ON_SPOT_REFERENCE"


@dataclass
class ExecutionResult:
    trade: PaperTrade | None = None
    order: PaperOrder | None = None
    code: str | None = None      # set when no trade was opened
    reason: str | None = None


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:16]}"


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def market_for(direction: str) -> str:
    """LONG -> SPOT; SHORT -> USD-M perpetual (Spot cannot short)."""
    return MARKET_PERP if direction == "SHORT" else MARKET_SPOT


def _cost_setup(db: Session, symbol: str, market: str = MARKET_SPOT):
    row = resolve_assumption_set(db, PAPER_COST_SCENARIO)
    assumptions = to_assumptions(row.scenario, row.params, row.id)
    fees_at = fee_terms_resolver(db, symbol, row.params.get("account_tier", "REGULAR"), market)
    return row, assumptions, fees_at


def _basis_bps(perp: MarketSnapshot | None, spot: MarketSnapshot | None) -> float | None:
    if perp is None or spot is None:
        return None
    return round(float((perp.mid - spot.mid) / spot.mid * 10000), 4)



def _candles_fresh(db: Session, symbol: str, now: datetime) -> dict:
    fr = db.query(DataFreshness).filter_by(symbol=symbol, timeframe="1h").first()
    return check_data_freshness(fr.latest_closed_open_time if fr else None, "1h", now)


def _snapshot_age(snap: MarketSnapshot | None, now: datetime) -> float | None:
    return None if snap is None else (now - _utc(snap.observed_at)).total_seconds()


def _active_config(db: Session) -> StrategyConfig | None:
    return (db.query(StrategyConfig).filter_by(is_active=True)
            .order_by(StrategyConfig.version.desc()).first())


# ── Entry ────────────────────────────────────────────────


def execute_paper_entry(
    signal: Signal,
    config: StrategyConfig,
    order_type: str = "MARKET",
    limit_price: float | None = None,
    now: datetime | None = None,
) -> ExecutionResult:
    """Simulate the entry order for an approved signal. Never sends anything anywhere."""
    if signal.status not in ("TRADE_PROPOSAL", "STRONG_PROPOSAL"):
        logger.error("Refusing paper entry for non-actionable signal",
                     signal_uid=signal.signal_uid, status=signal.status)
        return ExecutionResult(code="NOT_ACTIONABLE", reason=f"signal status {signal.status}")
    if signal.direction == "SHORT" and not getattr(config, "allow_short", False):
        logger.error("Refusing SHORT paper entry on Spot", signal_uid=signal.signal_uid)
        return ExecutionResult(code="NOT_ACTIONABLE", reason="SHORT not executable on Spot")
    order_type = (order_type or "MARKET").upper()
    if order_type not in ("MARKET", "LIMIT") or (order_type == "LIMIT" and not limit_price):
        return ExecutionResult(code="BAD_ORDER", reason="order_type MARKET, or LIMIT with limit_price")

    now = _utc(now or datetime.now(timezone.utc))
    db = SessionLocal()
    try:
        existing = db.query(PaperTrade).filter_by(signal_uid=signal.signal_uid).first()
        if existing:
            logger.warning("Duplicate trade attempt", signal_uid=signal.signal_uid)
            return ExecutionResult(trade=existing)

        side = "BUY" if signal.direction == "LONG" else "SELL"
        market = market_for(signal.direction)
        order = PaperOrder(
            order_uid=_uid("ord"), signal_uid=signal.signal_uid, purpose="ENTRY",
            symbol=signal.symbol, market=market, side=side, order_type=order_type, time_in_force="IOC",
            limit_price=Decimal(repr(float(limit_price))) if limit_price else None,
            requested_qty=Decimal(repr(float(signal.position_size_qty))), filled_qty=Decimal(0),
            warnings=[],
        )

        def reject(code: str, reason: str) -> ExecutionResult:
            order.status, order.reject_code, order.reject_reason = "REJECTED", code, reason
            db.add(order)
            db.add(SystemEvent(event_type="paper_order_rejected", source="paper_executor",
                               message=f"{signal.symbol} {market} {side} {order_type}: {code} - {reason}"))
            db.commit()
            db.refresh(order)
            logger.warning("Simulated entry order rejected", signal_uid=signal.signal_uid,
                           code=code, reason=reason)
            return ExecutionResult(order=order, code=code, reason=reason)

        try:
            set_row, assumptions, fees_at = _cost_setup(db, signal.symbol, market)
            fees = fees_at(now)
        except CostConfigError as e:
            return reject(e.code, str(e))
        order.assumption_set_id = set_row.id

        # Safeguard 1: stale candles (exits are checked on them) block new entries
        fresh = _candles_fresh(db, signal.symbol, now)
        if not fresh["is_fresh"]:
            return reject("STALE_DATA", f"1h candles: {fresh['message']}")

        # Safeguard 2: no / stale order book -> reported explicitly, entry refused
        snap = latest_snapshot(db, signal.symbol, now)
        age = _snapshot_age(snap, now)
        order.snapshot_id, order.snapshot_age_seconds = (snap.id if snap else None), age
        if snap is None:
            return reject("NO_ORDER_BOOK", "no order book snapshot recorded for this symbol")
        if age > assumptions.max_snapshot_age_seconds:
            return reject("STALE_ORDER_BOOK",
                          f"newest snapshot is {int(age)}s old (max {assumptions.max_snapshot_age_seconds}s)")
        order.market_data_source = "ORDER_BOOK_SNAPSHOT"
        book = book_from_snapshot(snap)
        order.reference_price = book.mid
        perp_snap = None
        if market == MARKET_PERP:
            # Safeguard 2b: the perp book (shape of the simulated fill) must be fresh too
            perp_snap = latest_snapshot(db, signal.symbol, now, MARKET_PERP)
            perp_age = _snapshot_age(perp_snap, now)
            if perp_snap is None:
                return reject("NO_PERP_ORDER_BOOK", "no USD-M perpetual order book snapshot recorded")
            if perp_age > assumptions.max_snapshot_age_seconds:
                return reject("STALE_PERP_ORDER_BOOK",
                              f"newest perp snapshot is {int(perp_age)}s old "
                              f"(max {assumptions.max_snapshot_age_seconds}s)")
            order.snapshot_id, order.snapshot_age_seconds = perp_snap.id, perp_age
            book = book_from_snapshot(perp_snap).recentred(book.mid)

        # Safeguard 3: the market already moved through the plan
        mid = float(book.mid)
        hit = (price_hit(signal.direction, signal.stop_loss, signal.take_profit, mid)
               if signal.stop_loss is not None and signal.take_profit is not None else None)
        if hit:
            return reject("PRICE_BEYOND_LEVELS",
                          f"mid {mid} already at/beyond {'stop' if hit[1] == 'SL' else 'target'}")

        stats = market_stats(db, signal.symbol, "1h", now, IMPACT_LOOKBACK_BARS)
        leg = E.price_leg(symbol=signal.symbol, side=side, quantity=order.requested_qty,
                          fees=fees, assumptions=assumptions, book=book, order_type=order_type,
                          limit_price=order.limit_price, stats=stats, now=now)
        if market == MARKET_PERP:
            leg.warnings.append(PERP_SHAPE_ON_SPOT_MID)
        order.warnings = list(leg.warnings)
        if order_type == "LIMIT" and leg.liquidity == "MAKER":
            return reject("LIMIT_NOT_MARKETABLE",
                          "IOC limit does not cross the touch; resting orders are not simulated")
        if leg.filled_qty <= 0:
            return reject("NO_FILL", "no liquidity at or better than the limit")

        # Safeguard 4: Spot has no leverage
        cash = available_cash(db, config)
        need = float(leg.notional + leg.fee_quote)
        if need > cash + 1e-9:
            return reject("INSUFFICIENT_CASH", f"needs {need:.2f} USDT, available {cash:.2f}")

        order.status = "FILLED" if leg.unfilled_qty == 0 else "PARTIALLY_FILLED"
        order.filled_qty = leg.filled_qty
        order.avg_fill_price = leg.simulated_price
        db.add(order)
        db.flush()
        rec = record_leg(db, leg, context="PAPER", priced_at=now, ref_type="paper_order",
                         ref_id=order.order_uid, leg_name="ENTRY")
        order.cost_record_id = rec.id

        qty = float(leg.filled_qty)
        trade = PaperTrade(
            trade_uid=_uid("trd"),
            signal_uid=signal.signal_uid,
            strategy_version=signal.strategy_version,
            symbol=signal.symbol,
            direction=signal.direction,
            status="OPEN",
            planned_entry=signal.entry_price,
            actual_entry=float(leg.simulated_price),
            entry_slippage=abs(float(leg.simulated_price) - signal.entry_price),
            entry_fee=float(leg.fee_quote),
            entry_time=now,
            order_type=order_type,
            quantity=qty,
            requested_quantity=signal.position_size_qty,
            notional_usdt=float(leg.notional),
            stop_loss=signal.stop_loss,
            take_profit=signal.take_profit,
            entry_order_uid=order.order_uid,
            entry_mid=float(leg.mid),
            entry_spread_cost=float(leg.spread_quote),
            entry_slippage_cost=float(leg.slippage_quote),
            entry_impact_cost=float(leg.impact_quote),
            planned_risk_usdt=(abs(signal.entry_price - signal.stop_loss) * qty
                               if signal.stop_loss is not None else float(leg.notional)),
            cost_assumption_set_id=set_row.id,
            market=market,
            entry_basis_bps=_basis_bps(perp_snap, snap),
        )
        order.trade_uid = trade.trade_uid
        db.add(trade)
        db.add(SystemEvent(
            event_type="paper_entry", source="paper_executor",
            message=(f"{signal.direction} {signal.symbol} {market} {order.status} {qty} of "
                     f"{signal.position_size_qty} @ {float(leg.simulated_price):.4f} "
                     f"(mid {mid}, planned {signal.entry_price}, costs {float(leg.total_cost_quote):.4f})"),
        ))
        db.commit()
        db.refresh(trade)
        db.refresh(order)
        logger.info("Paper entry executed", trade_uid=trade.trade_uid, order_status=order.status,
                    entry=trade.actual_entry, mid=mid, fee=trade.entry_fee)
        telegram.notify_entry(trade)
        return ExecutionResult(trade=trade, order=order)

    except IntegrityError:
        db.rollback()
        logger.warning("Duplicate entry blocked by unique constraint", signal_uid=signal.signal_uid)
        return ExecutionResult(trade=db.query(PaperTrade).filter_by(signal_uid=signal.signal_uid).first())
    except Exception as e:
        db.rollback()
        logger.error("Paper entry failed", signal_uid=signal.signal_uid, error=str(e))
        return ExecutionResult(code="EXECUTION_FAILED", reason=str(e))
    finally:
        db.close()


# ── Exit ─────────────────────────────────────────────────


def _close(db: Session, trade: PaperTrade, *, reference: float | None, reason: str,
           exit_time: datetime, now: datetime, use_book_mid: bool = False) -> dict:
    """Price and book the exit of `trade` (row must be locked by the caller).

    Reference price: the trigger level, or for a manual close the fresh spot mid. Book
    shape: the spot book (SPOT trades) or the perp book (USDM_PERP trades), recentred on
    the reference when it is not the book's own mid.
    """
    market = trade.market or MARKET_SPOT
    set_row, assumptions, fees_at = _cost_setup(db, trade.symbol, market)
    side = "SELL" if trade.direction == "LONG" else "BUY"
    qty = Decimal(repr(trade.quantity))
    max_age = assumptions.max_snapshot_age_seconds
    spot_snap = latest_snapshot(db, trade.symbol, now)
    spot_age = _snapshot_age(spot_snap, now)
    spot_fresh = spot_snap is not None and spot_age <= max_age
    snap = spot_snap if market == MARKET_SPOT else latest_snapshot(db, trade.symbol, now, market)
    age = _snapshot_age(snap, now)
    fresh = snap is not None and age <= max_age
    extra: list[str] = []
    stats = market_stats(db, trade.symbol, "1h", exit_time, IMPACT_LOOKBACK_BARS)
    common = dict(symbol=trade.symbol, side=side, quantity=qty, fees=fees_at(exit_time),
                  assumptions=assumptions, stats=stats)

    observed_mid = False
    if use_book_mid and spot_fresh:
        reference = float(spot_snap.mid)
        observed_mid = True
    if fresh and reference is not None:
        book = book_from_snapshot(snap)
        if market == MARKET_PERP:
            book = book.recentred(Decimal(repr(reference)))
            extra.append(PERP_SHAPE_ON_SPOT_MID)
            if not observed_mid:
                extra.append(MID_AT_TRIGGER)
        elif not observed_mid:
            book = book.recentred(Decimal(repr(reference)))
            extra.append(MID_AT_TRIGGER)
        leg = E.price_leg(book=book, now=now, **common)
        source = "ORDER_BOOK_SNAPSHOT"
        if leg.unfilled_qty > 0:  # never leave a position half-closed: fall back, flag it
            leg = E.price_leg(reference_mid=Decimal(repr(reference)), **common)
            extra.append(E.INSUFFICIENT_DEPTH)
            source = "FALLBACK_INSUFFICIENT_DEPTH"
            observed_mid = False
    else:
        if reference is None:  # manual close without a fresh spot book: last 1h candle close
            m = mark_price(db, trade.symbol, now)
            if m is None:
                raise CostConfigError("NO_MARKET_DATA", f"no price for {trade.symbol}")
            reference = m.price
            extra.append(MARK_FROM_CANDLE)
        leg = E.price_leg(reference_mid=Decimal(repr(reference)), **common)
        extra.append(E.STALE_SNAPSHOT if snap is not None else E.NO_ORDER_BOOK)
        source = "FALLBACK_ASSUMED"
    if not observed_mid:
        leg.provenance["mid"] = E.ASSUMED
    for w in extra:
        if w not in leg.warnings:
            leg.warnings.append(w)

    funding = None
    if market == MARKET_PERP:
        funding = settle_funding(db, trade, exit_time)
        for w in funding.warnings:
            if w not in leg.warnings:
                leg.warnings.append(w)

    order = PaperOrder(
        order_uid=_uid("ord"), signal_uid=trade.signal_uid, trade_uid=trade.trade_uid,
        purpose="EXIT", exit_reason=reason, symbol=trade.symbol, market=market, side=side,
        order_type="MARKET", time_in_force="IOC", requested_qty=qty, filled_qty=leg.filled_qty,
        avg_fill_price=leg.simulated_price, reference_price=leg.mid, status="FILLED",
        market_data_source=source, snapshot_id=snap.id if (snap and fresh) else None,
        snapshot_age_seconds=age, assumption_set_id=set_row.id, warnings=list(leg.warnings),
    )
    db.add(order)
    db.flush()
    rec = record_leg(db, leg, context="PAPER", priced_at=exit_time, ref_type="paper_order",
                     ref_id=order.order_uid, leg_name="EXIT")
    order.cost_record_id = rec.id

    s = 1 if trade.direction == "LONG" else -1
    entry_mid = trade.entry_mid if trade.entry_mid is not None else trade.actual_entry
    gross = s * (float(leg.mid) - entry_mid) * trade.quantity
    spread = (trade.entry_spread_cost or 0) + float(leg.spread_quote)
    slippage = (trade.entry_slippage_cost or 0) + float(leg.slippage_quote)
    impact = (trade.entry_impact_cost or 0) + float(leg.impact_quote)
    fees = (trade.entry_fee or 0) + float(leg.fee_quote)
    total_costs = fees + spread + slippage + impact
    funding_pnl = float(funding.amount) if funding is not None else 0.0
    net = gross - total_costs + funding_pnl
    risk = trade.planned_risk_usdt or (abs(trade.planned_entry - trade.stop_loss) * trade.quantity
                                       if trade.stop_loss is not None else trade.notional_usdt)

    trade.status = EXIT_STATUS[reason]
    trade.exit_reason = reason
    trade.exit_price = float(leg.simulated_price)
    trade.exit_mid = float(leg.mid)
    trade.exit_slippage = abs(float(leg.simulated_price) - float(leg.mid))
    trade.exit_fee = float(leg.fee_quote)
    trade.exit_spread_cost = float(leg.spread_quote)
    trade.exit_slippage_cost = float(leg.slippage_quote)
    trade.exit_impact_cost = float(leg.impact_quote)
    trade.exit_time = exit_time
    trade.exit_order_uid = order.order_uid
    trade.gross_pnl = round(gross, 8)
    trade.total_fees = round(fees, 8)
    trade.total_costs = round(total_costs, 8)
    if funding is not None:
        trade.funding_pnl = round(funding_pnl, 8)
        trade.funding_events = funding.events
        trade.exit_basis_bps = _basis_bps(snap if fresh else None, spot_snap if spot_fresh else None)
    trade.net_pnl = round(net, 8)
    trade.net_pnl_pct = round(net / trade.notional_usdt * 100, 6) if trade.notional_usdt else None
    trade.realized_rr = round(net / risk, 6) if risk else None
    trade.hold_duration_hours = round((exit_time - _utc(trade.entry_time)).total_seconds() / 3600, 4)
    db.add(SystemEvent(
        event_type="paper_exit", source="paper_executor",
        message=(f"{reason} {trade.symbol} @ {trade.exit_price:.4f} (ref {float(leg.mid):.4f}, "
                 f"{source}) | gross {gross:.4f} costs {total_costs:.4f} "
                 + (f"funding {funding_pnl:+.4f} " if funding is not None else "")
                 + f"net {net:.4f} USDT"),
    ))
    db.commit()
    logger.info("Paper trade closed", trade_uid=trade.trade_uid, reason=reason, net_pnl=net,
                source=source)
    telegram.notify_exit(trade)
    return {"trade_uid": trade.trade_uid, "symbol": trade.symbol, "exit_reason": reason,
            "exit_price": trade.exit_price, "gross_pnl": trade.gross_pnl,
            "total_costs": trade.total_costs, "funding_pnl": trade.funding_pnl,
            "net_pnl": trade.net_pnl, "market": market,
            "realized_rr": trade.realized_rr, "market_data_source": source,
            "warnings": list(leg.warnings)}


def find_exit(db: Session, trade: PaperTrade, now: datetime, config: StrategyConfig | None = None):
    """First exit of `trade`: (reference_price, reason, time) or None.

    SMA_TREND versions: LONG trades exit on the daily SMA signal; SHORT trades (RS-1 short
    book) on their stop/target, or on a daily-close signal (time limit, regime turned bull),
    whichever comes first (a stop/target at the same time wins). Other versions: stop/target,
    plus the optional time stop.
    """
    if is_sma_trend(config):
        if trade.direction == "LONG":
            return find_sma_exit(db, trade, config, now)
        level = _find_level_exit(db, trade, now, None)
        signal = find_short_signal_exit(db, trade, config, now)
        if level and signal:
            return level if level[2] <= signal[2] else signal
        return level or signal
    return _find_level_exit(db, trade, now, config)


def _find_level_exit(db: Session, trade: PaperTrade, now: datetime, config: StrategyConfig | None = None):
    """First stop/target hit after entry: (reference_price, reason, time) or None.

    With a time stop on the trade's strategy version (`config.max_hold_hours`), a closed
    1h bar ending at/after entry + max_hold without a hit exits at its close ("TIME"),
    the same rule as the backtester (app.strategy.rules.time_exit_due).

    Observations, in time order: snapshot mids during the rest of the entry hour, then
    every 1h bar opening at/after the entry (closed or still forming). The part of the
    entry bar before the entry is never used (it happened before the position existed).
    """
    if trade.stop_loss is None or trade.take_profit is None:
        return None
    entry = _utc(trade.entry_time)
    first_bar = entry.replace(minute=0, second=0, microsecond=0)
    if first_bar < entry:
        first_bar += timedelta(hours=1)
    snaps = (db.query(MarketSnapshot.observed_at, MarketSnapshot.mid)
             .filter(MarketSnapshot.market == MARKET_SPOT,   # stops/targets are spot levels
                     MarketSnapshot.symbol == trade.symbol, MarketSnapshot.observed_at > entry,
                     MarketSnapshot.observed_at < min(first_bar, now))
             .order_by(MarketSnapshot.observed_at).all())
    for observed_at, mid in snaps:
        hit = price_hit(trade.direction, trade.stop_loss, trade.take_profit, float(mid))
        if hit:
            return hit[0], hit[1], _utc(observed_at)
    bars = (db.query(OHLCVCandle)
            .filter(OHLCVCandle.symbol == trade.symbol, OHLCVCandle.timeframe == "1h",
                    OHLCVCandle.open_time >= first_bar, OHLCVCandle.open_time <= now)
            .order_by(OHLCVCandle.open_time).all())
    for bar in bars:
        hit = exit_hit(trade.direction, trade.stop_loss, trade.take_profit,
                       bar.open, bar.high, bar.low)
        if hit:
            return hit[0], hit[1], _utc(bar.open_time)
        bar_close = _utc(bar.open_time) + timedelta(hours=1)
        if bar.is_closed and bar_close <= now and time_exit_due(config, entry, bar_close):
            return bar.close, "TIME", bar_close
    return None


def check_open_trades_against_candles(now: datetime | None = None) -> list[dict]:
    """Close open trades whose stop/target was hit since entry; refresh the portfolio."""
    now = _utc(now or datetime.now(timezone.utc))
    db = SessionLocal()
    try:
        config = _active_config(db)
        if not config:
            return []
        ids = [row.id for row in db.query(PaperTrade.id).filter_by(status="OPEN").all()]
        results = []
        for trade_id in ids:
            trade = (db.query(PaperTrade).filter_by(id=trade_id, status="OPEN")
                     .with_for_update().first())
            if trade is None:  # closed concurrently
                db.commit()
                continue
            version_cfg = (db.query(StrategyConfig).filter_by(version=trade.strategy_version).first()
                           or config)
            hit = find_exit(db, trade, now, version_cfg)
            if not hit:
                db.commit()
                continue
            try:
                results.append(_close(db, trade, reference=hit[0], reason=hit[1],
                                      exit_time=max(hit[2], _utc(trade.entry_time)), now=now))
            except IntegrityError:
                db.rollback()
                logger.warning("Duplicate exit blocked", trade_uid=trade.trade_uid)
        if results or ids:
            update_portfolio_snapshot(db, config, now=now)
        return results
    except Exception as e:
        db.rollback()
        logger.error("Trade check failed", error=str(e))
        return []
    finally:
        db.close()


def close_trade_manually(trade_uid: str, reason: str = "MANUAL", now: datetime | None = None) -> dict | None:
    """Close at the current market: walk the fresh book, else last 1h close (flagged)."""
    now = _utc(now or datetime.now(timezone.utc))
    db = SessionLocal()
    try:
        trade = (db.query(PaperTrade).filter_by(trade_uid=trade_uid, status="OPEN")
                 .with_for_update().first())
        if not trade:
            return None
        result = _close(db, trade, reference=None, reason="MANUAL", exit_time=now, now=now,
                        use_book_mid=True)
        result["note"] = reason
        config = _active_config(db)
        if config:
            update_portfolio_snapshot(db, config, now=now)
        return result
    except Exception as e:
        db.rollback()
        logger.error("Manual close failed", trade_uid=trade_uid, error=str(e))
        return None
    finally:
        db.close()


# ── SAFETY ASSERTION ─────────────────────────────────────
# This module contains NO Binance trading client.
# There is NO code path that can submit a real order.
# It only reads stored public market data and writes simulated rows.
