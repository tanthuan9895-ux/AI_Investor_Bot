"""
Paper trading executor — simulated fills with fees, slippage, and conservative assumptions.

SAFETY: This module is TECHNICALLY UNABLE to send real Binance orders.
There is no Binance trading client, no API key, and no order submission code.

Simulated execution model:
- Maker/taker fees (configurable)
- Conservative slippage (configurable %)
- Market order: immediate fill with slippage
- Limit order: fill only if candle touches price (conservative)
- Intrabar assumption: if both SL and TP could be hit in same candle, SL hits first
"""

import hashlib
from datetime import datetime, timezone

import structlog
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import (
    OHLCVCandle,
    PaperTrade,
    Signal,
    StrategyConfig,
    SystemEvent,
)
from app.strategy.risk_manager import update_portfolio_snapshot

logger = structlog.get_logger()


def _generate_trade_uid(signal_uid: str) -> str:
    raw = f"trade:{signal_uid}:{datetime.now(timezone.utc).isoformat()}"
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


def _apply_slippage(price: float, direction: str, slippage_pct: float, is_entry: bool) -> float:
    """
    Apply conservative slippage.

    Entry: worse price (higher for LONG, lower for SHORT)
    Exit: worse price (lower for LONG, higher for SHORT)
    """
    slip = price * (slippage_pct / 100)

    if direction == "LONG":
        return price + slip if is_entry else price - slip
    else:  # SHORT
        return price - slip if is_entry else price + slip


def _calculate_fee(notional: float, fee_pct: float) -> float:
    """Calculate trading fee from notional value."""
    return round(notional * (fee_pct / 100), 4)


def execute_paper_entry(signal: Signal, config: StrategyConfig) -> PaperTrade | None:
    """
    Execute a simulated market entry for an approved signal.
    Returns the created PaperTrade or None on failure.

    THIS CANNOT SEND REAL ORDERS — there is no exchange client.
    """
    # Defense in depth: never execute something the approval gate would refuse
    if signal.status not in ("TRADE_PROPOSAL", "STRONG_PROPOSAL"):
        logger.error("Refusing paper entry for non-actionable signal",
                     signal_uid=signal.signal_uid, status=signal.status)
        return None
    if signal.direction == "SHORT" and not getattr(config, "allow_short", False):
        logger.error("Refusing SHORT paper entry on Spot", signal_uid=signal.signal_uid)
        return None

    db = SessionLocal()
    try:
        # Prevent duplicate trades for same signal (UNIQUE constraint is the hard guard)
        existing = db.query(PaperTrade).filter_by(signal_uid=signal.signal_uid).first()
        if existing:
            logger.warning("Duplicate trade attempt", signal_uid=signal.signal_uid)
            return existing

        # Simulate entry with slippage
        actual_entry = _apply_slippage(
            signal.entry_price, signal.direction, config.slippage_pct, is_entry=True
        )
        entry_slippage = abs(actual_entry - signal.entry_price)

        # Calculate fee
        notional = signal.position_size_qty * actual_entry
        entry_fee = _calculate_fee(notional, config.taker_fee_pct)  # Market order = taker

        trade = PaperTrade(
            trade_uid=_generate_trade_uid(signal.signal_uid),
            signal_uid=signal.signal_uid,
            strategy_version=signal.strategy_version,
            symbol=signal.symbol,
            direction=signal.direction,
            status="OPEN",
            planned_entry=signal.entry_price,
            actual_entry=round(actual_entry, 2),
            entry_slippage=round(entry_slippage, 4),
            entry_fee=entry_fee,
            entry_time=datetime.now(timezone.utc),
            order_type="MARKET",
            quantity=signal.position_size_qty,
            notional_usdt=round(notional, 2),
            stop_loss=signal.stop_loss,
            take_profit=signal.take_profit,
        )

        db.add(trade)

        # Log the event
        db.add(SystemEvent(
            event_type="paper_entry",
            source="paper_executor",
            message=f"{signal.direction} {signal.symbol} qty={signal.position_size_qty} @ {actual_entry:.2f} (planned: {signal.entry_price})",
        ))

        db.commit()
        db.refresh(trade)

        logger.info(
            "Paper entry executed",
            trade_uid=trade.trade_uid,
            symbol=trade.symbol,
            direction=trade.direction,
            entry=trade.actual_entry,
            stop=trade.stop_loss,
            target=trade.take_profit,
            fee=trade.entry_fee,
        )

        return trade

    except IntegrityError:
        db.rollback()
        logger.warning("Duplicate trade blocked by unique constraint", signal_uid=signal.signal_uid)
        return db.query(PaperTrade).filter_by(signal_uid=signal.signal_uid).first()
    except Exception as e:
        db.rollback()
        logger.error("Paper entry failed", signal_uid=signal.signal_uid, error=str(e))
        return None
    finally:
        db.close()


