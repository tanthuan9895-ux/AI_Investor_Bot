"""Read-only Overview APIs: P&L series over rolling ranges, overview scoped to the active
ledger, system status and recent events."""

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.analytics.pnl_series import pnl_series
from app.analytics.trade_metrics import overview
from app.database.models import PaperTrade, SystemEvent
from app.main import app
from tests.conftest import make_candles, make_config

NOW = datetime(2026, 12, 22, 12, 0, tzinfo=timezone.utc)
_n = iter(range(10_000))


def closed(db, exit_time, net, symbol="BTCUSDT", entry_time=None):
    i = next(_n)
    db.add(PaperTrade(trade_uid=f"t{i}", signal_uid=f"s{i}", strategy_version=12, symbol=symbol,
                      direction="LONG", status="CLOSED_SIGNAL", planned_entry=100, actual_entry=100,
                      entry_time=entry_time or exit_time - timedelta(hours=5), quantity=1,
                      notional_usdt=1000, exit_price=101, exit_time=exit_time, net_pnl=net,
                      gross_pnl=net + 1, total_costs=1.0, total_fees=1.0))
    db.commit()


# ── P&L series ───────────────────────────────────────────


def test_7d_daily_buckets_cumulative_and_incomplete_today(db):
    make_config(db, version=12)
    closed(db, NOW - timedelta(days=2), 30.0)
    closed(db, NOW - timedelta(days=2, hours=1), -10.0, "ETHUSDT")
    closed(db, NOW - timedelta(hours=1), 5.0)
    closed(db, NOW - timedelta(days=10), 99.0)                    # outside 7d
    r = pnl_series(db, "7d", now=NOW)
    assert r["bucket"] == "day" and len(r["series"]) == 7
    assert r["start"] == "2026-12-16T00:00:00+00:00"
    day = {s["bucket"][:10]: s for s in r["series"]}
    assert day["2026-12-20"]["net"] == 20.0 and day["2026-12-20"]["trades"] == 2
    assert day["2026-12-20"]["wins"] == 1 and day["2026-12-20"]["losses"] == 1
    assert r["series"][-1]["cumulative"] == 25.0 and r["series"][-1]["complete"] is False
    assert r["series"][0]["complete"] is True
    assert r["totals"] == {"net": 25.0, "trades": 3, "wins": 2, "losses": 1}
    assert r["previous"]["trades"] == 1 and r["previous"]["net"] == 99.0


def test_symbol_filter_and_empty_range_is_zero_not_missing(db):
    make_config(db, version=12)
    closed(db, NOW - timedelta(days=1), 30.0, "ETHUSDT")
    r = pnl_series(db, "30d", symbol="BTCUSDT", now=NOW)
    assert r["totals"] == {"net": 0.0, "trades": 0, "wins": 0, "losses": 0}
    assert len(r["series"]) == 30


def test_1y_weekly_and_all_monthly_for_long_history(db):
    make_config(db, version=12)
    closed(db, NOW - timedelta(days=900), 10.0)
    closed(db, NOW - timedelta(days=100), 20.0)
    y = pnl_series(db, "1y", now=NOW)
    assert y["bucket"] == "week" and datetime.fromisoformat(y["start"]).weekday() == 0
    assert y["totals"]["trades"] == 1
    a = pnl_series(db, "all", scope="all", now=NOW)
    assert a["bucket"] == "month" and a["totals"]["trades"] == 2
    assert a["previous"] is None and a["previous_unavailable_reason"]


def test_current_scope_uses_the_ledger_and_hides_an_invalid_previous_period(db):
    ledger = NOW - timedelta(days=3)
    make_config(db, version=12, ledger_start=ledger)
    closed(db, NOW - timedelta(days=5), 500.0)                    # old strategy
    closed(db, NOW - timedelta(days=1), 12.0, entry_time=ledger + timedelta(hours=1))
    cur = pnl_series(db, "7d", now=NOW)
    assert cur["totals"]["trades"] == 1 and cur["totals"]["net"] == 12.0
    assert cur["previous"] is None and "ledger" in cur["previous_unavailable_reason"]
    assert pnl_series(db, "7d", scope="all", now=NOW)["totals"]["trades"] == 2
    a = pnl_series(db, "all", now=NOW)
    assert a["start"].startswith((ledger.date()).isoformat()) and a["bucket"] == "day"


