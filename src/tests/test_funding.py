"""SHORT as 1x USD-M perpetual: funding settlement (pure), perp fees and funding in
backtests, funding-rate sync (fake public client)."""

import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D

import pytest

from app.costs import backtest as CB
from app.costs import engine as E
from app.costs import funding as F
from app.costs import service as S
from app.database.models import FundingRate, OHLCVCandle
from tests.conftest import make_candles

T0 = datetime(2026, 6, 1, tzinfo=timezone.utc)
H = timedelta(hours=1)
SPOT_FEES = E.FeeTerms(D("0.001"), D("0.001"), D("0.25"), confirmed=True, schedule_id=1)
PERP_FEES = E.FeeTerms(D("0.0002"), D("0.0005"), D("0.10"), confirmed=False, schedule_id=2)


def ev(hours, rate, mark="100"):
    return F.FundingEvent(T0 + hours * H, D(rate), None if mark is None else D(mark))


def series(*events):
    return F.FundingSeries(list(events))


# ── Settlement (pure) ────────────────────────────────────


def test_short_receives_positive_funding_long_pays():
    s = series(ev(-8, "0.0001"), ev(0, "0.0001"), ev(8, "0.0001"), ev(16, "-0.0003"))
    short = F.settle(s, direction="SHORT", quantity=D(2), entry_time=T0 + H, exit_time=T0 + 17 * H)
    assert short.events == 2 and short.complete
    assert short.amount == D("0.0001") * 2 * 100 - D("0.0003") * 2 * 100   # +0.02 - 0.06
    long_ = F.settle(s, direction="LONG", quantity=D(2), entry_time=T0 + H, exit_time=T0 + 17 * H)
    assert long_.amount == -short.amount


def test_settlement_window_is_entry_exclusive_exit_inclusive():
    s = series(ev(0, "0.001"), ev(8, "0.001"))
    at_entry = F.settle(s, direction="SHORT", quantity=1, entry_time=T0, exit_time=T0 + 4 * H)
    assert at_entry.events == 0                          # event at the entry instant: not held
    at_exit = F.settle(s, direction="SHORT", quantity=1, entry_time=T0 + H, exit_time=T0 + 8 * H)
    assert at_exit.events == 1                           # event at the exit instant: held


def test_missing_mark_uses_fallback_and_is_flagged():
    s = series(ev(-8, "0"), ev(0, "0.0001", None))
    r = F.settle(s, direction="SHORT", quantity=1, entry_time=T0 - H, exit_time=T0 + H,
                 mark_fallback=lambda t: D("50"))
    assert r.amount == D("0.005") and r.assumed_marks == 1
    assert F.FUNDING_MARK_ASSUMED in r.warnings and r.complete
    r = F.settle(s, direction="SHORT", quantity=1, entry_time=T0 - H, exit_time=T0 + H)
    assert r.events == 0 and not r.complete             # no mark at all: never invented


@pytest.mark.parametrize("entry,exit_,ok", [
    (T0 + H, T0 + 9 * H, True),
    (T0 - 20 * H, T0 + H, False),     # data begins more than 8 h after entry
    (T0 + H, T0 + 40 * H, False),     # data stops more than 8 h before exit
])
def test_coverage(entry, exit_, ok):
    s = series(ev(0, "0.0001"), ev(8, "0.0001"), ev(16, "0.0001"), ev(24, "0.0001"))
    r = F.settle(s, direction="SHORT", quantity=1, entry_time=entry, exit_time=exit_)
    assert r.complete is ok and (F.FUNDING_DATA_INCOMPLETE in r.warnings) is (not ok)


def test_no_series_is_incomplete_zero():
    r = F.settle(None, direction="SHORT", quantity=1, entry_time=T0, exit_time=T0 + H)
    assert r.amount == 0 and not r.complete


# ── Backtest cost application ────────────────────────────


def scenario(name="TEST"):
    a = E.Assumptions(scenario=name, impact_k=D(0), fallback_half_spread_bps=D(1),
                      fallback_slippage_bps=D(2))
    return CB.Scenario(name, a, lambda t: SPOT_FEES, perp_fee_terms_at=lambda t: PERP_FEES)


def short_path():
    return CB.TradePath(direction="SHORT", entry_time=T0, entry_ref=D(100), stop=D(105),
                        target=D(90), exit_time=T0 + 20 * H, exit_ref=D(90), exit_reason="TP")


