"""Automatic approval of paper signals: same checks as a manual approval, newest per symbol,
bounded retries, can be switched off."""

import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.config import settings
from app.database.models import PaperOrder, PaperTrade, Signal, SystemEvent
from app.scheduler import data_scheduler as S
from app.strategy import auto_approval as AA
from tests.conftest import make_config, make_market, make_signal


@pytest.fixture(autouse=True)
def enabled(monkeypatch):
    monkeypatch.setattr(settings, "paper_auto_approve", True)


def state(db, uid):
    db.expire_all()
    return db.query(Signal).filter_by(signal_uid=uid).one()


def test_signal_passing_all_checks_is_executed_and_marked_auto(db):
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="a")
    out = AA.auto_approve_pending()
    assert out["enabled"] and out["results"][0]["status"] == "APPROVED_AND_EXECUTED"
    s = state(db, "a")
    assert s.approval_status == "APPROVED" and s.approved_by == AA.AUTO_APPROVER
    assert db.query(PaperTrade).filter_by(signal_uid="a").count() == 1
    # a second pass does nothing more
    assert AA.auto_approve_pending()["results"] == []
    assert db.query(PaperTrade).count() == 1


def test_disabled_flag_leaves_signals_for_the_owner(db, monkeypatch):
    monkeypatch.setattr(settings, "paper_auto_approve", False)
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="a")
    assert AA.auto_approve_pending() == {"enabled": False, "results": []}
    assert state(db, "a").approval_status == "PENDING"
    assert db.query(PaperTrade).count() == 0


def test_only_newest_signal_per_symbol_is_tried(db):
    make_config(db)
    make_market(db)
    now = datetime.now(timezone.utc)
    make_signal(db, signal_uid="old", created_at=now - timedelta(hours=1))
    make_signal(db, signal_uid="new", created_at=now)
    out = AA.auto_approve_pending()
    assert [r["signal_uid"] for r in out["results"]] == ["new"]
    assert out["superseded"] == 1
    assert state(db, "old").approval_status == "SUPERSEDED"
    assert "new" in state(db, "old").rejection_reason
    assert state(db, "new").approval_status == "APPROVED"
    assert db.query(PaperTrade).count() == 1


@pytest.mark.parametrize("kind", ["expired", "watchlist", "decided"])
def test_non_actionable_signals_are_ignored(db, kind):
    make_config(db)
    make_market(db)
    over = {"expired": {"expires_at": datetime.now(timezone.utc) - timedelta(minutes=1)},
            "watchlist": {"status": "WATCHLIST"},
            "decided": {"approval_status": "REJECTED"}}[kind]
    make_signal(db, signal_uid="x", **over)
    assert AA.auto_approve_pending()["results"] == []
    assert db.query(PaperTrade).count() == 0


def test_risk_checks_still_apply(db):
    """A second position on the same symbol and direction is refused, as for a manual approval."""
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="first")
    AA.auto_approve_pending()
    assert state(db, "first").approval_status == "APPROVED"
    make_signal(db, signal_uid="second")
    out = AA.auto_approve_pending()
    assert out["results"][0]["status"] == "REJECTED"
    s = state(db, "second")
    assert s.approval_status == "REJECTED" and "Risk check failed" in s.rejection_reason
    assert db.query(PaperTrade).count() == 1


def test_short_not_executed_when_strategy_disallows_it(db):
    make_config(db, allow_short=False)
    make_market(db)
    make_signal(db, signal_uid="s", direction="SHORT", stop_loss=105.0, take_profit=90.0)
    AA.auto_approve_pending()
    assert state(db, "s").approval_status == "NOT_ACTIONABLE"
    assert db.query(PaperTrade).count() == 0


def test_rejected_simulated_order_retries_then_gives_up(db):
    make_config(db)
    make_market(db, age_seconds=3600)          # stale order book -> simulated order rejected
    make_signal(db, signal_uid="r")
    out = AA.auto_approve_pending()
    assert out["results"][0]["status"] == "ORDER_REJECTED"
    assert state(db, "r").approval_status == "PENDING"     # retried on the next pass
    while db.query(PaperOrder).filter_by(signal_uid="r", purpose="ENTRY").count() < AA.AUTO_APPROVE_MAX_ATTEMPTS:
        AA.auto_approve_pending()
    out = AA.auto_approve_pending()
    assert out["results"] == []
    s = state(db, "r")
    assert s.approval_status == "REJECTED" and "rejected 3 times" in s.rejection_reason
    assert db.query(SystemEvent).filter_by(event_type="signal_auto_rejected").count() == 1
    assert db.query(PaperTrade).count() == 0


def test_attempt_counting_reads_entry_orders_only(db):
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="z")
    for _ in range(AA.AUTO_APPROVE_MAX_ATTEMPTS):
        db.add(PaperOrder(order_uid=uuid.uuid4().hex, signal_uid="z", purpose="EXIT", symbol="BTCUSDT",
                          side="SELL", order_type="MARKET", requested_qty=1, status="REJECTED"))
    db.commit()
    assert AA.auto_approve_pending()["results"][0]["status"] == "APPROVED_AND_EXECUTED"


def test_scheduler_runs_auto_approval_after_scan(db):
    ids = {j[0]: j for j in S.INTERVAL_JOBS}
    assert "auto_approval" in ids
    assert ids["auto_approval"][4] > ids["strategy_scan"][4] > ids["exit_check"][4]
