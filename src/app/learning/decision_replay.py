"""
Decision Replay — reconstruct any historical signal showing full context.

For each signal, shows:
- Chart/indicator snapshot as known at signal time
- Strategy version and score explanation
- Proposal, watchlist, or rejection reason
- Whether the user approved it
- Simulated execution and costs (if applicable)
- Subsequent price evolution and outcome

CRITICAL: Never display future data as if known at decision time.
"""

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import (
    FeatureSnapshot,
    OHLCVCandle,
    PaperTrade,
    Signal,
    StrategyConfig,
    TradeOutcome,
)

logger = structlog.get_logger()


def replay_signal(signal_uid: str) -> dict | None:
    """
    Reconstruct the full decision context for a historical signal.
    Returns all data needed for the Decision Replay view.
    """
    db = SessionLocal()
    try:
        signal = db.query(Signal).filter_by(signal_uid=signal_uid).first()
        if not signal:
            return None

        # 1. Signal details (what was proposed)
        signal_data = {
            "signal_uid": signal.signal_uid,
            "symbol": signal.symbol,
            "direction": signal.direction,
            "status": signal.status,
            "created_at": signal.created_at.isoformat(),
            "strategy_version": signal.strategy_version,
            "score": {
                "total": signal.score_total,
                "trend": signal.score_trend,
                "pullback": signal.score_pullback,
                "momentum": signal.score_momentum,
                "volume": signal.score_volume,
                "rr": signal.score_rr,
            },
            "trade_plan": {
                "entry_price": signal.entry_price,
                "stop_loss": signal.stop_loss,
                "take_profit": signal.take_profit,
                "position_size_usdt": signal.position_size_usdt,
                "position_size_qty": signal.position_size_qty,
                "planned_rr": signal.planned_rr,
                "risk_usdt": signal.risk_usdt,
            },
            "setup_description": signal.setup_description,
            "trend_1d": signal.trend_1d,
            "trend_4h": signal.trend_4h,
        }

        # 2. Decision (what the user did)
        decision_data = {
            "approval_status": signal.approval_status,
            "approved_by": signal.approved_by,
            "approval_note": signal.approval_note,
            "approved_at": signal.approved_at.isoformat() if signal.approved_at else None,
            "rejection_reason": signal.rejection_reason,
        }

        # 3. Feature snapshot at signal time (NO future data)
        snapshot = db.query(FeatureSnapshot).filter_by(signal_uid=signal_uid).first()
        snapshot_data = None
        if snapshot:
            snapshot_data = {
                "snapshot_time": snapshot.snapshot_time.isoformat(),
                "market_regime": snapshot.market_regime,
                "d1": {
                    "close": snapshot.d1_close,
                    "ema_20": snapshot.d1_ema_20,
                    "ema_50": snapshot.d1_ema_50,
                    "ema_200": snapshot.d1_ema_200,
                    "rsi": snapshot.d1_rsi,
                    "atr": snapshot.d1_atr,
                },
                "h4": {
                    "close": snapshot.h4_close,
                    "ema_20": snapshot.h4_ema_20,
                    "ema_50": snapshot.h4_ema_50,
                    "rsi": snapshot.h4_rsi,
                    "atr": snapshot.h4_atr,
                    "volume_ratio": snapshot.h4_volume_ratio,
                },
                "h1": {
                    "close": snapshot.h1_close,
                    "ema_20": snapshot.h1_ema_20,
                    "macd_hist": snapshot.h1_macd_hist,
                    "rsi": snapshot.h1_rsi,
                    "volume_ratio": snapshot.h1_volume_ratio,
                },
            }

        # 4. Candles at signal time (for chart reconstruction)
        # Get candles BEFORE signal time only
        candles_before = _get_candles_at_signal_time(
            db, signal.symbol, "1h", signal.created_at, lookback_hours=48
        )

        # 5. Execution (if it was traded)
        trade = db.query(PaperTrade).filter_by(signal_uid=signal_uid).first()
        execution_data = None
        if trade:
            execution_data = {
                "trade_uid": trade.trade_uid,
                "status": trade.status,
                "actual_entry": trade.actual_entry,
                "entry_slippage": trade.entry_slippage,
                "entry_fee": trade.entry_fee,
                "entry_time": trade.entry_time.isoformat(),
                "exit_price": trade.exit_price,
                "exit_time": trade.exit_time.isoformat() if trade.exit_time else None,
                "exit_reason": trade.exit_reason,
                "net_pnl": trade.net_pnl,
                "net_pnl_pct": trade.net_pnl_pct,
                "realized_rr": trade.realized_rr,
                "total_fees": trade.total_fees,
                "hold_duration_hours": trade.hold_duration_hours,
            }

        # 6. Outcome (actual or hypothetical)
        outcome = db.query(TradeOutcome).filter_by(signal_uid=signal_uid).first()
        outcome_data = None
        if outcome:
            outcome_data = {
                "population": outcome.population,
                "is_hypothetical": outcome.is_hypothetical,
                "exit_price": outcome.exit_price,
                "exit_reason": outcome.exit_reason,
                "net_pnl": outcome.net_pnl,
                "r_multiple": outcome.r_multiple,
                "market_regime": outcome.market_regime,
                "hold_duration_hours": outcome.hold_duration_hours,
            }

        # 7. Subsequent price evolution (AFTER the signal — clearly marked as hindsight)
        candles_after = _get_candles_after_signal(
            db, signal.symbol, "1h", signal.created_at, lookahead_hours=96
        )

        # 8. Strategy config at that version
        config = db.query(StrategyConfig).filter_by(version=signal.strategy_version).first()
        config_data = None
        if config:
            config_data = {
                "version": config.version,
                "name": config.name,
                "risk_per_trade_pct": config.risk_per_trade_pct,
                "min_reward_risk_ratio": config.min_reward_risk_ratio,
                "reject_below": config.reject_below,
                "watchlist_below": config.watchlist_below,
                "strong_above": config.strong_above,
            }

        return {
            "signal": signal_data,
            "decision": decision_data,
            "feature_snapshot": snapshot_data,
            "candles_at_signal_time": candles_before,
            "execution": execution_data,
            "outcome": outcome_data,
            "subsequent_price_evolution": {
                "_note": "HINDSIGHT ONLY — this data was NOT available at decision time",
                "candles": candles_after,
            },
            "strategy_config": config_data,
        }

    finally:
        db.close()