KW = dict(initial_equity=10000, risk_pct=1, symbol="BTCUSDT")
FUND = series(ev(-8, "0"), ev(8, "0.0001", "95"), ev(16, "0.0002", "92"), ev(24, "0.0001", "88"))


def test_backtest_short_uses_perp_fees_and_funding():
    r = CB.apply_costs([short_path()], scenario(), funding=FUND, **KW)
    [t] = r["trades"]
    assert t["entry_leg"].fee_rate == D("0.0005") and t["exit_leg"].fee_rate == D("0.0005")
    qty = t["rt"].quantity                              # 100 risk / 5 = 20
    assert qty == D(20)
    assert t["funding_pnl"] == D("0.0001") * 20 * 95 + D("0.0002") * 20 * 92   # 0.19 + 0.368
    assert t["net_pnl"] == t["rt"].net_pnl + t["funding_pnl"]
    m = r["metrics"]
    assert m["funding_pnl"] == pytest.approx(0.558) and m["funding_events"] == 2
    assert m["short_trades"] == 1 and m["funding_incomplete_trades"] == 0
    assert m["net_pnl"] == pytest.approx(m["gross_pnl"] - m["total_cost"] + m["funding_pnl"])
    [log] = CB.trade_log(r)
    assert log["market"] == "USDM_PERP" and float(log["funding"]) == pytest.approx(0.558)
    costs = sum(float(log[k]) for k in ("fees", "spread", "slippage", "impact"))
    assert float(log["net_pnl"]) == pytest.approx(float(log["gross_pnl"]) - costs + 0.558)


def test_long_backtest_trades_ignore_funding_and_use_spot_fees():
    p = CB.TradePath(direction="LONG", entry_time=T0, entry_ref=D(100), stop=D(95), target=D(110),
                     exit_time=T0 + 20 * H, exit_ref=D(110), exit_reason="TP")
    r = CB.apply_costs([p], scenario(), funding=FUND, **KW)
    [t] = r["trades"]
    assert t["entry_leg"].fee_rate == D("0.001") and t["funding_pnl"] == 0
    assert r["metrics"]["funding_pnl"] == 0 and r["metrics"]["short_trades"] == 0


def test_funding_is_carry_not_cost():
    nc = CB.apply_costs([short_path()], CB.no_cost_scenario(), funding=FUND, **KW)["metrics"]
    assert nc["total_cost"] == 0 and nc["funding_pnl"] == pytest.approx(0.558)
    assert nc["net_pnl"] == pytest.approx(nc["gross_pnl"] + 0.558)
    base = scenario()
    x2 = CB.stressed(base, name="x2", cost_scale=2)
    r1 = CB.apply_costs([short_path()], base, funding=FUND, **KW)
    r2 = CB.apply_costs([short_path()], x2, funding=FUND, **KW)
    assert r2["metrics"]["funding_pnl"] == r1["metrics"]["funding_pnl"]   # never scaled
    assert r2["trades"][0]["entry_leg"].fee_rate == D("0.001")            # perp 0.05 % x 2
    f3 = CB.stressed(base, name="f3", fee_multiplier=3)
    [t] = CB.apply_costs([short_path()], f3, funding=FUND, **KW)["trades"]
    assert t["entry_leg"].fee_rate == D("0.0015")


def test_backtest_short_without_funding_data_is_counted():
    r = CB.apply_costs([short_path()], scenario(), funding=series(), **KW)
    assert r["metrics"]["funding_incomplete_trades"] == 1
    assert CB.trade_log(r)[0]["warnings"] == [F.FUNDING_DATA_INCOMPLETE]


# ── Funding-rate sync (public endpoint, faked) ───────────


class FakeFundingClient:
    """Serves 8-hourly events from `start` to `end` in pages of at most 1000."""

    def __init__(self, start, end, page=1000):
        self.events, t = [], start
        while t <= end:
            self.events.append({"funding_time": t, "funding_rate": "0.00010000",
                                "mark_price": None if t < start + 72 * H else "100.5"})
            t += 8 * H
        self.page, self.calls = page, []

    async def fetch_funding_rates(self, symbol, start_time=None, limit=1000):
        self.calls.append(start_time)
        start = datetime.fromtimestamp(start_time / 1000, tz=timezone.utc)
        return [e for e in self.events if e["funding_time"] >= start][:min(limit, self.page)]


