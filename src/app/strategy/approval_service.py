"""
Human approval service — every trade proposal requires explicit user approval.
No signal can be executed without going through this gate.
"""

from datetime import datetime, timezone

import structlog
from sqlalchemy.orm import Session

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
                Signal.status.in_(["TRADE_PROPOSAL", "STRONG_PROPOSAL"]),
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
                "trend_1d": s.trend_1d,
                "setup_description": s.setup_description,
                "created_at": s.created_at.isoformat(),
                "expires_at": s.expires_at.isoformat() if s.expires_at else None,
            }
            for s in signals
        ]
    finally:
        db.close()


def approve_signal(signal_uid: str, approved_by: str = "user", note: str | None = None) -> dict:
    """
    Approve a signal for paper execution.
    Runs risk checks, then executes the paper entry if approved.
    """
    db = SessionLocal()
    try:
        signal = db.query(Signal).filter_by(signal_uid=signal_uid).first()
        if not signal:
            return {"error": "Signal not found", "signal_uid": signal_uid}

        if signal.approval_status != "PENDING":
            return {"error": f"Signal already {signal.approval_status}", "signal_uid": signal_uid}

        # Check if expired
        if signal.expires_at and signal.expires_at < datetime.now(timezone.utc):
            signal.approval_status = "REJECTED"
            signal.rejection_reason = "Signal expired before approval"
            db.commit()
            return {"error": "Signal expired", "signal_uid": signal_uid}

        # Get active strategy config
        config = (
            db.query(StrategyConfig)
            .filter_by(is_active=True)
            .order_by(StrategyConfig.version.desc())
            .first()
        )
        if not config:
            return {"error": "No active strategy config"}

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

        # Mark as approved
        signal.approval_status = "APPROVED"
        signal.approved_by = approved_by
        signal.approval_note = note
        signal.approved_at = datetime.now(timezone.utc)

        db.add(SystemEvent(
            event_type="signal_approved",
            source="approval_service",
            message=f"{signal.symbol} {signal.direction} approved by {approved_by}",
        ))
        db.commit()

        # Execute paper entry
        trade = execute_paper_entry(signal, config)

        if trade:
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
                "fee": trade.entry_fee,
            }
        else:
            return {
                "status": "APPROVED_BUT_EXECUTION_FAILED",
                "signal_uid": signal_uid,
            }

    except Exception as e:
        db.rollback()
        logger.error("Approval failed", signal_uid=signal_uid, error=str(e))
        return {"error": str(e)}
    finally:
        db.close()


def reject_signal(signal_uid: str, reason: str, rejected_by: str = "user") -> dict:
    """Reject a signal with a reason."""
    db = SessionLocal()
    try:
        signal = db.query(Signal).filter_by(signal_uid=signal_uid).first()
        if not signal:
            return {"error": "Signal not found"}

        if signal.approval_status != "PENDING":
            return {"error": f"Signal already {signal.approval_status}"}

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
