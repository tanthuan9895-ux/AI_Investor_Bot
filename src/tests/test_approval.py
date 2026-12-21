"""Approval gate: actionability, expiry, idempotency, serialization, API status codes."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.database.models import PaperTrade, Signal
from app.main import app
from app.strategy import approval_service
from app.strategy.approval_service import approve_signal, expire_stale_signals
from app.strategy.paper_executor import ExecutionResult
from tests.conftest import make_config, make_market, make_signal


def status_of(db, uid):
    db.expire_all()
    return db.query(Signal).filter_by(signal_uid=uid).one().approval_status


def test_normal_approval_executes_once(db):
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="ok")
    res = approve_signal("ok")
    assert res["status"] == "APPROVED_AND_EXECUTED"
    assert status_of(db, "ok") == "APPROVED"
    assert db.query(PaperTrade).filter_by(signal_uid="ok").count() == 1

    again = approve_signal("ok")
    assert again["code"] == "CONFLICT"
    assert db.query(PaperTrade).count() == 1


@pytest.mark.parametrize("status", ["WATCHLIST", "REJECT"])
def test_non_proposal_cannot_be_approved_even_if_pending(db, status):
    make_config(db)
    make_signal(db, signal_uid="w", status=status, approval_status="PENDING")
    res = approve_signal("w")
    assert res["code"] == "NOT_ACTIONABLE"
    assert db.query(PaperTrade).count() == 0


def test_short_rejected_on_spot(db):
    make_config(db)
    make_signal(db, signal_uid="s", direction="SHORT", stop_loss=105.0, take_profit=90.0)
    assert approve_signal("s")["code"] == "NOT_ACTIONABLE"
    assert status_of(db, "s") == "NOT_ACTIONABLE"
    assert db.query(PaperTrade).count() == 0


def test_expired_signal(db):
    make_config(db)
    make_signal(db, signal_uid="e", expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
    assert approve_signal("e")["code"] == "EXPIRED"
    assert status_of(db, "e") == "EXPIRED"


def test_expiry_job_only_touches_pending_past_expiry(db):
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    make_signal(db, signal_uid="old", expires_at=past)
    make_signal(db, signal_uid="new")
    make_signal(db, signal_uid="done", expires_at=past, approval_status="APPROVED")
    assert expire_stale_signals() == 1
    assert [status_of(db, u) for u in ("old", "new", "done")] == ["EXPIRED", "PENDING", "APPROVED"]


def test_execution_failure_leaves_signal_pending(db, monkeypatch):
    make_config(db)
    make_signal(db, signal_uid="f")
    monkeypatch.setattr(approval_service, "execute_paper_entry",
                        lambda s, c, **kw: ExecutionResult(code="EXECUTION_FAILED", reason="boom"))
    assert approve_signal("f")["code"] == "EXECUTION_FAILED"
    assert status_of(db, "f") == "PENDING"


def test_concurrent_approvals_of_same_signal_create_one_trade(db):
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="race")
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda _: approve_signal("race"), range(8)))
    assert sum(r.get("status") == "APPROVED_AND_EXECUTED" for r in results) == 1
    assert db.query(PaperTrade).filter_by(signal_uid="race").count() == 1


COINS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]


def test_concurrent_approvals_respect_aggregate_risk(db):
    # 2% aggregate budget on 10k = 200; 60 USDT planned risk each (per-trade cap raised to
    # 0.7% = 70 so only the aggregate rule binds) -> only 3 fit
    make_config(db, risk_per_trade_pct=0.7)
    for sym in COINS:
        make_market(db, sym)
        make_signal(db, signal_uid=f"p-{sym}", symbol=sym, risk_usdt=60.0)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda s: approve_signal(f"p-{s}"), COINS))
    executed = [r for r in results if r.get("status") == "APPROVED_AND_EXECUTED"]
    assert len(executed) == db.query(PaperTrade).filter_by(status="OPEN").count() == 3
    planned = sum(s.risk_usdt for s in db.query(Signal).filter_by(approval_status="APPROVED"))
    assert planned <= 10000 * 0.02 + 1e-6
    [rej] = [r for r in results if r.get("status") == "REJECTED"]
    assert "Aggregate risk" in rej["reason"]


def test_concurrent_approvals_respect_max_positions(db):
    make_config(db, max_concurrent_positions=2)
    for sym in COINS:
        make_market(db, sym)
        make_signal(db, signal_uid=f"m-{sym}", symbol=sym)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda s: approve_signal(f"m-{s}"), COINS))
    assert sum(r.get("status") == "APPROVED_AND_EXECUTED" for r in results) == 2
    assert all("Max positions" in r["reason"] for r in results if r.get("status") == "REJECTED")


def test_virtual_cash_limits_total_notional(db):
    # Spot, no leverage: 4 x 3000 USDT notional does not fit in 10k
    make_config(db)
    for sym in COINS:
        make_market(db, sym, level_qty=50.0)
        make_signal(db, signal_uid=f"c-{sym}", symbol=sym, position_size_qty=30.0,
                    position_size_usdt=3000.0, risk_usdt=40.0)
    results = [approve_signal(f"c-{s}") for s in COINS]
    assert [r.get("status") for r in results][:3] == ["APPROVED_AND_EXECUTED"] * 3
    assert results[3]["status"] == "REJECTED" and "Insufficient virtual cash" in results[3]["reason"]


def test_aggregate_risk_uses_planned_not_slipped_risk(db):
    from app.strategy.risk_manager import calculate_aggregate_risk

    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="r1", symbol="BTCUSDT", risk_usdt=50.0)
    approve_signal("r1")
    trades = db.query(PaperTrade).all()
    # slipped entry (100.05 vs stop 95) would give 50.5; planned budget is 50
    assert trades[0].actual_entry > trades[0].planned_entry
    assert calculate_aggregate_risk(trades, db) == 50.0


def test_unique_constraint_blocks_second_trade_row(db):
    from sqlalchemy.exc import IntegrityError
    now = datetime.now(timezone.utc)
    kw = dict(signal_uid="u", strategy_version=1, symbol="BTCUSDT", direction="LONG",
              status="OPEN", planned_entry=1, actual_entry=1, entry_time=now, quantity=1,
              notional_usdt=1, stop_loss=0.5, take_profit=2)
    db.add(PaperTrade(trade_uid="t1", **kw))
    db.commit()
    db.add(PaperTrade(trade_uid="t2", **kw))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


# ── API ──────────────────────────────────────────────────


@pytest.fixture
def client():
    return TestClient(app)  # no context manager -> lifespan (scheduler) not started


def test_api_status_codes(db, client):
    make_config(db)
    make_signal(db, signal_uid="w", status="WATCHLIST")
    body = {"approved_by": "test"}
    assert client.post("/api/trading/signals/missing/approve", json=body).status_code == 404
    r = client.post("/api/trading/signals/w/approve", json=body)
    assert r.status_code == 409 and "cannot be approved" in r.json()["detail"]


def test_pending_endpoint_lists_only_actionable_unexpired(db, client):
    make_signal(db, signal_uid="a")
    make_signal(db, signal_uid="x", expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
    make_signal(db, signal_uid="w", status="WATCHLIST", approval_status="NOT_ACTIONABLE")
    data = client.get("/api/trading/signals/pending").json()
    assert [s["signal_uid"] for s in data["signals"]] == ["a"]
    assert data["signals"][0]["approval_status"] == "PENDING"
