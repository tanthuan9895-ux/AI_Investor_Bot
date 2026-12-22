"""Profit factor never inf (APIs stay 200), true max drawdown, honest validator checks."""

import json
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.database.models import PaperTrade, PortfolioState, TradeOutcome
from app.main import app
from app.metrics import portfolio_max_drawdown_pct, profit_factor, profit_factor_meets
from app.quality_gate.system_validator import scan_for_order_capability
from tests.conftest import make_config, make_signal

client = TestClient(app)


def test_profit_factor_conventions():
    assert profit_factor(300, 100) == 3.0
    assert profit_factor(300, 0) is None
    assert profit_factor(0, 0) is None
    assert profit_factor(0, 50) == 0.0
    assert profit_factor_meets(None, 300, 1.2) is True
    assert profit_factor_meets(None, 0, 1.2) is False
    assert profit_factor_meets(1.1, 300, 1.2) is False


def winning_outcomes(db, n=3):
    for i in range(n):
        db.add(TradeOutcome(signal_uid=f"o{i}", symbol="BTCUSDT", population="EXECUTED",
                            direction="LONG", strategy_version=1, entry_price=100, exit_price=110,
                            stop_loss=95, take_profit=110, net_pnl=10, r_multiple=2.0,
                            total_fees=0.2, market_regime="UPTREND"))
    db.commit()


def test_learning_performance_with_only_winners_is_valid_json(db):
    winning_outcomes(db)
    r = client.get("/api/learning/performance")
    assert r.status_code == 200, r.text
    json.dumps(r.json(), allow_nan=False)


def test_quality_gate_evaluate_with_only_winners_does_not_500(db):
    make_config(db)
    winning_outcomes(db)
    r = client.post("/api/quality-gate/evaluate")
    assert r.status_code == 200, r.text
    assert client.get("/api/quality-gate/reports").status_code == 200


def test_analytics_coins_with_only_winners(db):
    now = datetime.now(timezone.utc)
    db.add(PaperTrade(trade_uid="t", signal_uid="s", strategy_version=1, symbol="BTCUSDT",
                      direction="LONG", status="CLOSED_TP", planned_entry=100, actual_entry=100,
                      entry_time=now - timedelta(hours=2), quantity=1, notional_usdt=100,
                      stop_loss=95, take_profit=110, exit_price=110, exit_time=now,
                      gross_pnl=10, total_fees=0.2, net_pnl=9.8))
    db.commit()
    r = client.get("/api/analytics/coins", params={"year": now.year, "month": now.month})
    assert r.status_code == 200, r.text
    btc = r.json()["coins"]["BTCUSDT"]
    assert btc["profit_factor"] is None


def test_max_drawdown_is_historical_max_not_latest(db):
    base = datetime.now(timezone.utc) - timedelta(days=3)
    for i, dd in enumerate([0.0, 25.0, 3.0, 0.0]):
        db.add(PortfolioState(equity=10000, cash=10000, peak_equity=10000, max_drawdown_pct=dd,
                              snapshot_at=base + timedelta(days=i)))
    db.commit()
    assert portfolio_max_drawdown_pct(db) == 25.0


def test_no_order_capability_scan_is_real(tmp_path):
    assert scan_for_order_capability() == []
    (tmp_path / "bad.py").write_text('URL = "https://api.binance.com/api/v3/order"\n')
    assert scan_for_order_capability(tmp_path) == ["bad.py: /api/v3/order"]


def test_stale_signal_check_uses_stored_signals(db):
    from app.quality_gate.system_validator import _check_stale_data_blocks_signals
    from app.database.models import QualityGateReport

    gate = QualityGateReport(strategy_version=1, overall_status="INCONCLUSIVE",
                             system_status="INCONCLUSIVE", trading_status="INCONCLUSIVE")
    db.add(gate)
    db.commit()
    assert _check_stale_data_blocks_signals(db, gate.id)["status"] == "SKIP"

    now = datetime.now(timezone.utc)
    # created 3h after its trigger bar closed -> generated on stale data
    make_signal(db, signal_uid="stale", trigger_open_time=now - timedelta(hours=4), created_at=now)
    assert _check_stale_data_blocks_signals(db, gate.id)["status"] == "FAIL"


def test_gate_drawdown_counts_only_the_versions_own_ledger(db):
    from app.quality_gate.quality_gate import _evaluate_trading_performance
    start = datetime.now(timezone.utc) - timedelta(days=2)
    make_config(db, ledger_start=start)
    for at, dd in [(start - timedelta(days=5), 40.0), (start + timedelta(hours=1), 2.0)]:
        db.add(PortfolioState(equity=10000, cash=10000, peak_equity=10000, max_drawdown_pct=dd,
                              snapshot_at=at))
    db.commit()
    winning_outcomes(db)
    outcomes = db.query(TradeOutcome).all()
    _, details = _evaluate_trading_performance(outcomes, db, strategy_version=1)
    assert details["max_drawdown_pct"] == 2.0      # the 40% of an earlier ledger is not counted
