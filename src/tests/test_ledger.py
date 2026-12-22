"""Separate paper ledger per strategy version (ledger_start): equity, cash, peak, sizing and
the dashboard count only trades entered at/after the start; history is kept."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.analytics.pnl_summary import pnl_summary
from app.database.models import PaperTrade, PortfolioState
from app.main import app
from app.strategy import sma_trend as T
from app.strategy.risk_manager import available_cash, get_current_portfolio, update_portfolio_snapshot
from tests.conftest import make_config

NOW = datetime.now(timezone.utc)
START = NOW - timedelta(hours=2)
_n = iter(range(1000))


def closed(db, entry_time, net, version=1):
    i = next(_n)
    db.add(PaperTrade(trade_uid=f"t{i}", signal_uid=f"s{i}", strategy_version=version,
                      symbol="BTCUSDT", direction="SHORT", status="CLOSED_TP", planned_entry=100,
                      actual_entry=100, entry_time=entry_time, quantity=1, notional_usdt=1000,
                      stop_loss=105, take_profit=90, exit_price=95, exit_time=entry_time + timedelta(minutes=30),
                      net_pnl=net, gross_pnl=net, total_costs=0.0))
    db.commit()


def old_history(db):
    closed(db, START - timedelta(days=1), 107.06, version=2)
    db.add(PortfolioState(equity=10107.06, cash=10107.06, realized_pnl=107.06, peak_equity=10200,
                          max_drawdown_pct=0.9, snapshot_at=START - timedelta(hours=1)))
    db.commit()


def test_ledger_excludes_trades_and_snapshots_before_its_start(db):
    old_history(db)
    cfg = make_config(db, version=12, strategy_type="SMA_TREND", ledger_start=START)
    assert get_current_portfolio(db, cfg) is None
    assert get_current_portfolio(db).equity == 10107.06          # history is still there
    assert available_cash(db, cfg) == 10000.0
    snap = update_portfolio_snapshot(db, cfg, now=NOW)
    assert (snap.equity, snap.realized_pnl, snap.total_trades, snap.peak_equity) == (10000.0, 0.0, 0, 10000.0)
    closed(db, START + timedelta(minutes=5), -25.0, version=12)
    snap = update_portfolio_snapshot(db, cfg, now=NOW)
    assert (snap.equity, snap.total_trades, snap.peak_equity) == (9975.0, 1, 10000.0)
    assert snap.max_drawdown_pct == 0.25
    assert available_cash(db, cfg) == 9975.0


def test_without_ledger_start_everything_counts(db):
    old_history(db)
    cfg = make_config(db, version=4)
    assert available_cash(db, cfg) == 10107.06
    assert get_current_portfolio(db, cfg).equity == 10107.06


def test_sma_sizing_uses_the_ledger_equity(db):
    old_history(db)
    cfg = make_config(db, version=12, strategy_type="SMA_TREND", ledger_start=START)
    assert T._equity(db, cfg) == 10000.0
    update_portfolio_snapshot(db, cfg, now=NOW)
    closed(db, START + timedelta(minutes=5), 50.0, version=12)
    update_portfolio_snapshot(db, cfg, now=NOW + timedelta(seconds=1))
    assert T._equity(db, cfg) == 10050.0


def test_dashboard_scope_current_vs_all(db):
    old_history(db)
    make_config(db, version=12, strategy_type="SMA_TREND", ledger_start=START)
    closed(db, START + timedelta(minutes=5), 20.0, version=12)
    cur = pnl_summary(db, "year", NOW.date(), scope="current")
    every = pnl_summary(db, "year", NOW.date(), scope="all")
    assert cur["totals"]["trades"] == 1 and cur["totals"]["net"] == 20.0
    assert every["totals"]["trades"] == 2
    assert cur["strategy"]["version"] == 12 and cur["strategy"]["initial_equity"] == 10000.0
    assert every["strategy"]["ledger_start"] is None


def test_api_portfolio_and_pnl_follow_the_active_ledger(db):
    old_history(db)
    make_config(db, version=12, strategy_type="SMA_TREND", ledger_start=START)
    client = TestClient(app)
    p = client.get("/api/trading/portfolio").json()
    assert p["equity"] == 10000.0 and p["source"] == "INITIAL_PAPER_EQUITY"
    assert client.get("/api/trading/portfolio/history").json()["snapshots"] == []
    r = client.get("/api/analytics/pnl", params={"period": "year"}).json()
    assert r["scope"] == "current" and r["totals"]["trades"] == 0
    r = client.get("/api/analytics/pnl", params={"period": "year", "scope": "all"}).json()
    assert r["totals"]["trades"] == 1
