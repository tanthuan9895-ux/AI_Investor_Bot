"""Automatic approval of PAPER trade signals (owner decision, 2026-12-21).

Every signal still passes the same checks as a manual approval (app.strategy.
approval_service.approve_signal): actionable score class, not expired, risk limits (per
trade, aggregate, max positions, no second position on the same symbol and direction),
virtual cash, fresh candles and order books, price not already beyond stop/target. This
module only decides WHICH pending signals to submit:

- newest pending signal per symbol; older ones are marked SUPERSEDED (never executed)
- a signal whose simulated entry was rejected AUTO_APPROVE_MAX_ATTEMPTS times is
  REJECTED, so a persistent problem (e.g. no cash) does not retry forever

Paper trading only: execution is simulated by app.strategy.paper_executor, which has no
trading client. Disable with PAPER_AUTO_APPROVE=false (signals then wait for the owner).
"""

from datetime import datetime, timezone

import structlog

from app.config import settings
from app.database.database import SessionLocal
from app.database.models import PaperOrder, Signal, SystemEvent
from app.strategy.approval_service import ACTIONABLE_STATUSES, approve_signal

logger = structlog.get_logger()

AUTO_APPROVER = "auto:paper-policy"
AUTO_APPROVE_MAX_ATTEMPTS = 3


def _entry_attempts(db, signal_uid: str) -> tuple[int, str | None]:
    rows = (db.query(PaperOrder.reject_code).filter_by(signal_uid=signal_uid, purpose="ENTRY")
            .order_by(PaperOrder.created_at.desc()).all())
    return len(rows), (rows[0][0] if rows else None)


def auto_approve_pending(now: datetime | None = None) -> dict:
    if not settings.paper_auto_approve:
        return {"enabled": False, "results": []}
    now = now or datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        pending = (db.query(Signal)
                   .filter(Signal.approval_status == "PENDING",
                           Signal.status.in_(ACTIONABLE_STATUSES),
                           (Signal.expires_at.is_(None)) | (Signal.expires_at > now))
                   .order_by(Signal.created_at.desc(), Signal.id.desc()).all())
        newest: dict[str, Signal] = {}
        superseded = 0
        for s in pending:
            if s.symbol not in newest:
                newest[s.symbol] = s
                continue
            s.approval_status = "SUPERSEDED"
            s.rejection_reason = f"Superseded by newer signal {newest[s.symbol].signal_uid}"
            superseded += 1
        to_try = []
        for s in newest.values():
            attempts, last_code = _entry_attempts(db, s.signal_uid)
            if attempts >= AUTO_APPROVE_MAX_ATTEMPTS:
                s.approval_status = "REJECTED"
                s.rejection_reason = (f"Auto-approval: simulated entry rejected {attempts} times "
                                      f"(last: {last_code})")
                db.add(SystemEvent(event_type="signal_auto_rejected", source="auto_approval",
                                   message=f"{s.symbol} {s.direction}: {s.rejection_reason}"))
                continue
            to_try.append(s.signal_uid)
        db.commit()
    finally:
        db.close()

    results = []
    for uid in to_try:
        res = approve_signal(uid, approved_by=AUTO_APPROVER,
                             note="Auto-approved for paper trading after all checks passed")
        results.append({"signal_uid": uid, "status": res.get("status") or res.get("code"),
                        "reason": res.get("reason") or res.get("error"),
                        "trade_uid": res.get("trade_uid")})
    if results or superseded:
        logger.info("Auto-approval pass", superseded=superseded,
                    results=[(r["signal_uid"], r["status"]) for r in results])
    return {"enabled": True, "superseded": superseded, "results": results}
