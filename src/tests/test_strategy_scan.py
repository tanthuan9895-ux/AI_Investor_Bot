"""Strategy scan: closed bars only, warm-up/staleness blocking, actionability, snapshot."""

from datetime import timedelta
from types import SimpleNamespace

import pytest

from app.collector.indicator_engine import compute_indicators
from app.database.models import FeatureSnapshot, Indicator, Signal
from app.strategy import strategy_engine
from tests.conftest import make_candles, make_config

SYMBOL = "SOLUSDT"


@pytest.fixture
def market(db):
    """260 closed bars per timeframe (forming 1h bar with an extreme close), indicators computed."""
    for tf in ("1d", "4h", "1h"):
        make_candles(db, SYMBOL, tf, [100 + i * 0.1 for i in range(260)], forming=(tf == "1h"))
        compute_indicators(SYMBOL, tf)
    return db


@pytest.fixture
def forced(monkeypatch):
    """Force detector/scorer outcomes so the test controls direction and score class."""
    state = {"direction": "UP", "status": "TRADE_PROPOSAL"}
    monkeypatch.setattr(strategy_engine, "detect_trend_1d",
                        lambda ind: SimpleNamespace(direction=state["direction"], description="t"))
    monkeypatch.setattr(strategy_engine, "detect_pullback_4h",
                        lambda ind, trend: SimpleNamespace(is_pullback=True, description="p"))
    monkeypatch.setattr(strategy_engine, "confirm_entry_1h",
                        lambda ind, trend: SimpleNamespace(confirmed=True, description="e"))
    monkeypatch.setattr(strategy_engine, "score_signal", lambda **kw: SimpleNamespace(
        status=state["status"], total=70.0, trend=20.0, pullback=20.0, momentum=10.0,
        volume=10.0, rr=10.0, description="s"))
    return state


def _closed_1h(db):
    return (
        db.query(Indicator).filter_by(symbol=SYMBOL, timeframe="1h")
        .order_by(Indicator.open_time.desc()).first()
    )


def test_long_proposal_is_pending_and_uses_closed_bar(market, forced):
    db = market
    make_config(db)
    [res] = strategy_engine.scan_for_signals(SYMBOL)
    assert res["approval_status"] == "PENDING", res

    sig = db.query(Signal).one()
    latest_closed = _closed_1h(db)
    assert sig.trigger_open_time == latest_closed.open_time
    # forming bar close is ~1.4x — the signal must use the closed bar's close
    assert sig.entry_price == pytest.approx(100 + 259 * 0.1, abs=0.01)

    snap = db.query(FeatureSnapshot).filter_by(signal_uid=sig.signal_uid).one()
    assert snap.snapshot_time == sig.created_at
    assert snap.h1_close == pytest.approx(100 + 259 * 0.1)


@pytest.mark.parametrize("direction,status,reason", [
    ("DOWN", "TRADE_PROPOSAL", "SHORT is not executable on Spot"),
    ("UP", "WATCHLIST", "Score class WATCHLIST"),
])
def test_non_actionable_signals(market, forced, direction, status, reason):
    db = market
    make_config(db)
    forced.update(direction=direction, status=status)
    strategy_engine.scan_for_signals(SYMBOL)
    sig = db.query(Signal).one()
    assert sig.approval_status == "NOT_ACTIONABLE"
    assert reason in sig.rejection_reason


def test_short_actionable_when_explicitly_allowed(market, forced):
    make_config(market, allow_short=True)
    forced.update(direction="DOWN")
    strategy_engine.scan_for_signals(SYMBOL)
    assert market.query(Signal).one().approval_status == "PENDING"


def test_blocked_when_indicators_not_warmed_up(db, forced):
    for tf in ("1d", "4h", "1h"):
        make_candles(db, SYMBOL, tf, [100.0 + i for i in range(120)])  # < 200 bars -> EMA200 NULL
        compute_indicators(SYMBOL, tf)
    make_config(db)
    [res] = strategy_engine.scan_for_signals(SYMBOL)
    assert res["status"] == "BLOCKED" and "warm-up" in res["reason"]
    assert db.query(Signal).count() == 0


def test_blocked_when_latest_closed_bar_missing(db, forced):
    from datetime import datetime, timezone
    old = datetime.now(timezone.utc) - timedelta(hours=3)
    for tf in ("1d", "4h"):
        make_candles(db, SYMBOL, tf, [100 + i * 0.1 for i in range(260)])
        compute_indicators(SYMBOL, tf)
    make_candles(db, SYMBOL, "1h", [100 + i * 0.1 for i in range(260)], end_closed_at=old)
    compute_indicators(SYMBOL, "1h")
    make_config(db)
    [res] = strategy_engine.scan_for_signals(SYMBOL)
    assert res["status"] == "BLOCKED"
    assert db.query(Signal).count() == 0
