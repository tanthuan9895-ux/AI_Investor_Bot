"""Step 6: dashboard + monthly analytics on closed paper trades.

UTC half-open periods, zero vs unavailable, open positions excluded, future months
rejected, cost breakdown with legacy (fees-only) trades, timeframe filter.
"""

from datetime import datetime, timedelta, timezone
from itertools import count

import pytest
from fastapi.testclient import TestClient

from app.analytics import monthly_analytics as MA
from app.analytics import trade_metrics as TM
from app.database.models import PaperTrade, PortfolioState
from app.main import app
from tests.conftest import make_config, make_signal

client = TestClient(app)
_uid = count()
UTC = timezone.utc


def trade(db, *, symbol="BTCUSDT", exit_time, net, gross=None, fees=1.0, detailed=True,
          status="CLOSED_TP", version=1, signal_uid=None, risk=50.0, notional=1000.0,
          entry_time=None):
    """A closed trade. detailed=True mimics Step 4 (cost breakdown); False = legacy fees-only."""
    i = next(_uid)
    spread, slip, impact = (0.5, 0.25, 0.05) if detailed else (None, None, None)
    costs = fees + spread + slip + impact if detailed else None
    if gross is None:
        gross = net + (costs if detailed else fees)
    t = PaperTrade(
        trade_uid=f"t{i}", signal_uid=signal_uid or f"s{i}", strategy_version=version,
        symbol=symbol, direction="LONG", status=status, planned_entry=100, actual_entry=100,
        entry_time=entry_time or (exit_time - timedelta(hours=3) if exit_time else
                                  datetime.now(UTC) - timedelta(hours=1)),
        quantity=10, notional_usdt=notional, stop_loss=95, take_profit=110,
        exit_price=None if status == "OPEN" else 101, exit_time=exit_time,
        gross_pnl=None if status == "OPEN" else gross, total_fees=fees,
        net_pnl=None if status == "OPEN" else net,
        entry_spread_cost=spread / 2 if detailed else None,
        exit_spread_cost=spread / 2 if detailed else None,
        entry_slippage_cost=slip / 2 if detailed else None,
        exit_slippage_cost=slip / 2 if detailed else None,
        entry_impact_cost=impact if detailed else None, exit_impact_cost=0.0 if detailed else None,
        total_costs=costs, planned_risk_usdt=risk if detailed else None,
        realized_rr=net / risk, hold_duration_hours=3.0,
    )
    db.add(t)
    db.commit()
    return t


# ── period conventions ───────────────────────────────────


def test_month_bounds_are_half_open_utc():
    assert TM.month_bounds(2026, 12) == (datetime(2026, 12, 1, tzinfo=UTC),
                                         datetime(2027, 1, 1, tzinfo=UTC))
    assert TM.month_bounds(2026, 2)[1] == datetime(2026, 3, 1, tzinfo=UTC)
    now = datetime(2026, 12, 21, tzinfo=UTC)
    assert TM.period_status(*TM.month_bounds(2026, 12), now) == "IN_PROGRESS"
    assert TM.period_status(*TM.month_bounds(2026, 11), now) == "COMPLETE"
    assert TM.period_status(*TM.month_bounds(2027, 1), now) == "FUTURE"


def test_trade_closing_in_last_second_belongs_to_its_month(db):
    make_config(db)
    trade(db, exit_time=datetime(2026, 10, 31, 23, 59, 59, 900_000, tzinfo=UTC), net=5)
    trade(db, exit_time=datetime(2026, 11, 1, 0, 0, 0, tzinfo=UTC), net=7)
    oct_ = client.get("/api/analytics/monthly", params={"year": 2026, "month": 10}).json()
    nov = client.get("/api/analytics/monthly", params={"year": 2026, "month": 11}).json()
    assert (oct_["trades_closed"], oct_["net_pnl"]) == (1, 5)
    assert (nov["trades_closed"], nov["net_pnl"]) == (1, 7)
    assert oct_["timezone"] == "UTC" and oct_["period_status"] == "COMPLETE"
    assert oct_["period_end"] == "2026-11-01T00:00:00+00:00"


def test_future_month_is_rejected_not_zero(db):
    nxt = datetime.now(UTC).replace(day=1) + timedelta(days=32)
    for path in ("/api/analytics/monthly", "/api/analytics/coins"):
        r = client.get(path, params={"year": nxt.year, "month": nxt.month})
        assert r.status_code == 400 and r.json()["detail"].startswith("FUTURE_MONTH")
    now = datetime.now(UTC)
    cur = client.get("/api/analytics/monthly", params={"year": now.year, "month": now.month})
    assert cur.status_code == 200 and cur.json()["period_status"] == "IN_PROGRESS"