def check_open_trades_against_candles():
    """
    Check all open trades against the latest candle data.
    Close trades that hit SL or TP.

    Conservative intrabar assumption: if both SL and TP could be hit
    within the same candle, assume SL hit first.
    """
    db = SessionLocal()
    try:
        open_trades = db.query(PaperTrade).filter_by(status="OPEN").all()
        if not open_trades:
            return []

        config = (
            db.query(StrategyConfig)
            .filter_by(is_active=True)
            .order_by(StrategyConfig.version.desc())
            .first()
        )
        if not config:
            return []

        results = []
        for trade in open_trades:
            # Get latest 1H candle for this symbol
            latest_candle = (
                db.query(OHLCVCandle)
                .filter_by(symbol=trade.symbol, timeframe="1h")
                .order_by(OHLCVCandle.open_time.desc())
                .first()
            )
            if not latest_candle:
                continue

            result = _check_trade_exit(db, trade, latest_candle, config)
            if result:
                results.append(result)

        if results:
            update_portfolio_snapshot(db, config)

        return results

    except Exception as e:
        db.rollback()
        logger.error("Trade check failed", error=str(e))
        return []
    finally:
        db.close()


def _check_trade_exit(
    db: Session,
    trade: PaperTrade,
    candle: OHLCVCandle,
    config: StrategyConfig,
) -> dict | None:
    """Check if a trade should be closed based on candle data."""

    sl_hit = False
    tp_hit = False

    if trade.direction == "LONG":
        sl_hit = candle.low <= trade.stop_loss
        tp_hit = candle.high >= trade.take_profit
    else:  # SHORT
        sl_hit = candle.high >= trade.stop_loss
        tp_hit = candle.low <= trade.take_profit

    if not sl_hit and not tp_hit:
        return None

    # Conservative: if both could be hit in same candle, SL first
    if sl_hit and tp_hit:
        exit_price_raw = trade.stop_loss
        exit_reason = "CLOSED_SL"
        status = "CLOSED_SL"
    elif sl_hit:
        exit_price_raw = trade.stop_loss
        exit_reason = "CLOSED_SL"
        status = "CLOSED_SL"
    else:
        exit_price_raw = trade.take_profit
        exit_reason = "CLOSED_TP"
        status = "CLOSED_TP"

    # Apply slippage on exit
    exit_price = _apply_slippage(exit_price_raw, trade.direction, config.slippage_pct, is_entry=False)
    exit_slippage = abs(exit_price - exit_price_raw)

    # Exit fee
    exit_notional = trade.quantity * exit_price
    exit_fee = _calculate_fee(exit_notional, config.taker_fee_pct)

    # PnL calculation
    if trade.direction == "LONG":
        gross_pnl = (exit_price - trade.actual_entry) * trade.quantity
    else:
        gross_pnl = (trade.actual_entry - exit_price) * trade.quantity

    total_fees = trade.entry_fee + exit_fee
    net_pnl = gross_pnl - total_fees
    net_pnl_pct = (net_pnl / trade.notional_usdt) * 100 if trade.notional_usdt > 0 else 0

    # Realized R:R
    risk_per_unit = abs(trade.actual_entry - trade.stop_loss)
    realized_rr = (net_pnl / (risk_per_unit * trade.quantity)) if risk_per_unit > 0 else 0

    # Hold duration
    now = datetime.now(timezone.utc)
    hold_hours = (now - trade.entry_time).total_seconds() / 3600

    # Update trade
    trade.status = status
    trade.exit_price = round(exit_price, 2)
    trade.exit_slippage = round(exit_slippage, 4)
    trade.exit_fee = exit_fee
    trade.exit_time = now
    trade.exit_reason = exit_reason
    trade.gross_pnl = round(gross_pnl, 4)
    trade.total_fees = round(total_fees, 4)
    trade.net_pnl = round(net_pnl, 4)
    trade.net_pnl_pct = round(net_pnl_pct, 4)
    trade.realized_rr = round(realized_rr, 4)
    trade.hold_duration_hours = round(hold_hours, 2)

    db.add(SystemEvent(
        event_type="paper_exit",
        source="paper_executor",
        message=(
            f"{exit_reason} {trade.symbol} @ {exit_price:.2f} | "
            f"PnL: {net_pnl:.2f} USDT ({net_pnl_pct:.2f}%) | R:R: {realized_rr:.2f}"
        ),
    ))

    db.commit()

    logger.info(
        "Paper trade closed",
        trade_uid=trade.trade_uid,
        symbol=trade.symbol,
        exit_reason=exit_reason,
        exit_price=exit_price,
        net_pnl=net_pnl,
        realized_rr=realized_rr,
        hold_hours=hold_hours,
    )

    return {
        "trade_uid": trade.trade_uid,
        "symbol": trade.symbol,
        "exit_reason": exit_reason,
        "net_pnl": net_pnl,
        "realized_rr": realized_rr,
    }


