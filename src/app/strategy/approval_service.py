"""
Human approval service — every trade proposal requires explicit user approval.
No signal can be executed without going through this gate.
"""

from datetime import datetime, timezone

import structlog
from sqlalchemy import text

from app.database.database import SessionLocal
from app.database.models import Signal, StrategyConfig, SystemEvent
from app.strategy.paper_executor import execute_paper_entry
from app.strategy.risk_manager import check_risk

logger = structlog.get_logger()


def get_pending_signals() -> list[dict]:
    """Get all signals awaiting human approval."""
    db = SessionLocal()
    try:
        signals = (
            db.query(Signal)
            .filter(
                Signal.approval_status == "PENDING",
                Signal.status.in_(ACTIONABLE_STATUSES),
                (Signal.expires_at.is_(None)) | (Signal.expires_at > datetime.now(timezone.utc)),
            )
            .order_by(Signal.created_at.desc())
            .all()
        )

        return [
            {
                "signal_uid": s.signal_uid,
                "symbol": s.symbol,
                "direction": s.direction,
                "status": s.status,
                "score": s.score_total,
                "entry_price": s.entry_price,
                "stop_loss": s.stop_loss,
                "take_profit": s.take_profit,
                "planned_rr": s.planned_rr,
                "risk_usdt": s.risk_usdt,
                "position_size_usdt": s.position_size_usdt,
                "position_size_qty": s.position_size_qty,
                "approval_status": s.approval_status,
                "trend_1d": s.trend_1d,
                "setup_description": s.setup_description,
                "created_at": s.created_at.isoformat(),
                "expires_at": s.expires_at.isoformat() if s.expires_at else None,
            }
            for s in signals
        ]
    finally:
        db.close()


# Serializes every approval so risk checks (max positions, aggregate risk) see the
# effect of the previous approval. Arbitrary app-wide constant for pg_advisory_xact_lock.
APPROVAL_LOCK_KEY = 0x41495F415050  # "AI_APP"

ACTIONABLE_STATUSES = ("TRADE_PROPOSAL", "STRONG_PROPOSAL")


def approve_signal(signal_uid: str, approved_by: str = "user", note: str | None = None,
                   order_type: str = "MARKET", limit_price: float | None = None) -> dict:
    """
    Approve a signal for paper execution.

    Guarantees:
    - Only PENDING, unexpired TRADE_PROPOSAL / STRONG_PROPOSAL signals can be approved.
    - Approvals are serialized (advisory lock + row lock), so concurrent requests cannot
      execute the same signal twice or jointly exceed portfolio risk limits.
      paper_trades.signal_uid is UNIQUE as a database-level backstop.
    - The signal is marked APPROVED only after the paper trade exists. If the simulated
      order is rejected (stale data, no order book, price beyond levels, no fill, no cash)
      or execution fails, the signal stays PENDING and can be retried; the rejected order
      is kept in paper_orders with its reason.
    """
    db = SessionLocal()
    try:
        db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": APPROVAL_LOCK_KEY})
        signal = (
            db.query(Signal)
            .filter_by(signal_uid=signal_uid)
            .with_for_update()
            .first()
        )
        if not signal:
            return {"error": "Signal not found", "signal_uid": signal_uid, "code": "NOT_FOUND"}

        if signal.approval_status != "PENDING":
            return {"error": f"Signal already {signal.approval_status}", "signal_uid": signal_uid,
                    "code": "CONFLICT"}

        if signal.status not in ACTIONABLE_STATUSES:
            return {"error": f"Signal with score class {signal.status} cannot be approved",
                    "signal_uid": signal_uid, "code": "NOT_ACTIONABLE"}

        # Check if expired
        if signal.expires_at and signal.expires_at < datetime.now(timezone.utc):
            signal.approval_status = "EXPIRED"
            db.commit()
            return {"error": "Signal expired", "signal_uid": signal_uid, "code": "EXPIRED"}

        # Get active strategy config
        config = (
            db.query(StrategyConfig)
            .filter_by(is_active=True)
            .order_by(StrategyConfig.version.desc())
            .first()
        )
        if not config:
            return {"error": "No active strategy config", "code": "NO_CONFIG"}

        if signal.direction == "SHORT" and not config.allow_short:
            signal.approval_status = "NOT_ACTIONABLE"
            signal.rejection_reason = "SHORT is not executable on Spot (allow_short=false)"
            db.commit()
            return {"error": signal.rejection_reason, "signal_uid": signal_uid, "code": "NOT_ACTIONABLE"}

        # Run risk checks
        risk_check = check_risk(signal, config)
        if not risk_check.approved:
            signal.approval_status = "REJECTED"
            signal.rejection_reason = f"Risk check failed: {risk_check.reason}"
            signal.approved_at = datetime.now(timezone.utc)
            db.add(SystemEvent(
                event_type="signal_risk_rejected",
                source="approval_service",
                message=f"{signal.symbol} {signal.direction}: {risk_check.reason}",
            ))
            db.commit()
            return {
                "status": "REJECTED",
                "reason": risk_check.reason,
                "signal_uid": signal_uid,
                "risk_check": {
                    "current_equity": risk_check.current_equity,
                    "open_positions": risk_check.open_positions,
                    "aggregate_risk": risk_check.aggregate_risk_usdt,
                },
            }

        # Execute paper entry first; only then record the approval
        result = execute_paper_entry(signal, config, order_type=order_type, limit_price=limit_price)
        trade = result.trade
        if not trade:
            db.rollback()
            if result.code == "EXECUTION_FAILED" or result.order is None:
                return {
                    "status": "EXECUTION_FAILED",
                    "error": f"Paper execution failed ({result.reason}); signal left PENDING and can be retried",
                    "signal_uid": signal_uid,
                    "code": "EXECUTION_FAILED" if result.code != "BAD_ORDER" else "BAD_ORDER",
                }
            return {
                "status": "ORDER_REJECTED",
                "error": f"Simulated order rejected: {result.code} - {result.reason}",
                "reason": result.reason,
                "order_code": result.code,
                "order_uid": result.order.order_uid,
                "signal_uid": signal_uid,
                "code": "ORDER_REJECTED",
            }

        signal.approval_status = "APPROVED"
        signal.approved_by = approved_by
        signal.approval_note = note
        signal.approved_at = datetime.now(timezone.utc)
        db.add(SystemEvent(
            event_type="signal_approved",
            source="approval_service",
            message=f"{signal.symbol} {signal.direction} approved by {approved_by}, trade {trade.trade_uid}",
        ))
        db.commit()

        return {
            "status": "APPROVED_AND_EXECUTED",
            "signal_uid": signal_uid,
            "trade_uid": trade.trade_uid,
            "symbol": trade.symbol,
            "direction": trade.direction,
            "entry": trade.actual_entry,
            "stop_loss": trade.stop_loss,
            "take_profit": trade.take_profit,
            "quantity": trade.quantity,
            "requested_quantity": trade.requested_quantity,
            "order_uid": trade.entry_order_uid,
            "order_status": result.order.status if result.order else None,
            "entry_mid": trade.entry_mid,
            "fee": trade.entry_fee,
            "entry_costs": {
                "fee": trade.entry_fee, "spread": trade.entry_spread_cost,
                "slippage": trade.entry_slippage_cost, "impact": trade.entry_impact_cost,
            },
        }

    except Exception as e:
        db.rollback()
        logger.error("Approval failed", signal_uid=signal_uid, error=str(e))
        return {"error": str(e), "code": "ERROR"}
    finally:
        db.close()