# ── zero vs unavailable ──────────────────────────────────


def test_month_without_trades_reports_unavailable_not_zero(db):
    make_config(db)
    m = client.get("/api/analytics/monthly", params={"year": 2026, "month": 3}).json()
    assert m["trades_closed"] == 0 and m["winning_trades"] == 0          # counts: real zeros
    for k in ("net_pnl", "gross_pnl", "total_fees", "total_costs", "cost_per_trade", "win_rate",
              "profit_factor", "expectancy_per_trade", "max_drawdown_pct", "net_return_pct"):
        assert m[k] is None, k
    coins = client.get("/api/analytics/coins", params={"year": 2026, "month": 3}).json()["coins"]
    assert coins["BTCUSDT"]["net_pnl"] is None and coins["BTCUSDT"]["insufficient_sample"]


def test_breakeven_month_is_a_real_zero(db):
    make_config(db)
    t0 = datetime(2026, 9, 10, tzinfo=UTC)
    trade(db, exit_time=t0, net=10)
    trade(db, exit_time=t0 + timedelta(days=1), net=-10)
    m = client.get("/api/analytics/monthly", params={"year": 2026, "month": 9}).json()
    assert m["net_pnl"] == 0.0 and m["profit_factor"] == 1.0 and m["win_rate"] == 50.0


# ── metrics ──────────────────────────────────────────────


def test_monthly_metrics_and_costs(db):
    make_config(db)  # 10,000 paper equity
    trade(db, exit_time=datetime(2026, 7, 20, tzinfo=UTC), net=100)   # before the month
    t0 = datetime(2026, 8, 1, tzinfo=UTC)
    trade(db, exit_time=t0 + timedelta(days=1), net=60)                       # detailed
    trade(db, exit_time=t0 + timedelta(days=2), net=-40)                      # detailed
    trade(db, exit_time=t0 + timedelta(days=3), net=-30, detailed=False, fees=2.0)  # legacy
    trade(db, exit_time=None, net=0, status="OPEN", entry_time=t0 + timedelta(days=4))

    m = client.get("/api/analytics/monthly", params={"year": 2026, "month": 8}).json()
    assert m["trades_closed"] == 3 and m["trades_opened"] == 4       # open one opened, not closed
    assert (m["winning_trades"], m["losing_trades"]) == (1, 2)
    assert m["win_rate"] == pytest.approx(33.33)                     # open position excluded
    assert m["net_pnl"] == -10
    assert m["total_fees"] == 4.0                                    # 1 + 1 + 2
    assert m["spread_cost"] == pytest.approx(1.0)                    # only the 2 detailed trades
    assert m["slippage_cost"] == pytest.approx(0.5)
    assert m["market_impact_estimate"] == pytest.approx(0.1)
    assert m["total_costs"] == pytest.approx(2 * 1.8 + 2.0)
    assert m["cost_breakdown_trades"] == 2
    assert m["gross_pnl"] == pytest.approx(-10 + 5.6)                # net + costs
    assert m["cost_per_trade"] == pytest.approx(5.6 / 3, abs=1e-4)
    assert m["avg_slippage_bps"] == pytest.approx(2.5)               # 0.25 / 1000
    assert m["profit_factor"] == pytest.approx(60 / 70, abs=1e-4)
    assert m["expectancy_per_trade"] == pytest.approx(-10 / 3, abs=1e-4)
    assert m["expectancy_r"] == pytest.approx((60 / 50 - 40 / 50 - 30 / 50) / 3, abs=1e-4)
    # starting equity = 10,000 + 100 realized in July
    assert m["net_return_pct"] == pytest.approx(-10 / 10_100 * 100, abs=1e-4)
    # equity 10100 -> 10160 (peak) -> 10120 -> 10090 : dd = 70 / 10160
    assert m["max_drawdown_pct"] == pytest.approx(70 / 10_160 * 100, abs=1e-4)
    assert m["max_drawdown_basis"] == "CLOSED_TRADE_EQUITY"
    assert m["trades_opened_per_week"] == pytest.approx(4 / (31 / 7), abs=0.01)
    assert m["open_positions"] == 1


