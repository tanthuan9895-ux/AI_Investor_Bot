"""
Outcome collector — captures feature snapshots at signal time and records trade outcomes.

Three distinct populations (never mixed):
1. EXECUTED — actual paper trade with real PnL
2. WATCHLIST — hypothetical outcome tracked separately
3. REJECTED — rejection reason + hypothetical market path

No look-ahead bias: snapshots use only data available at signal creation time.
"""

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import (
    FeatureSnapshot,
    Indicator,
    OHLCVCandle,
    PaperTrade,
    Signal,
    TradeOutcome,
)

logger = structlog.get_logger()

TIMEFRAME_DELTA = {"1h": timedelta(hours=1), "4h": timedelta(hours=4), "1d": timedelta(days=1)}


def _detect_market_regime(d1_ema_20: float | None, d1_ema_50: float | None,
                          d1_ema_200: float | None, d1_close: float | None,
                          d1_atr: float | None, d1_close_prev: float | None) -> str:
    """Simple regime detection from 1D indicators."""
    if not all([d1_ema_20, d1_ema_50, d1_close]):
        return "UNKNOWN"

    if d1_ema_20 > d1_ema_50 and d1_close > (d1_ema_200 or 0):
        regime = "UPTREND"
    elif d1_ema_20 < d1_ema_50 and d1_close < (d1_ema_200 or float("inf")):
        regime = "DOWNTREND"
    else:
        regime = "SIDEWAYS"

    # Check volatility if ATR available
    if d1_atr and d1_close:
        atr_pct = (d1_atr / d1_close) * 100
        if atr_pct > 3.0:
            regime = f"{regime}_HIGH_VOL"

    return regime


def capture_feature_snapshot(signal: Signal, db: Session) -> FeatureSnapshot | None:
    """
    Capture all indicator values at signal creation time.

    Uses only bars that had CLOSED at signal.created_at (open_time + interval <=
    created_at), so the snapshot cannot contain the final values of a candle that
    was still forming when the signal was generated. The strategy engine calls this
    at signal creation; later calls are a fallback for legacy signals.
    """
    existing = db.query(FeatureSnapshot).filter_by(signal_uid=signal.signal_uid).first()
    if existing:
        return existing

    def _closed_cutoff(timeframe: str) -> datetime:
        return signal.created_at - TIMEFRAME_DELTA[timeframe]

    def _get_indicator(symbol: str, timeframe: str) -> Indicator | None:
        return (
            db.query(Indicator)
            .filter(
                Indicator.symbol == symbol,
                Indicator.timeframe == timeframe,
                Indicator.open_time <= _closed_cutoff(timeframe),
            )
            .order_by(Indicator.open_time.desc())
            .first()
        )

    def _get_candle(symbol: str, timeframe: str) -> OHLCVCandle | None:
        return (
            db.query(OHLCVCandle)
            .filter(
                OHLCVCandle.symbol == symbol,
                OHLCVCandle.timeframe == timeframe,
                OHLCVCandle.is_closed.is_(True),
                OHLCVCandle.open_time <= _closed_cutoff(timeframe),
            )
            .order_by(OHLCVCandle.open_time.desc())
            .first()
        )

    ind_1d = _get_indicator(signal.symbol, "1d")
    ind_4h = _get_indicator(signal.symbol, "4h")
    ind_1h = _get_indicator(signal.symbol, "1h")
    candle_1d = _get_candle(signal.symbol, "1d")
    candle_4h = _get_candle(signal.symbol, "4h")
    candle_1h = _get_candle(signal.symbol, "1h")

    regime = _detect_market_regime(
        d1_ema_20=ind_1d.ema_20 if ind_1d else None,
        d1_ema_50=ind_1d.ema_50 if ind_1d else None,
        d1_ema_200=ind_1d.ema_200 if ind_1d else None,
        d1_close=candle_1d.close if candle_1d else None,
        d1_atr=ind_1d.atr_14 if ind_1d else None,
        d1_close_prev=None,
    )

    snapshot = FeatureSnapshot(
        signal_uid=signal.signal_uid,
        symbol=signal.symbol,
        strategy_version=signal.strategy_version,
        snapshot_time=signal.created_at,
        d1_close=candle_1d.close if candle_1d else None,
        d1_ema_20=ind_1d.ema_20 if ind_1d else None,
        d1_ema_50=ind_1d.ema_50 if ind_1d else None,
        d1_ema_200=ind_1d.ema_200 if ind_1d else None,
        d1_rsi=ind_1d.rsi_14 if ind_1d else None,
        d1_atr=ind_1d.atr_14 if ind_1d else None,
        h4_close=candle_4h.close if candle_4h else None,
        h4_ema_20=ind_4h.ema_20 if ind_4h else None,
        h4_ema_50=ind_4h.ema_50 if ind_4h else None,
        h4_rsi=ind_4h.rsi_14 if ind_4h else None,
        h4_atr=ind_4h.atr_14 if ind_4h else None,
        h4_volume_ratio=ind_4h.volume_ratio if ind_4h else None,
        h1_close=candle_1h.close if candle_1h else None,
        h1_ema_20=ind_1h.ema_20 if ind_1h else None,
        h1_macd_hist=ind_1h.macd_histogram if ind_1h else None,
        h1_rsi=ind_1h.rsi_14 if ind_1h else None,
        h1_volume_ratio=ind_1h.volume_ratio if ind_1h else None,
        market_regime=regime,
    )

    db.add(snapshot)
    return snapshot