def expire_stale_signals(now: datetime | None = None) -> int:
    """Mark PENDING signals past expires_at as EXPIRED. Returns the number updated."""
    now = now or datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        updated = (
            db.query(Signal)
            .filter(
                Signal.approval_status == "PENDING",
                Signal.expires_at.isnot(None),
                Signal.expires_at < now,
            )
            .update({Signal.approval_status: "EXPIRED"}, synchronize_session=False)
        )
        db.commit()
        if updated:
            logger.info("Expired pending signals", count=updated)
        return updated
    finally:
        db.close()


def reject_signal(signal_uid: str, reason: str, rejected_by: str = "user") -> dict:
    """Reject a signal with a reason."""
    db = SessionLocal()
    try:
        signal = db.query(Signal).filter_by(signal_uid=signal_uid).with_for_update().first()
        if not signal:
            return {"error": "Signal not found", "code": "NOT_FOUND"}

        if signal.approval_status != "PENDING":
            return {"error": f"Signal already {signal.approval_status}", "code": "CONFLICT"}

        signal.approval_status = "REJECTED"
        signal.rejection_reason = reason
        signal.approved_by = rejected_by
        signal.approved_at = datetime.now(timezone.utc)

        db.add(SystemEvent(
            event_type="signal_rejected",
            source="approval_service",
            message=f"{signal.symbol} {signal.direction} rejected by {rejected_by}: {reason}",
        ))
        db.commit()

        return {
            "status": "REJECTED",
            "signal_uid": signal_uid,
            "reason": reason,
        }

    except Exception as e:
        db.rollback()
        logger.error("Rejection failed", signal_uid=signal_uid, error=str(e))
        return {"error": str(e)}
    finally:
        db.close()


def get_signal_history(
    symbol: str | None = None,
    limit: int = 50,
) -> list[dict]:
    """Get signal history with approval status."""
    db = SessionLocal()
    try:
        query = db.query(Signal).order_by(Signal.created_at.desc())
        if symbol:
            query = query.filter_by(symbol=symbol.upper())
        signals = query.limit(limit).all()

        return [
            {
                "signal_uid": s.signal_uid,
                "symbol": s.symbol,
                "direction": s.direction,
                "status": s.status,
                "approval_status": s.approval_status,
                "score": s.score_total,
                "entry_price": s.entry_price,
                "stop_loss": s.stop_loss,
                "take_profit": s.take_profit,
                "planned_rr": s.planned_rr,
                "rejection_reason": s.rejection_reason,
                "created_at": s.created_at.isoformat(),
                "approved_at": s.approved_at.isoformat() if s.approved_at else None,
            }
            for s in signals
        ]
    finally:
        db.close()