def test_net_equals_gross_minus_costs_for_every_view(db):
    make_config(db)
    t0 = datetime(2026, 6, 3, tzinfo=UTC)
    for i, (sym, net) in enumerate([("BTCUSDT", 12), ("ETHUSDT", -7), ("SOLUSDT", 3),
                                    ("BNBUSDT", -1)]):
        trade(db, symbol=sym, exit_time=t0 + timedelta(hours=i), net=net, detailed=i % 2 == 0)
    o = client.get("/api/analytics/overview").json()
    assert o["performance"]["net_pnl"] == pytest.approx(
        o["performance"]["gross_pnl"] - o["costs"]["total_costs"])
    for sym, row in o["by_symbol"].items():
        assert row["net_pnl"] == pytest.approx(row["gross_pnl"] - row["total_costs"]), sym
    m = client.get("/api/analytics/monthly", params={"year": 2026, "month": 6}).json()
    assert m["net_pnl"] == pytest.approx(o["performance"]["net_pnl"])
    assert m["total_costs"] == pytest.approx(o["costs"]["total_costs"])


def test_overview_symbol_comparison_and_open_positions(db):
    make_config(db)
    t0 = datetime(2026, 5, 5, tzinfo=UTC)
    trade(db, symbol="ETHUSDT", exit_time=t0, net=20)
    trade(db, symbol="ETHUSDT", exit_time=t0 + timedelta(hours=1), net=-5)
    trade(db, symbol="BTCUSDT", exit_time=None, net=0, status="OPEN")
    o = client.get("/api/analytics/overview").json()
    assert set(o["by_symbol"]) == {"BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"}
    eth, btc = o["by_symbol"]["ETHUSDT"], o["by_symbol"]["BTCUSDT"]
    assert eth["closed_trades"] == 2 and eth["net_pnl"] == 15 and eth["avg_slippage_bps"] == 2.5
    assert btc["closed_trades"] == 0 and btc["net_pnl"] is None and btc["total_costs"] is None
    assert o["open_positions_excluded"] == 1
    assert o["performance"]["win_rate_pct"] == 50.0
    assert o["performance"]["net_return_pct"] == pytest.approx(0.15)
    assert o["costs"]["avg_cost_per_trade"] == pytest.approx(1.8)
    # period filter (inclusive UTC days)
    p = client.get("/api/analytics/overview",
                   params={"start": "2026-05-05", "end": "2026-05-05"}).json()
    assert p["performance"]["closed_trades"] == 2
    assert client.get("/api/analytics/overview",
                      params={"start": "2026-05-06"}).json()["performance"]["closed_trades"] == 0
    assert client.get("/api/analytics/overview",
                      params={"start": "2026-05-06", "end": "2026-05-01"}).status_code == 400


def test_open_position_never_counts_even_with_exit_time(db):
    """Closed-trade metrics key off status, not just a populated exit_time."""
    make_config(db)
    t0 = datetime(2026, 5, 5, tzinfo=UTC)
    trade(db, exit_time=t0, net=20)
    odd = trade(db, exit_time=t0, net=0, status="OPEN")
    odd.exit_time, odd.net_pnl = t0, -999.0
    db.commit()
    o = client.get("/api/analytics/overview").json()
    assert o["performance"]["closed_trades"] == 1 and o["performance"]["net_pnl"] == 20
    m = client.get("/api/analytics/monthly", params={"year": 2026, "month": 5}).json()
    assert m["trades_closed"] == 1 and m["win_rate"] == 100.0


def test_overview_without_config_has_no_return(db):
    trade(db, exit_time=datetime(2026, 5, 5, tzinfo=UTC), net=20)
    o = client.get("/api/analytics/overview").json()
    assert o["performance"]["net_pnl"] == 20
    assert o["performance"]["net_return_pct"] is None and o["performance"]["max_drawdown_pct"] is None


def test_profit_factor_undefined_without_losses(db):
    make_config(db)
    trade(db, exit_time=datetime(2026, 5, 5, tzinfo=UTC), net=20)
    p = client.get("/api/analytics/overview").json()["performance"]
    assert p["profit_factor"] is None and p["profit_factor_undefined_reason"] == "NO_LOSING_TRADES"
    assert p["max_drawdown_pct"] == 0.0


# ── filters ──────────────────────────────────────────────