def record_executed_outcome(trade: PaperTrade, signal: Signal, db: Session) -> TradeOutcome:
    """Record the outcome of an executed paper trade."""
    existing = db.query(TradeOutcome).filter_by(signal_uid=signal.signal_uid).first()
    if existing:
        return existing

    # Calculate R multiple (no stop -> R is undefined)
    risk_per_unit = (abs(signal.entry_price - signal.stop_loss)
                     if signal.stop_loss is not None else 0.0)
    r_multiple = None
    if risk_per_unit > 0 and trade.net_pnl is not None:
        r_multiple = trade.net_pnl / (risk_per_unit * trade.quantity)

    # Get market regime from feature snapshot
    snapshot = db.query(FeatureSnapshot).filter_by(signal_uid=signal.signal_uid).first()

    outcome = TradeOutcome(
        signal_uid=signal.signal_uid,
        trade_uid=trade.trade_uid,
        symbol=signal.symbol,
        population="EXECUTED",
        direction=signal.direction,
        strategy_version=signal.strategy_version,
        entry_price=trade.actual_entry,
        exit_price=trade.exit_price,
        stop_loss=trade.stop_loss,
        take_profit=trade.take_profit,
        exit_reason=trade.exit_reason,
        gross_pnl=trade.gross_pnl,
        net_pnl=trade.net_pnl,
        total_fees=trade.total_fees,
        r_multiple=round(r_multiple, 4) if r_multiple is not None else None,
        hold_duration_hours=trade.hold_duration_hours,
        market_regime=snapshot.market_regime if snapshot else None,
        setup_type="TREND_PULLBACK" if signal.stop_loss is not None else "SMA_TREND",
        score_total=signal.score_total,
        score_trend=signal.score_trend,
        score_pullback=signal.score_pullback,
        score_momentum=signal.score_momentum,
        score_volume=signal.score_volume,
        is_hypothetical=False,
    )

    db.add(outcome)
    return outcome


