"""
Main strategy engine — orchestrates multi-timeframe analysis and signal generation.
Trend Following + Pullback hypothesis.

Flow:
1. Load latest indicators for all timeframes
2. Detect 1D trend
3. Detect 4H pullback
4. Confirm 1H entry
5. Calculate entry/stop/target/sizing
6. Score and classify signal
7. Store signal (never duplicates)
"""

import hashlib
from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy.orm import Session

from app.collector.validator import check_data_freshness
from app.database.database import SessionLocal
from app.database.models import (
    DataFreshness,
    Indicator,
    OHLCVCandle,
    PaperTrade,
    Signal,
    StrategyConfig,
)
from app.learning.outcome_collector import capture_feature_snapshot
from app.strategy.rules import cap_quantity as rule_cap_quantity
from app.strategy.rules import position_size as rule_position_size
from app.strategy.rules import stop_distance as rule_stop_distance
from app.strategy.rules import in_cooldown, volume_ok
from app.strategy.sma_trend import is_sma_trend, scan_sma_trend
from app.strategy.signal_scorer import ScoreThresholds, ScoreWeights, score_signal
from app.strategy.trend_detector import (
    confirm_entry_1h,
    detect_pullback_4h,
    detect_trend_1d,
)


logger = structlog.get_logger()

ACTIONABLE_STATUSES = ("TRADE_PROPOSAL", "STRONG_PROPOSAL")

# Indicator fields the detectors/scorer rely on; NULL means warm-up is incomplete
REQUIRED_INDICATORS = (
    "ema_20", "ema_50", "ema_200", "rsi_14", "macd_line", "macd_signal",
    "macd_histogram", "atr_14", "volume_ratio",
)


def _get_latest_indicators(db: Session, symbol: str, timeframe: str) -> dict | None:
    """Get the most recent indicator row for a symbol/timeframe."""
    row = (
        db.query(Indicator)
        .filter_by(symbol=symbol, timeframe=timeframe)
        .order_by(Indicator.open_time.desc())
        .first()
    )
    if not row:
        return None

    # Also get the matching candle for close price
    candle = (
        db.query(OHLCVCandle)
        .filter_by(symbol=symbol, timeframe=timeframe, open_time=row.open_time, is_closed=True)
        .first()
    )

    return {
        "open_time": row.open_time,
        "close": candle.close if candle else None,
        "high": candle.high if candle else None,
        "low": candle.low if candle else None,
        "open": candle.open if candle else None,
        "volume": candle.volume if candle else None,
        "ema_20": row.ema_20,
        "ema_50": row.ema_50,
        "ema_200": row.ema_200,
        "rsi_14": row.rsi_14,
        "macd_line": row.macd_line,
        "macd_signal": row.macd_signal,
        "macd_histogram": row.macd_histogram,
        "atr_14": row.atr_14,
        "atr_percent": row.atr_percent,
        "volume_ratio": row.volume_ratio,
    }


def _get_active_strategy(db: Session) -> StrategyConfig | None:
    """Get the current active strategy configuration."""
    return (
        db.query(StrategyConfig)
        .filter_by(is_active=True)
        .order_by(StrategyConfig.version.desc())
        .first()
    )


def _check_all_data_fresh(db: Session, symbol: str) -> bool:
    """Check if all required timeframes have fresh data. Stale data blocks signals."""
    for tf in ["1d", "4h", "1h"]:
        freshness = db.query(DataFreshness).filter_by(symbol=symbol, timeframe=tf).first()
        if not freshness:
            logger.warning("No data freshness record", symbol=symbol, timeframe=tf)
            return False
        result = check_data_freshness(freshness.latest_closed_open_time, tf)
        if not result["is_fresh"]:
            logger.warning("Stale data blocks signal generation", symbol=symbol, timeframe=tf, **result)
            return False
    return True