def test_timeframe_and_version_filters(db):
    make_config(db)
    t0 = datetime(2026, 4, 10, tzinfo=UTC)
    s1 = make_signal(db, signal_uid="h1", trigger_timeframe="1h")
    s4 = make_signal(db, signal_uid="h4", trigger_timeframe="4h")
    trade(db, exit_time=t0, net=10, signal_uid=s1.signal_uid)
    trade(db, exit_time=t0, net=-4, signal_uid=s4.signal_uid, version=2)
    q = {"year": 2026, "month": 4}
    assert client.get("/api/analytics/monthly", params={**q, "timeframe": "1h"}).json()["net_pnl"] == 10
    assert client.get("/api/analytics/monthly", params={**q, "timeframe": "4h"}).json()["net_pnl"] == -4
    assert client.get("/api/analytics/monthly", params={**q, "strategy_version": 2}).json()["net_pnl"] == -4
    assert client.get("/api/analytics/monthly", params={**q, "timeframe": "15m"}).status_code == 422
    assert client.get("/api/analytics/overview", params={"timeframe": "1h"}).json()[
        "performance"]["closed_trades"] == 1
    coins = client.get("/api/analytics/coins", params={**q, "strategy_version": 1}).json()["coins"]
    assert coins["BTCUSDT"]["closed_trades"] == 1


# ── frequency ────────────────────────────────────────────


def test_frequency_excludes_months_before_first_activity(db):
    now = datetime(2026, 12, 15, tzinfo=UTC)
    trade(db, exit_time=datetime(2026, 10, 5, tzinfo=UTC), net=1,
          entry_time=datetime(2026, 10, 4, tzinfo=UTC))
    f = MA.get_trading_frequency(12, now=now)
    assert f["months_analyzed"] == 3                      # Oct, Nov, Dec
    assert f["months_excluded_before_first_activity"] == 9
    assert f["months_with_zero_trades"] == 2               # Nov, Dec (Dec IN_PROGRESS)
    assert f["monthly_breakdown"][-1]["period_status"] == "IN_PROGRESS"
    assert f["avg_trades_per_month"] == pytest.approx(1 / 3, abs=0.01)
    assert f["note_code"] == "LOW_FREQUENCY_BY_DESIGN"
    assert all(m["signal_to_execution_rate"] is None for m in f["monthly_breakdown"])  # no signals


def test_frequency_with_no_activity_is_unavailable(db):
    f = MA.get_trading_frequency(6)
    assert f["months_analyzed"] == 0 and f["avg_trades_per_month"] is None
    assert f["months_with_zero_trades"] == 0 and f["first_activity_at"] is None


def test_months_available_includes_exit_months(db):
    trade(db, exit_time=datetime(2026, 2, 1, 1, tzinfo=UTC), net=1,
          entry_time=datetime(2026, 1, 31, 22, tzinfo=UTC))
    body = client.get("/api/analytics/months-available").json()
    months = body["months"]
    assert {"year": 2026, "month": 1} in months and {"year": 2026, "month": 2} in months
    assert body["strategy_versions"] == [1] and body["timezone"] == "UTC"


# ── /portfolio: no fabricated equity ─────────────────────


def test_portfolio_without_snapshot(db):
    p = client.get("/api/trading/portfolio").json()
    assert p["equity"] is None and p["source"] == "UNAVAILABLE"          # no config
    make_config(db, paper_equity=5000.0)
    p = client.get("/api/trading/portfolio").json()
    assert p["equity"] == 5000.0 and p["source"] == "INITIAL_PAPER_EQUITY"
    assert p["win_rate"] is None and p["max_drawdown_pct"] is None
    trade(db, exit_time=datetime(2026, 5, 5, tzinfo=UTC), net=20)
    p = client.get("/api/trading/portfolio").json()
    assert p["equity"] is None and p["source"] == "UNAVAILABLE"           # trades exist, no snapshot


def test_portfolio_snapshot_reports_historical_max_drawdown(db):
    base = datetime.now(UTC) - timedelta(days=2)
    for i, dd in enumerate([4.0, 1.0]):
        db.add(PortfolioState(equity=9900, cash=9900, peak_equity=10000, max_drawdown_pct=dd,
                              snapshot_at=base + timedelta(days=i)))
    db.commit()
    p = client.get("/api/trading/portfolio").json()
    assert p["max_drawdown_pct"] == 1.0 and p["historical_max_drawdown_pct"] == 4.0
    assert p["win_rate"] is None and p["source"] == "PORTFOLIO_SNAPSHOT"