def test_sync_backfills_from_candles_then_is_incremental(db):
    make_candles(db, "BTCUSDT", "1h", [100.0] * 30)
    oldest = db.query(OHLCVCandle).order_by(OHLCVCandle.open_time).first().open_time
    start = oldest - S.FUNDING_BACKFILL_MARGIN
    client = FakeFundingClient(start - 48 * H, datetime.now(timezone.utc))
    n = asyncio.run(S.sync_funding_rates(db, client, "BTCUSDT"))
    rows = db.query(FundingRate).order_by(FundingRate.funding_time).all()
    assert n == len(rows) and n > 90                      # ~31 days of 8-hourly events
    assert rows[0].funding_time >= start                  # nothing before the backfill start
    assert rows[0].mark_price is None and rows[-1].mark_price == D("100.5")
    assert asyncio.run(S.sync_funding_rates(db, client, "BTCUSDT")) == 0   # idempotent
    last_call = datetime.fromtimestamp(client.calls[-1] / 1000, tz=timezone.utc)
    assert last_call > rows[-1].funding_time              # resumes after the newest event


def test_sync_paginates(db):
    now = datetime.now(timezone.utc)
    client = FakeFundingClient(now - 400 * 24 * H, now, page=1000)
    n = asyncio.run(S.sync_funding_rates(db, client, "ETHUSDT"))
    assert n == db.query(FundingRate).filter_by(symbol="ETHUSDT").count()
    assert len(client.calls) >= 2                          # 1200+ events need two pages


def test_load_funding_series_window(db):
    for h in (0, 8, 16):
        db.add(FundingRate(symbol="BTCUSDT", funding_time=T0 + h * H, funding_rate=D("0.0001"),
                           mark_price=D("100"), source="t"))
    db.commit()
    s = S.load_funding_series(db, "BTCUSDT", T0, T0 + 16 * H)
    assert [e.time for e in s.events] == [T0 + 8 * H, T0 + 16 * H]


# ── Full backtest with SHORT trades against the DB ───────


def test_run_backtest_short_on_perp_with_funding(db, monkeypatch):
    from app.database.models import BacktestRun, FeeSchedule, TradeCostRecord
    from app.quality_gate import backtester
    from app.validation import integrity
    from tests.conftest import make_config
    from tests.test_backtest_costs import _force_signals, _seed_market

    make_config(db, allow_short=True)
    _seed_market(db)
    _force_signals(monkeypatch, direction="DOWN")
    now = datetime.now(timezone.utc)
    t = now.replace(minute=0, second=0, microsecond=0) - 20 * 24 * H
    while t <= now:                                    # 8-hourly funding, +0.01 %
        db.add(FundingRate(symbol="ETHUSDT", funding_time=t, funding_rate=D("0.0001"),
                           mark_price=D("3000"), source="t"))
        t += 8 * H
    db.commit()

    res = backtester.run_backtest("ETHUSDT", 1, now - timedelta(days=8), now)
    assert res["status"] == "COMPLETED", res
    rep = res["cost_report"]
    assert rep["funding_events_loaded"] > 0 and "USD-M perpetual" in rep["short_model"]
    sc = rep["scenarios"]
    n = sc["NORMAL"]["metrics"]["total_trades"]
    assert n >= 2 and sc["NORMAL"]["metrics"]["short_trades"] == n
    for k, v in sc.items():
        m = v["metrics"]
        assert m["funding_incomplete_trades"] == 0 and m["funding_events"] > 0
        assert m["funding_pnl"] > 0                    # shorts receive positive funding
        assert m["net_pnl"] == pytest.approx(m["gross_pnl"] - m["total_cost"] + m["funding_pnl"],
                                             abs=1e-4)
    # same paths -> same funding events in every scenario; amounts differ only because
    # position size follows each scenario's equity
    assert len({v["metrics"]["funding_events"] for v in sc.values()}) == 1
    assert all(tr["market"] == "USDM_PERP" for tr in rep["trades"])
    # every persisted BACKTEST leg is priced with the perp fee schedule
    recs = db.query(TradeCostRecord).filter_by(context="BACKTEST").all()
    assert recs and {db.get(FeeSchedule, r.fee_schedule_id).market for r in recs} == {"USDM_PERP"}
    checks = {c["check"]: c for c in integrity.check_backtests(db)}
    assert checks["per-trade net = gross - costs + funding"]["status"] == "PASS"
    assert checks["scenario consistency (same paths, identity)"]["status"] == "PASS"
    assert db.query(BacktestRun).filter_by(status="COMPLETED").count() == 1