def _generate_signal_uid(symbol: str, timeframe: str, open_time: datetime, strategy_version: int) -> str:
    """Generate a deterministic unique ID to prevent duplicate signals."""
    raw = f"{symbol}:{timeframe}:{open_time.isoformat()}:v{strategy_version}"
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


def _calculate_trade_plan(
    direction: str,
    price: float,
    atr: float,
    config: StrategyConfig,
    portfolio_equity: float,
    atr_4h: float | None = None,
) -> dict | None:
    """
    Calculate entry, stop-loss, take-profit, position size.

    Uses ATR-based stops (app.strategy.rules, shared with backtests):
    - Stop: config.stop_atr_multiplier x ATR(config.stop_atr_timeframe) from entry
      (default 1.5 x ATR(1h))
    - Target: stop_distance * min_reward_risk_ratio from entry
    """
    if price <= 0:
        return None

    stop_distance = rule_stop_distance(config, atr, atr_4h)
    if stop_distance is None:
        return None

    if direction == "LONG":
        entry = price
        stop_loss = entry - stop_distance
        take_profit = entry + (stop_distance * config.min_reward_risk_ratio)
    else:  # SHORT
        entry = price
        stop_loss = entry + stop_distance
        take_profit = entry - (stop_distance * config.min_reward_risk_ratio)

    if stop_loss <= 0 or take_profit <= 0:
        return None

    # Position size from risk, capped at max_position_pct of equity (shared rule)
    risk_per_unit = abs(entry - stop_loss)
    if risk_per_unit <= 0:
        return None

    quantity, _ = rule_position_size(config, portfolio_equity, risk_per_unit)
    quantity = rule_cap_quantity(config, portfolio_equity, quantity, entry)
    risk_usdt = quantity * risk_per_unit
    notional = quantity * entry

    # Planned R:R
    reward = abs(take_profit - entry)
    planned_rr = reward / risk_per_unit if risk_per_unit > 0 else 0

    return {
        "entry_price": round(entry, 2),
        "stop_loss": round(stop_loss, 2),
        "take_profit": round(take_profit, 2),
        "position_size_usdt": round(notional, 2),
        "position_size_qty": round(quantity, 6),
        "planned_rr": round(planned_rr, 2),
        "risk_usdt": round(risk_usdt, 2),
    }


