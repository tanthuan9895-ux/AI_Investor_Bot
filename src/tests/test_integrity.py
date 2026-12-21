"""Step 7: the integrity checks must detect real defects, not just pass."""

from datetime import datetime, timedelta, timezone

from app.database.models import (
    BacktestRun,
    MarketSnapshot,
    OHLCVCandle,
    PaperTrade,
    WalkForwardWindow,
)
from app.validation import integrity as I
from tests.conftest import make_candles

UTC = timezone.utc
T0 = datetime(2026, 6, 1, tzinfo=UTC)


def by_check(results, name):
    return next(r for r in results if r["check"] == name)


def test_candles_pass_then_detect_gap_and_bad_ohlc(db):
    make_candles(db, "BTCUSDT", "1h", [100.0] * 30)
    assert by_check(I.check_candles(db), "candles BTCUSDT 1h")["status"] == "PASS"
    assert by_check(I.check_candles(db), "candles ETHUSDT 1h")["status"] == "INCONCLUSIVE"

    rows = db.query(OHLCVCandle).filter_by(symbol="BTCUSDT").order_by(OHLCVCandle.open_time).all()
    db.delete(rows[10])                 # gap
    rows[20].low = rows[20].close * 1.5  # low above close
    db.commit()
    r = by_check(I.check_candles(db), "candles BTCUSDT 1h")
    assert r["status"] == "FAIL"
    assert r["evidence"]["gaps"] == 1 and r["evidence"]["invalid_ohlc"] == 1


def test_forming_candle_only_allowed_as_latest(db):
    make_candles(db, "BTCUSDT", "1h", [100.0] * 5, forming=True)
    r = by_check(I.check_candles(db), "candles BTCUSDT 1h")
    assert r["status"] == "PASS" and r["evidence"]["forming_candles"] == 1
    first = db.query(OHLCVCandle).filter_by(symbol="BTCUSDT").order_by(OHLCVCandle.open_time).first()
    first.is_closed = False
    db.commit()
    assert by_check(I.check_candles(db), "candles BTCUSDT 1h")["status"] == "FAIL"


def snapshot(db, t):
    db.add(MarketSnapshot(symbol="BTCUSDT", observed_at=t, source="TEST", best_bid=99.9,
                          best_ask=100.1, bid_qty=1, ask_qty=1, mid=100, spread_bps=20,
                          depth_limit=1, bids=[["99.9", "1"]], asks=[["100.1", "1"]],
                          last_update_id=1))


def test_snapshot_cadence_detects_missed_runs(db):
    for i in range(13):
        snapshot(db, T0 + timedelta(minutes=5 * i))
    db.commit()
    assert by_check(I.check_snapshot_cadence(db), "order book snapshots BTCUSDT")["status"] == "PASS"
    snapshot(db, T0 + timedelta(minutes=5 * 12 + 30))   # 30 min gap
    db.commit()
    r = by_check(I.check_snapshot_cadence(db), "order book snapshots BTCUSDT")
    assert r["status"] == "FAIL" and r["evidence"]["gaps_over_10min"] == 1


def _run(trades, scenarios=None, split="FULL"):
    return BacktestRun(strategy_version=1, symbol="BTCUSDT", status="COMPLETED", start_date=T0,
                       end_date=T0 + timedelta(days=90), data_split=split,
                       cost_report={"trades": trades, "scenarios": scenarios or {}})


def _trade(net="7.000000", gross="10"):
    return {"entry_time": T0.isoformat(), "gross_pnl": gross, "fees": "2.000001",
            "spread": "0.5", "slippage": "0.499999", "impact": "0", "net_pnl": net}


def test_backtest_identity_tolerates_rounding_but_not_errors(db):
    db.add(_run([_trade()],
                {"NORMAL": {"metrics": {"total_trades": 1, "gross_pnl": 10, "total_cost": 3, "net_pnl": 7}},
                 "NO_COSTS": {"metrics": {"total_trades": 1, "gross_pnl": 10, "total_cost": 0, "net_pnl": 10}}}))
    db.add(_run([_trade(net="7.000002")]))      # 2e-6: within 6-dp rounding of 5 fields
    db.commit()
    assert all(r["status"] == "PASS" for r in I.check_backtests(db))
    db.add(_run([_trade(net="7.01")],
                {"NORMAL": {"metrics": {"total_trades": 1}}, "CONSERVATIVE": {"metrics": {"total_trades": 2}}}))
    db.commit()
    res = I.check_backtests(db)
    assert by_check(res, "per-trade net = gross - costs + funding")["evidence"]["violations"] == 1
    assert by_check(res, "scenario consistency (same paths, identity)")["status"] == "FAIL"


def test_walk_forward_detects_overlapping_oos(db):
    run = _run([], {"NORMAL": {"total_trades": 5}}, split="WALK_FORWARD")
    db.add(run)
    db.commit()
    d = timedelta(days=30)
    for i, (ts, te) in enumerate([(T0 + d, T0 + 2 * d), (T0 + 2 * d, T0 + 3 * d)]):
        db.add(WalkForwardWindow(backtest_id=run.id, window_index=i, train_start=ts - d,
                                 train_end=ts, test_start=ts, test_end=te, train_trades=4,
                                 test_trades=[2, 3][i]))
    db.commit()
    assert I.check_walk_forward(db)[0]["status"] == "PASS"
    w = db.query(WalkForwardWindow).filter_by(window_index=1).one()
    w.test_start = w.train_end = T0 + d + timedelta(days=10)   # overlaps window 0
    db.commit()
    r = I.check_walk_forward(db)[0]
    assert r["status"] == "FAIL" and "OOS not contiguous" in str(r["evidence"]["problems"])


def _paper(db, uid, **kw):
    v = dict(trade_uid=uid, signal_uid=f"s-{uid}", strategy_version=1, symbol="BTCUSDT",
             direction="LONG", status="CLOSED_TP", planned_entry=100, actual_entry=100,
             entry_time=T0, quantity=1, notional_usdt=100, stop_loss=95, take_profit=110,
             exit_price=110, exit_time=T0 + timedelta(hours=1), gross_pnl=10, total_fees=0.2,
             net_pnl=9.8)
    v.update(kw)
    db.add(PaperTrade(**v))
    db.commit()


def test_paper_consistency(db):
    assert I.check_paper(db)[0]["status"] == "INCONCLUSIVE"
    _paper(db, "a")
    _paper(db, "b", status="OPEN", exit_time=None, exit_price=None, gross_pnl=None, net_pnl=None)
    assert I.check_paper(db)[0]["status"] == "PASS"
    _paper(db, "c", net_pnl=9.0)                               # net != gross - fees
    _paper(db, "d", status="OPEN", exit_time=None, net_pnl=1.0)  # open with PnL
    r = I.check_paper(db)[0]
    assert r["status"] == "FAIL"
    issues = {i["issue"] for i in r["evidence"]["issues"]}
    assert {"net != gross - costs + funding", "open trade has exit data"} <= issues


def test_monthly_sums_match_all_time(db):
    _paper(db, "a", exit_time=datetime(2026, 5, 31, 23, 59, 59, 999_000, tzinfo=UTC))
    _paper(db, "b", exit_time=datetime(2026, 6, 1, tzinfo=UTC), net_pnl=-5, gross_pnl=-4.8)
    r = I.check_analytics(db)[0]
    assert r["status"] == "PASS" and r["evidence"]["months"] == 2


def test_security_scan_is_clean():
    assert I.check_security()[0]["status"] == "PASS"