def test_bad_range_is_refused(db):
    with pytest.raises(ValueError):
        pnl_series(db, "2w")
    assert TestClient(app).get("/api/analytics/pnl-series", params={"range": "2w"}).status_code == 422


# ── Overview scoped to the ledger ────────────────────────


def test_overview_ledger_scope_counts_only_ledger_trades_from_its_equity(db):
    ledger = NOW - timedelta(days=3)
    make_config(db, version=12, ledger_start=ledger, paper_equity=10000.0)
    closed(db, NOW - timedelta(days=5), 107.0)
    closed(db, NOW - timedelta(days=1), -100.0, entry_time=ledger + timedelta(hours=1))
    full = overview(db)
    led = overview(db, ledger=ledger, ledger_equity=10000.0)
    assert full["performance"]["closed_trades"] == 2
    assert led["performance"]["closed_trades"] == 1
    assert led["performance"]["net_pnl"] == -100.0
    assert led["performance"]["starting_equity"] == 10000.0
    assert led["performance"]["max_drawdown_pct"] == pytest.approx(1.0)
    r = TestClient(app).get("/api/analytics/overview", params={"scope": "current"}).json()
    assert r["performance"]["closed_trades"] == 1 and r["ledger_start"] is not None


# ── System status and events ─────────────────────────────


def test_system_status_reports_mode_freshness_strategy_and_last_runs(db, monkeypatch):
    from app.scheduler import data_scheduler as S
    make_config(db, version=12, name="SMA50", strategy_type="SMA_TREND", ledger_start=NOW)
    make_candles(db, "BTCUSDT", "1h", [100.0] * 5)
    monkeypatch.setattr(S, "LAST_SUCCESS", {"strategy_scan": NOW})
    r = TestClient(app).get("/api/system/status").json()
    assert r["mode"] == "PAPER" and r["strategy"]["version"] == 12
    assert r["strategy"]["strategy_type"] == "SMA_TREND" and r["strategy"]["ledger_start"]
    assert r["data"]["series"] == 1 and r["data"]["all_fresh"] is True
    assert r["last_analysis"] == NOW.isoformat()


def test_status_with_no_runs_yet_reports_null_not_a_time(db, monkeypatch):
    from app.scheduler import data_scheduler as S
    monkeypatch.setattr(S, "LAST_SUCCESS", {})
    r = TestClient(app).get("/api/system/status").json()
    assert r["last_analysis"] is None and r["data"]["all_fresh"] is False


def test_recent_events_activity_only_newest_first(db):
    for i, t in enumerate(["paper_entry", "backfill_complete", "paper_exit"]):
        db.add(SystemEvent(event_type=t, source="x", message=f"m{i}",
                           created_at=NOW + timedelta(minutes=i)))
    db.commit()
    c = TestClient(app)
    ev = c.get("/api/system/events").json()["events"]
    assert [e["type"] for e in ev] == ["paper_exit", "paper_entry"]
    assert len(c.get("/api/system/events", params={"activity_only": False}).json()["events"]) == 3


def test_scan_marks_last_success(monkeypatch):
    import asyncio
    from app.scheduler import data_scheduler as S
    from app.strategy import strategy_engine as E
    monkeypatch.setattr(S, "LAST_SUCCESS", {})
    monkeypatch.setattr(E, "scan_all_symbols", lambda: [{"symbol": "BTCUSDT", "status": "NO_SIGNAL"}])
    asyncio.run(S.run_strategy_scan())
    assert "strategy_scan" in S.LAST_SUCCESS
    monkeypatch.setattr(S, "LAST_SUCCESS", {})
    monkeypatch.setattr(E, "scan_all_symbols", lambda: [{"symbol": "BTCUSDT", "status": "ERROR"}])
    asyncio.run(S.run_strategy_scan())
    assert "strategy_scan" not in S.LAST_SUCCESS
