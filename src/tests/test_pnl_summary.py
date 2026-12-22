"""Owner dashboard P&L summary: trades, profit, loss, costs and net per day/month/year,
per coin and total; buckets by exit time (UTC)."""

from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.analytics.pnl_summary import period_range, pnl_summary
from app.database.models import PaperTrade
from app.main import app

UTC = timezone.utc
_n = iter(range(1000))


def trade(db, symbol, exit_time, net, *, costs=2.0, funding=0.0, status=None, detailed=True):
    i = next(_n)
    db.add(PaperTrade(
        trade_uid=f"t{i}", signal_uid=f"s{i}", strategy_version=1, symbol=symbol,
        direction="LONG", status=status or ("CLOSED_TP" if net > 0 else "CLOSED_SL"),
        planned_entry=100, actual_entry=100, entry_time=exit_time - timedelta(hours=3),
        quantity=1, notional_usdt=1000, stop_loss=95, take_profit=110,
        exit_price=101, exit_time=exit_time, gross_pnl=net + costs - funding,
        total_fees=1.0, net_pnl=net, funding_pnl=funding,
        entry_spread_cost=0.25 if detailed else None, exit_spread_cost=0.25 if detailed else None,
        entry_slippage_cost=0.2 if detailed else None, exit_slippage_cost=0.2 if detailed else None,
        entry_impact_cost=0.05 if detailed else None, exit_impact_cost=0.05 if detailed else None,
        total_costs=costs if detailed else None))
    db.commit()


def test_period_ranges():
    d = date(2026, 2, 14)
    assert period_range("day", d)[0] == datetime(2026, 2, 14, tzinfo=UTC)
    s, e, g = period_range("month", d)
    assert (s.day, e, g) == (1, datetime(2026, 3, 1, tzinfo=UTC), "day")
    s, e, g = period_range("year", d)
    assert (s, e, g) == (datetime(2026, 1, 1, tzinfo=UTC), datetime(2027, 1, 1, tzinfo=UTC), "month")
    with pytest.raises(ValueError):
        period_range("week", d)


def test_month_totals_per_coin_and_buckets(db):
    trade(db, "BTCUSDT", datetime(2026, 3, 2, 10, tzinfo=UTC), 30.0)
    trade(db, "BTCUSDT", datetime(2026, 3, 2, 15, tzinfo=UTC), -20.0, funding=1.5)
    trade(db, "ETHUSDT", datetime(2026, 3, 20, tzinfo=UTC), -10.0, detailed=False)
    trade(db, "ETHUSDT", datetime(2026, 4, 1, tzinfo=UTC), 99.0)          # next month
    out = pnl_summary(db, "month", date(2026, 3, 15))
    t = out["totals"]
    assert (t["trades"], t["wins"], t["losses"]) == (3, 1, 2)
    assert (t["profit"], t["loss"], t["net"]) == (30.0, -30.0, 0.0)
    assert t["funding"] == 1.5 and t["win_rate_pct"] == 33.3
    # two detailed trades (2.0 each) + one fees-only trade (1.0)
    assert t["costs"] == {"fees": 3.0, "spread": 1.0, "slippage": 0.8, "impact": 0.2, "total": 5.0}
    assert out["by_symbol"]["BTCUSDT"]["net"] == 10.0 and out["by_symbol"]["SOLUSDT"]["trades"] == 0
    assert len(out["series"]) == 31 and out["granularity"] == "day"
    day2 = out["series"][1]
    assert day2["all"]["trades"] == 2 and day2["by_symbol"]["BTCUSDT"]["loss"] == -20.0
    assert [x["net"] for x in out["trades"]] == [-10.0, -20.0, 30.0]     # newest first


def test_year_day_and_symbol_filter(db):
    trade(db, "SOLUSDT", datetime(2026, 1, 5, 7, 30, tzinfo=UTC), 12.0)
    trade(db, "BNBUSDT", datetime(2026, 6, 5, tzinfo=UTC), -4.0)
    y = pnl_summary(db, "year", date(2026, 8, 1))
    assert len(y["series"]) == 12 and y["series"][0]["all"]["net"] == 12.0
    assert y["series"][5]["by_symbol"]["BNBUSDT"]["loss"] == -4.0
    d = pnl_summary(db, "day", date(2026, 1, 5), symbol="SOLUSDT")
    assert len(d["series"]) == 24 and d["series"][7]["all"]["profit"] == 12.0
    assert list(d["by_symbol"]) == ["SOLUSDT"]
    assert pnl_summary(db, "year", date(2026, 1, 1), symbol="BTCUSDT")["totals"]["trades"] == 0


def test_open_positions_listed_not_counted_as_closed(db):
    now = datetime.now(UTC)
    trade(db, "BTCUSDT", now, 5.0)
    db.add(PaperTrade(trade_uid="open1", signal_uid="o1", strategy_version=1, symbol="ETHUSDT",
                      direction="SHORT", status="OPEN", planned_entry=100, actual_entry=100,
                      entry_time=now - timedelta(hours=1), quantity=1, notional_usdt=500,
                      stop_loss=105, take_profit=90))
    db.commit()
    body = TestClient(app).get("/api/analytics/pnl", params={"period": "day"}).json()
    assert body["totals"]["trades"] == 1
    assert [p["trade_uid"] for p in body["open_positions"]] == ["open1"]
    assert body["opened_in_period"] >= 1
    assert TestClient(app).get("/api/analytics/pnl", params={"period": "week"}).status_code == 422


def test_cumulative_net_and_average_cost(db):
    trade(db, "BTCUSDT", datetime(2026, 3, 2, 10, tzinfo=timezone.utc), 30.0, costs=4.0)
    trade(db, "ETHUSDT", datetime(2026, 3, 5, 10, tzinfo=timezone.utc), -10.0, costs=2.0)
    out = pnl_summary(db, "month", date(2026, 3, 15))
    assert out["totals"]["avg_cost_per_trade"] == 3.0
    cum = {p["bucket"][:10]: p["cumulative_net"] for p in out["series"]}
    assert cum["2026-03-01"] == 0.0 and cum["2026-03-02"] == 30.0
    assert cum["2026-03-04"] == 30.0 and cum["2026-03-31"] == 20.0
    assert out["by_symbol"]["SOLUSDT"]["avg_cost_per_trade"] is None      # no trades → no average


def test_cumulative_net_is_null_for_buckets_not_started(db):
    future = pnl_summary(db, "year", date(2099, 1, 1))
    assert all(p["cumulative_net"] is None for p in future["series"])