def close_trade_manually(trade_uid: str, reason: str = "MANUAL") -> dict | None:
    """Manually close a paper trade at the current market price."""
    db = SessionLocal()
    try:
        trade = db.query(PaperTrade).filter_by(trade_uid=trade_uid, status="OPEN").first()
        if not trade:
            return None

        config = (
            db.query(StrategyConfig)
            .filter_by(is_active=True)
            .order_by(StrategyConfig.version.desc())
            .first()
        )

        # Get current price from latest 1H candle
        latest_candle = (
            db.query(OHLCVCandle)
            .filter_by(symbol=trade.symbol, timeframe="1h")
            .order_by(OHLCVCandle.open_time.desc())
            .first()
        )
        if not latest_candle:
            return None

        exit_price_raw = latest_candle.close
        exit_price = _apply_slippage(
            exit_price_raw, trade.direction,
            config.slippage_pct if config else 0.05, is_entry=False,
        )
        exit_fee = _calculate_fee(
            trade.quantity * exit_price,
            config.taker_fee_pct if config else 0.1,
        )

        if trade.direction == "LONG":
            gross_pnl = (exit_price - trade.actual_entry) * trade.quantity
        else:
            gross_pnl = (trade.actual_entry - exit_price) * trade.quantity

        total_fees = trade.entry_fee + exit_fee
        net_pnl = gross_pnl - total_fees
        net_pnl_pct = (net_pnl / trade.notional_usdt) * 100 if trade.notional_usdt > 0 else 0

        now = datetime.now(timezone.utc)
        trade.status = "CLOSED_MANUAL"
        trade.exit_price = round(exit_price, 2)
        trade.exit_slippage = round(abs(exit_price - exit_price_raw), 4)
        trade.exit_fee = exit_fee
        trade.exit_time = now
        trade.exit_reason = reason
        trade.gross_pnl = round(gross_pnl, 4)
        trade.total_fees = round(total_fees, 4)
        trade.net_pnl = round(net_pnl, 4)
        trade.net_pnl_pct = round(net_pnl_pct, 4)
        trade.hold_duration_hours = round((now - trade.entry_time).total_seconds() / 3600, 2)

        db.commit()

        return {
            "trade_uid": trade.trade_uid,
            "symbol": trade.symbol,
            "exit_reason": reason,
            "exit_price": exit_price,
            "net_pnl": net_pnl,
        }

    except Exception as e:
        db.rollback()
        logger.error("Manual close failed", trade_uid=trade_uid, error=str(e))
        return None
    finally:
        db.close()


# ── SAFETY ASSERTION ─────────────────────────────────────
# This module contains NO Binance trading client.
# There is NO code path that can submit a real order.
# Paper executor only reads OHLCV candles and writes to paper_trades table.