def record_hypothetical_outcome(
    signal: Signal,
    db: Session,
) -> TradeOutcome | None:
    """
    For WATCHLIST and REJECTED signals, track what would have happened.
    Uses candle data after the signal to determine hypothetical outcome.
    """
    existing = db.query(TradeOutcome).filter_by(signal_uid=signal.signal_uid).first()
    if existing:
        return existing

    # Get candles after signal creation to determine hypothetical outcome
    candles = (
        db.query(OHLCVCandle)
        .filter(
            OHLCVCandle.symbol == signal.symbol,
            OHLCVCandle.timeframe == "1h",
            OHLCVCandle.open_time > signal.created_at,
        )
        .order_by(OHLCVCandle.open_time.asc())
        .limit(96)  # 4 days of 1H candles
        .all()
    )

    if not candles:
        return None  # Not enough data yet

    # Simulate: would SL or TP have been hit?
    exit_price = None
    exit_reason = None
    exit_candle = None

    has_levels = signal.stop_loss is not None and signal.take_profit is not None
    for candle in candles if has_levels else []:
        sl_hit = False
        tp_hit = False

        if signal.direction == "LONG":
            sl_hit = candle.low <= signal.stop_loss
            tp_hit = candle.high >= signal.take_profit
        else:
            sl_hit = candle.high >= signal.stop_loss
            tp_hit = candle.low <= signal.take_profit

        # Conservative: SL first if both hit in same candle
        if sl_hit:
            exit_price = signal.stop_loss
            exit_reason = "HYPOTHETICAL_SL"
            exit_candle = candle
            break
        elif tp_hit:
            exit_price = signal.take_profit
            exit_reason = "HYPOTHETICAL_TP"
            exit_candle = candle
            break

    if exit_price is None:
        # Neither SL nor TP hit within 4 days
        exit_price = candles[-1].close
        exit_reason = "HYPOTHETICAL_EXPIRED"
        exit_candle = candles[-1]

    # Calculate hypothetical PnL (no fees for hypothetical)
    if signal.direction == "LONG":
        gross_pnl = (exit_price - signal.entry_price) * signal.position_size_qty
    else:
        gross_pnl = (signal.entry_price - exit_price) * signal.position_size_qty

    risk_per_unit = abs(signal.entry_price - signal.stop_loss) if has_levels else 0.0
    r_multiple = gross_pnl / (risk_per_unit * signal.position_size_qty) if risk_per_unit > 0 else None

    hold_hours = (exit_candle.open_time - signal.created_at).total_seconds() / 3600

    population = "WATCHLIST" if signal.status == "WATCHLIST" else "REJECTED"
    snapshot = db.query(FeatureSnapshot).filter_by(signal_uid=signal.signal_uid).first()

    outcome = TradeOutcome(
        signal_uid=signal.signal_uid,
        trade_uid=None,
        symbol=signal.symbol,
        population=population,
        direction=signal.direction,
        strategy_version=signal.strategy_version,
        entry_price=signal.entry_price,
        exit_price=round(exit_price, 2),
        stop_loss=signal.stop_loss,
        take_profit=signal.take_profit,
        exit_reason=exit_reason,
        gross_pnl=round(gross_pnl, 4),
        net_pnl=round(gross_pnl, 4),  # No fees for hypothetical
        total_fees=0,
        r_multiple=round(r_multiple, 4) if r_multiple is not None else None,
        hold_duration_hours=round(hold_hours, 2),
        market_regime=snapshot.market_regime if snapshot else None,
        setup_type="TREND_PULLBACK" if has_levels else "SMA_TREND",
        rejection_reason=signal.rejection_reason,
        score_total=signal.score_total,
        score_trend=signal.score_trend,
        score_pullback=signal.score_pullback,
        score_momentum=signal.score_momentum,
        score_volume=signal.score_volume,
        is_hypothetical=True,
    )

    db.add(outcome)
    return outcome


def process_all_pending_outcomes():
    """Process outcomes for all closed trades and mature signals."""
    db = SessionLocal()
    try:
        # 1. Executed trades without outcomes
        closed_trades = (
            db.query(PaperTrade)
            .filter(PaperTrade.status.like("CLOSED_%"))
            .all()
        )
        for trade in closed_trades:
            existing = db.query(TradeOutcome).filter_by(signal_uid=trade.signal_uid).first()
            if existing:
                continue
            signal = db.query(Signal).filter_by(signal_uid=trade.signal_uid).first()
            if signal:
                capture_feature_snapshot(signal, db)
                record_executed_outcome(trade, signal, db)
                logger.info("Recorded executed outcome", signal_uid=trade.signal_uid)

        # 2. Watchlist and rejected signals without outcomes (older than 4 days)
        from datetime import timedelta
        cutoff = datetime.now(timezone.utc) - timedelta(days=4)
        pending_signals = (
            db.query(Signal)
            .filter(
                Signal.status.in_(["WATCHLIST", "REJECT"]),
                Signal.created_at < cutoff,
            )
            .all()
        )
        for signal in pending_signals:
            existing = db.query(TradeOutcome).filter_by(signal_uid=signal.signal_uid).first()
            if existing:
                continue
            capture_feature_snapshot(signal, db)
            outcome = record_hypothetical_outcome(signal, db)
            if outcome:
                logger.info("Recorded hypothetical outcome",
                           signal_uid=signal.signal_uid, population=outcome.population)

        db.commit()
        logger.info("Outcome processing complete")

    except Exception as e:
        db.rollback()
        logger.error("Outcome processing failed", error=str(e))
    finally:
        db.close()