def scan_for_signals(symbol: str) -> list[dict]:
    """
    Run the full strategy scan for a symbol.
    Returns list of generated signal summaries.
    """
    db = SessionLocal()
    try:
        # Check data freshness — stale data blocks signals
        if not _check_all_data_fresh(db, symbol):
            return [{"symbol": symbol, "status": "BLOCKED", "reason": "stale data"}]

        # Get active strategy config
        config = _get_active_strategy(db)
        if not config:
            return [{"symbol": symbol, "status": "BLOCKED", "reason": "no active strategy config"}]
        if is_sma_trend(config):
            return [scan_sma_trend(db, symbol, config)]

        # Load latest indicators for each timeframe
        ind_1d = _get_latest_indicators(db, symbol, "1d")
        ind_4h = _get_latest_indicators(db, symbol, "4h")
        ind_1h = _get_latest_indicators(db, symbol, "1h")

        if not all([ind_1d, ind_4h, ind_1h]):
            missing = [tf for tf, ind in [("1d", ind_1d), ("4h", ind_4h), ("1h", ind_1h)] if not ind]
            return [{"symbol": symbol, "status": "BLOCKED", "reason": f"missing indicators: {missing}"}]

        # The indicators themselves (not just the candles) must be recent and closed
        for tf, ind in [("1d", ind_1d), ("4h", ind_4h), ("1h", ind_1h)]:
            fresh = check_data_freshness(ind["open_time"], tf)
            if not fresh["is_fresh"]:
                return [{"symbol": symbol, "status": "BLOCKED", "reason": f"stale indicators ({tf})"}]
            warming = [k for k in REQUIRED_INDICATORS if ind.get(k) is None]
            if warming or ind.get("close") is None:
                return [{"symbol": symbol, "status": "BLOCKED",
                         "reason": f"indicator warm-up incomplete ({tf}): {warming or ['close']}"}]

        # 1. Detect 1D trend
        trend_1d = detect_trend_1d(ind_1d)
        logger.info("Trend detected", symbol=symbol, **{"trend": trend_1d.description})

        if trend_1d.direction == "NEUTRAL":
            return [{"symbol": symbol, "status": "NO_SIGNAL", "reason": "neutral 1D trend"}]

        # 2. Detect 4H pullback
        pullback_4h = detect_pullback_4h(ind_4h, trend_1d)
        logger.info("Pullback check", symbol=symbol, **{"pullback": pullback_4h.description})

        if not pullback_4h.is_pullback:
            return [{"symbol": symbol, "status": "NO_SIGNAL", "reason": "no 4H pullback detected"}]

        # 3. Confirm 1H entry
        entry_1h = confirm_entry_1h(ind_1h, trend_1d)
        logger.info("Entry confirmation", symbol=symbol, **{"entry": entry_1h.description})

        # 4. Calculate trade plan
        direction = "LONG" if trend_1d.direction == "UP" else "SHORT"
        atr_1h = ind_1h["atr_14"]
        current_price = ind_1h["close"]

        if getattr(config, "cooldown_hours", None):
            last_exit = (db.query(PaperTrade.exit_time)
                         .filter(PaperTrade.symbol == symbol, PaperTrade.exit_time.isnot(None))
                         .order_by(PaperTrade.exit_time.desc()).first())
            last_exit_time = last_exit[0] if last_exit else None
            if last_exit_time is not None and last_exit_time.tzinfo is None:
                last_exit_time = last_exit_time.replace(tzinfo=timezone.utc)
            decision_time = ind_1h["open_time"] + timedelta(hours=1)
            if decision_time.tzinfo is None:
                decision_time = decision_time.replace(tzinfo=timezone.utc)
            if in_cooldown(config, last_exit_time, decision_time):
                return [{"symbol": symbol, "status": "NO_SIGNAL",
                         "reason": f"cooldown {config.cooldown_hours}h after the last exit"}]

        if not volume_ok(config, ind_1h.get("volume_ratio")):
            return [{"symbol": symbol, "status": "NO_SIGNAL",
                     "reason": f"1h volume ratio below {config.min_volume_ratio}"}]

        trade_plan = _calculate_trade_plan(
            direction=direction,
            price=current_price,
            atr=atr_1h,
            config=config,
            portfolio_equity=config.paper_equity,
            atr_4h=ind_4h.get("atr_14"),
        )

        if not trade_plan:
            return [{"symbol": symbol, "status": "NO_SIGNAL", "reason": "invalid trade plan calculation"}]

        # 5. Score the signal
        weights = ScoreWeights(
            trend=config.weight_trend,
            pullback=config.weight_pullback,
            momentum=config.weight_momentum,
            volume=config.weight_volume,
            rr=config.weight_rr,
        )
        thresholds = ScoreThresholds(
            reject_below=config.reject_below,
            watchlist_below=config.watchlist_below,
            strong_above=config.strong_above,
        )

        signal_score = score_signal(
            trend_1d=trend_1d,
            pullback_4h=pullback_4h,
            entry_1h=entry_1h,
            planned_rr=trade_plan["planned_rr"],
            volume_ratio=ind_1h.get("volume_ratio"),
            weights=weights,
            thresholds=thresholds,
        )

        logger.info("Signal scored", symbol=symbol, **{"score": signal_score.description})

        # 6. Generate unique ID and check for duplicates
        trigger_time = ind_1h["open_time"]
        signal_uid = _generate_signal_uid(symbol, "1h", trigger_time, config.version)

        existing = db.query(Signal).filter_by(signal_uid=signal_uid).first()
        if existing:
            return [{"symbol": symbol, "status": "DUPLICATE", "signal_uid": signal_uid}]

        # 7. Decide whether a human can act on it at all
        if signal_score.status not in ACTIONABLE_STATUSES:
            approval_status = "NOT_ACTIONABLE"
            not_actionable_reason = f"Score class {signal_score.status} is not approvable"
        elif direction == "SHORT" and not config.allow_short:
            approval_status = "NOT_ACTIONABLE"
            not_actionable_reason = "SHORT is not executable on Spot (allow_short=false)"
        else:
            approval_status = "PENDING"
            not_actionable_reason = None

        # 8. Store the signal together with its feature snapshot (same transaction)
        created_at = datetime.now(timezone.utc)
        signal = Signal(
            signal_uid=signal_uid,
            strategy_version=config.version,
            symbol=symbol,
            direction=direction,
            status=signal_score.status,
            score_total=signal_score.total,
            score_trend=signal_score.trend,
            score_pullback=signal_score.pullback,
            score_momentum=signal_score.momentum,
            score_volume=signal_score.volume,
            score_rr=signal_score.rr,
            entry_price=trade_plan["entry_price"],
            stop_loss=trade_plan["stop_loss"],
            take_profit=trade_plan["take_profit"],
            position_size_usdt=trade_plan["position_size_usdt"],
            position_size_qty=trade_plan["position_size_qty"],
            planned_rr=trade_plan["planned_rr"],
            risk_usdt=trade_plan["risk_usdt"],
            trend_1d=trend_1d.direction,
            trend_4h="PULLBACK" if pullback_4h.is_pullback else "NONE",
            setup_description=(
                f"{trend_1d.description}\n{pullback_4h.description}\n{entry_1h.description}"
            ),
            trigger_timeframe="1h",
            trigger_open_time=trigger_time,
            approval_status=approval_status,
            rejection_reason=not_actionable_reason,
            created_at=created_at,
            expires_at=created_at + timedelta(hours=4),
        )
        db.add(signal)
        db.flush()
        capture_feature_snapshot(signal, db)
        db.commit()

        summary = {
            "symbol": symbol,
            "signal_uid": signal_uid,
            "direction": direction,
            "status": signal_score.status,
            "approval_status": approval_status,
            "score": signal_score.total,
            "entry": trade_plan["entry_price"],
            "stop_loss": trade_plan["stop_loss"],
            "take_profit": trade_plan["take_profit"],
            "planned_rr": trade_plan["planned_rr"],
            "risk_usdt": trade_plan["risk_usdt"],
        }

        logger.info("Signal generated", **summary)
        return [summary]

    except Exception as e:
        db.rollback()
        logger.error("Strategy scan failed", symbol=symbol, error=str(e))
        return [{"symbol": symbol, "status": "ERROR", "reason": str(e)}]
    finally:
        db.close()


def scan_all_symbols() -> list[dict]:
    """Scan all symbols for signals."""
    from app.collector.collector_service import SYMBOLS
    results = []
    for symbol in SYMBOLS:
        results.extend(scan_for_signals(symbol))
    return results


def ensure_default_strategy_config():
    """Create the default v1 strategy config if none exists."""
    db = SessionLocal()
    try:
        existing = db.query(StrategyConfig).first()
        if not existing:
            config = StrategyConfig(
                version=1,
                name="Trend Following + Pullback v1",
                description="Initial hypothesis: multi-timeframe trend detection with pullback entry",
                paper_equity=10000.0,
                risk_per_trade_pct=0.5,
                max_concurrent_positions=4,
                min_reward_risk_ratio=2.0,
                maker_fee_pct=0.1,
                taker_fee_pct=0.1,
                slippage_pct=0.05,
                reject_below=40.0,
                watchlist_below=60.0,
                strong_above=80.0,
                weight_trend=25.0,
                weight_pullback=25.0,
                weight_momentum=20.0,
                weight_volume=15.0,
                weight_rr=15.0,
                is_active=True,
            )
            db.add(config)
            db.commit()
            logger.info("Default strategy config v1 created")
    finally:
        db.close()