def _get_candles_at_signal_time(
    db: Session,
    symbol: str,
    timeframe: str,
    signal_time: datetime,
    lookback_hours: int = 48,
) -> list[dict]:
    """Get candles BEFORE signal time for chart reconstruction."""
    start = signal_time - timedelta(hours=lookback_hours)
    candles = (
        db.query(OHLCVCandle)
        .filter(
            OHLCVCandle.symbol == symbol,
            OHLCVCandle.timeframe == timeframe,
            OHLCVCandle.open_time >= start,
            OHLCVCandle.open_time <= signal_time,
        )
        .order_by(OHLCVCandle.open_time.asc())
        .all()
    )
    return [
        {
            "open_time": c.open_time.isoformat(),
            "open": c.open, "high": c.high, "low": c.low, "close": c.close,
            "volume": c.volume,
        }
        for c in candles
    ]


def _get_candles_after_signal(
    db: Session,
    symbol: str,
    timeframe: str,
    signal_time: datetime,
    lookahead_hours: int = 96,
) -> list[dict]:
    """Get candles AFTER signal time for outcome visualization. Clearly marked as hindsight."""
    end = signal_time + timedelta(hours=lookahead_hours)
    candles = (
        db.query(OHLCVCandle)
        .filter(
            OHLCVCandle.symbol == symbol,
            OHLCVCandle.timeframe == timeframe,
            OHLCVCandle.open_time > signal_time,
            OHLCVCandle.open_time <= end,
        )
        .order_by(OHLCVCandle.open_time.asc())
        .all()
    )
    return [
        {
            "open_time": c.open_time.isoformat(),
            "open": c.open, "high": c.high, "low": c.low, "close": c.close,
            "volume": c.volume,
        }
        for c in candles
    ]


def list_replayable_signals(
    symbol: str | None = None,
    limit: int = 50,
) -> list[dict]:
    """List signals that can be replayed, with basic context."""
    db = SessionLocal()
    try:
        query = db.query(Signal).order_by(Signal.created_at.desc())
        if symbol:
            query = query.filter_by(symbol=symbol.upper())
        signals = query.limit(limit).all()

        results = []
        for s in signals:
            has_outcome = db.query(TradeOutcome).filter_by(signal_uid=s.signal_uid).first() is not None
            has_trade = db.query(PaperTrade).filter_by(signal_uid=s.signal_uid).first() is not None

            results.append({
                "signal_uid": s.signal_uid,
                "symbol": s.symbol,
                "direction": s.direction,
                "status": s.status,
                "approval_status": s.approval_status,
                "score": s.score_total,
                "created_at": s.created_at.isoformat(),
                "has_trade": has_trade,
                "has_outcome": has_outcome,
            })

        return results
    finally:
        db.close()
