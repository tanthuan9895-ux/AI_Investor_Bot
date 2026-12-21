"""Step 4: cost engine in paper trading — normal / partial fills, rejected simulated orders,
stale data, missing book, duplicates, position closure, marks, stage separation."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.database.models import (
    FeeSchedule,
    MarketSnapshot,
    OHLCVCandle,
    PaperOrder,
    PaperTrade,
    PortfolioState,
    Signal,
    StrategyConfig,
    TradeCostRecord,
)
from app.main import app
from app.strategy import paper_executor as PE
from app.strategy.approval_service import approve_signal
from tests.conftest import (
    add_funding,
    make_candles,
    make_config,
    make_market,
    make_perp_book,
    make_signal,
)


def sig(db, uid):
    db.expire_all()
    return db.query(Signal).filter_by(signal_uid=uid).one()


def open_trade(db, **market):
    """Config + market + signal + executed entry at the real current time."""
    make_config(db)
    make_market(db, **market)
    make_signal(db, signal_uid="s1")
    res = approve_signal("s1")
    assert res["status"] == "APPROVED_AND_EXECUTED", res
    db.expire_all()
    return db.query(PaperTrade).one()


def next_hour(dt):
    return dt.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)


def add_bar(db, open_time, o, h, low, c, closed=True, symbol="BTCUSDT"):
    db.add(OHLCVCandle(symbol=symbol, timeframe="1h", open_time=open_time,
                       close_time=open_time + timedelta(hours=1) - timedelta(milliseconds=1),
                       open=o, high=h, low=low, close=c, volume=1, quote_volume=100,
                       trades_count=1, is_closed=closed))
    db.commit()


# ── Entry ────────────────────────────────────────────────


def test_normal_market_entry_walks_the_book(db):
    t = open_trade(db)
    # asks 100.05 x5, 100.06 x5 -> 10 units: VWAP 100.055; mid 100
    assert t.quantity == 10 and t.requested_quantity == 10
    assert t.entry_mid == 100.0
    assert t.actual_entry == pytest.approx(100.055)
    assert t.entry_spread_cost == pytest.approx(0.5)        # (100.05 - 100) x 10
    assert t.entry_slippage_cost == pytest.approx(0.05)     # (100.055 - 100.05) x 10
    assert t.entry_impact_cost == 0                         # flat candles -> sigma 0
    assert t.entry_fee == pytest.approx(1.00055)            # 0.1 % taker on 1000.55
    assert t.notional_usdt == pytest.approx(1000.55)
    o = db.query(PaperOrder).filter_by(order_uid=t.entry_order_uid).one()
    assert (o.purpose, o.status, o.side, o.order_type, o.time_in_force) == (
        "ENTRY", "FILLED", "BUY", "MARKET", "IOC")
    assert o.snapshot_id is not None and o.snapshot_age_seconds < 60
    rec = db.get(TradeCostRecord, o.cost_record_id)
    assert (rec.context, rec.leg, rec.ref_id) == ("PAPER", "ENTRY", o.order_uid)
    assert rec.snapshot_id == o.snapshot_id and rec.provenance["mid"] == "OBSERVED"
    assert sig(db, "s1").approval_status == "APPROVED"


def test_partial_fill_when_book_is_thin(db):
    t = open_trade(db, levels=1)          # only 5 units offered
    assert (t.quantity, t.requested_quantity) == (5, 10)
    o = db.query(PaperOrder).filter_by(order_uid=t.entry_order_uid).one()
    assert o.status == "PARTIALLY_FILLED" and float(o.filled_qty) == 5
    assert "INSUFFICIENT_DEPTH" in o.warnings
    assert t.planned_risk_usdt == pytest.approx(25.0)   # (100 - 95) x 5 filled


def test_marketable_limit_is_ioc_and_capped(db):
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="l1")
    res = approve_signal("l1", order_type="LIMIT", limit_price=100.05)
    assert res["status"] == "APPROVED_AND_EXECUTED" and res["order_status"] == "PARTIALLY_FILLED"
    assert res["quantity"] == 5   # only the 100.05 level is at/below the limit


@pytest.mark.parametrize("setup,code", [
    (dict(age_seconds=900), "STALE_ORDER_BOOK"),
    (dict(mid=94.0), "PRICE_BEYOND_LEVELS"),
    (dict(mid=111.0), "PRICE_BEYOND_LEVELS"),
])
def test_rejected_simulated_orders(db, setup, code):
    make_config(db)
    make_market(db, **setup)
    make_signal(db, signal_uid="r")
    res = approve_signal("r")
    assert res["status"] == "ORDER_REJECTED" and res["order_code"] == code
    assert sig(db, "r").approval_status == "PENDING"          # can be retried
    assert db.query(PaperTrade).count() == 0
    o = db.query(PaperOrder).one()
    assert (o.status, o.reject_code, float(o.filled_qty)) == ("REJECTED", code, 0)


def test_limit_not_marketable_rejected(db):
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="l2")
    res = approve_signal("l2", order_type="LIMIT", limit_price=99.0)
    assert res["order_code"] == "LIMIT_NOT_MARKETABLE"


def test_missing_order_book_is_reported_and_blocks_entry(db):
    make_config(db)
    make_candles(db, "BTCUSDT", "1h", [100.0] * 30)
    make_signal(db, signal_uid="nb")
    res = approve_signal("nb")
    assert res["order_code"] == "NO_ORDER_BOOK"
    assert "no order book" in res["reason"]


def test_stale_candles_block_new_entries(db):
    make_config(db)
    make_market(db, candles=False)
    make_candles(db, "BTCUSDT", "1h", [100.0] * 30,
                 end_closed_at=datetime.now(timezone.utc) - timedelta(hours=5))
    make_signal(db, signal_uid="st")
    res = approve_signal("st")
    assert res["order_code"] == "STALE_DATA"
    assert db.query(PaperTrade).count() == 0


def test_rejected_order_can_be_retried_once_data_is_fresh(db):
    make_config(db)
    make_market(db, age_seconds=900)
    make_signal(db, signal_uid="rt")
    assert approve_signal("rt")["order_code"] == "STALE_ORDER_BOOK"
    make_market(db, candles=False)       # a fresh snapshot arrives
    assert approve_signal("rt")["status"] == "APPROVED_AND_EXECUTED"
    statuses = sorted(o.status for o in db.query(PaperOrder).all())
    assert statuses == ["FILLED", "REJECTED"]


# ── Duplicates ───────────────────────────────────────────


def test_duplicate_entries_prevented(db):
    t = open_trade(db)
    assert approve_signal("s1")["code"] == "CONFLICT"
    s = sig(db, "s1")
    cfg = db.query(StrategyConfig).one()
    again = PE.execute_paper_entry(s, cfg)
    assert again.trade.trade_uid == t.trade_uid
    assert db.query(PaperOrder).filter_by(purpose="ENTRY").count() == 1


def test_db_refuses_second_filled_entry_order(db):
    kw = dict(signal_uid="x", purpose="ENTRY", symbol="BTCUSDT", side="BUY", order_type="MARKET",
              requested_qty=1, filled_qty=1, status="FILLED", warnings=[])
    db.add(PaperOrder(order_uid="o1", **kw))
    db.commit()
    db.add(PaperOrder(order_uid="o2", **kw))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()
    # rejected attempts (filled 0) are not limited
    db.add(PaperOrder(order_uid="o3", **{**kw, "filled_qty": 0, "status": "REJECTED"}))
    db.add(PaperOrder(order_uid="o4", **{**kw, "filled_qty": 0, "status": "REJECTED"}))
    db.commit()


# ── Position closure ─────────────────────────────────────


def test_take_profit_closes_with_observed_book_shape(db):
    t = open_trade(db)
    bar = next_hour(t.entry_time)
    add_bar(db, bar, 100.5, 111.0, 100.0, 110.5)
    now = bar + timedelta(minutes=30)
    make_market(db, mid=110.5, candles=False, now=now)        # fresh book at check time
    [res] = PE.check_open_trades_against_candles(now=now)
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert (t.status, t.exit_reason, res["market_data_source"]) == ("CLOSED_TP", "TP", "ORDER_BOOK_SNAPSHOT")
    assert t.exit_mid == pytest.approx(110.0)                 # the target, not the later price
    assert t.exit_time == bar
    # the book observed at check time (mid 110.5) is recentred on the 110 target
    r = 110 / 110.5
    touch, vwap = 110.45 * r, (110.45 + 110.44) / 2 * r
    assert t.exit_spread_cost == pytest.approx((110 - touch) * 10)
    assert t.exit_slippage_cost == pytest.approx((touch - vwap) * 10)
    assert t.exit_price == pytest.approx(vwap)
    assert t.gross_pnl == pytest.approx(100.0)               # (110 - 100) x 10 at mid
    assert t.total_costs == pytest.approx(t.total_fees + 0.5 + 0.05 + (110 - vwap) * 10)
    assert t.net_pnl == pytest.approx(t.gross_pnl - t.total_costs)
    # identity: net = (exit fill - entry fill) x qty - fees
    assert t.net_pnl == pytest.approx((t.exit_price - t.actual_entry) * 10 - t.total_fees)
    assert t.realized_rr == pytest.approx(t.net_pnl / 50.0)
    o = db.query(PaperOrder).filter_by(purpose="EXIT").one()
    assert o.status == "FILLED"
    assert "MID_AT_TRIGGER_PRICE" in o.warnings
    rec = db.get(TradeCostRecord, o.cost_record_id)
    assert rec.leg == "EXIT" and rec.provenance["mid"] == "ASSUMED"


def test_gap_through_stop_fills_at_open_and_missing_book_is_flagged(db):
    t = open_trade(db)
    bar = next_hour(t.entry_time)
    add_bar(db, bar, 94.0, 94.5, 93.0, 94.0)
    now = bar + timedelta(hours=2)            # no fresh snapshot by then
    [res] = PE.check_open_trades_against_candles(now=now)
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert (t.status, t.exit_reason) == ("CLOSED_SL", "SL_GAP")
    assert t.exit_mid == pytest.approx(94.0)
    assert res["market_data_source"] == "FALLBACK_ASSUMED"
    assert "STALE_SNAPSHOT" in res["warnings"]
    assert t.net_pnl < t.gross_pnl < 0


def test_entry_bar_before_entry_is_ignored(db):
    t = open_trade(db)
    entry_bar = t.entry_time.replace(minute=0, second=0, microsecond=0)
    # the entry hour's bar (forming) already spans both levels, but only before the entry
    assert not db.query(OHLCVCandle).filter_by(symbol="BTCUSDT", timeframe="1h",
                                               open_time=entry_bar).first()
    add_bar(db, entry_bar, 100, 120, 80, 100, closed=False)
    assert PE.check_open_trades_against_candles() == []
    assert db.query(PaperTrade).one().status == "OPEN"


def test_snapshot_inside_entry_hour_can_trigger_stop(db):
    t = open_trade(db)
    seen_at = t.entry_time + timedelta(seconds=1)
    if seen_at >= next_hour(t.entry_time):
        pytest.skip("entry too close to the hour boundary")
    make_market(db, mid=94.5, candles=False, now=seen_at + timedelta(seconds=30), age_seconds=30)
    [res] = PE.check_open_trades_against_candles(now=seen_at + timedelta(seconds=40))
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert t.exit_reason == "SL" and t.exit_mid == pytest.approx(94.5)


def test_manual_close_walks_current_book(db):
    t = open_trade(db)
    make_market(db, mid=102.0, candles=False)
    res = PE.close_trade_manually(t.trade_uid)
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert t.status == "CLOSED_MANUAL" and res["market_data_source"] == "ORDER_BOOK_SNAPSHOT"
    assert t.exit_mid == pytest.approx(102.0) and t.exit_price == pytest.approx(101.945)
    rec = db.query(TradeCostRecord).filter_by(leg="EXIT").one()
    assert rec.provenance["mid"] == "OBSERVED"
    assert PE.close_trade_manually(t.trade_uid) is None       # already closed


def test_concurrent_exit_paths_close_once(db):
    t = open_trade(db)
    bar = next_hour(t.entry_time)
    add_bar(db, bar, 100.5, 111.0, 100.0, 110.5)
    now = bar + timedelta(minutes=5)
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(PE.check_open_trades_against_candles, now) for _ in range(3)]
        futures.append(pool.submit(PE.close_trade_manually, t.trade_uid, "MANUAL", now))
        [f.result() for f in futures]
    assert db.query(PaperOrder).filter_by(purpose="EXIT").count() == 1
    assert db.query(TradeCostRecord).filter_by(leg="EXIT").count() == 1


# ── Marks, portfolio, stages ─────────────────────────────


def test_unrealized_pnl_uses_documented_mark(db):
    t = open_trade(db)
    make_market(db, mid=101.0, candles=False)
    c = TestClient(app)
    [p] = c.get("/api/trading/positions?state=open").json()["positions"]
    assert p["mark_source"] == "ORDER_BOOK_MID" and p["mark_price"] == pytest.approx(101.0)
    assert p["unrealized_pnl"] == pytest.approx((101.0 - t.actual_entry) * 10 - t.entry_fee)
    assert p["unrealized_excludes_exit_costs"] is True

    PE.check_open_trades_against_candles()
    snap = db.query(PortfolioState).order_by(PortfolioState.id.desc()).first()
    assert snap.unrealized_pnl == pytest.approx(round(p["unrealized_pnl"], 2))
    assert snap.equity == pytest.approx(10000 + snap.unrealized_pnl, abs=0.01)
    assert snap.cash == pytest.approx(10000 - t.notional_usdt - t.entry_fee, abs=0.01)


def test_mark_falls_back_to_candle_close_when_book_stale(db):
    open_trade(db)
    from app.strategy.marks import mark_price
    later = datetime.now(timezone.utc) + timedelta(minutes=20)
    m = mark_price(db, "BTCUSDT", later)
    assert m.source == "LAST_1H_CANDLE_CLOSE" and m.price == 100.0
    assert mark_price(db, "ETHUSDT", later) is None


def test_pipeline_keeps_stages_separate(db):
    open_trade(db)
    make_signal(db, signal_uid="w", status="WATCHLIST", approval_status="NOT_ACTIONABLE")
    make_signal(db, signal_uid="rej")
    approve_signal("w")
    from app.strategy.approval_service import reject_signal
    reject_signal("rej", "no")
    make_signal(db, signal_uid="stale")
    body = TestClient(app).get("/api/trading/pipeline").json()
    assert body["signals_generated"]["total"] == 4
    assert body["signals_approved"] == 1
    assert body["orders_simulated"]["entry"] == {"FILLED": 1}
    assert body["paper_trades_executed"] == 1
    assert (body["open_positions"], body["closed_positions"]) == (1, 0)


def test_api_rejected_order_and_orders_listing(db):
    make_config(db)
    make_market(db, age_seconds=900)
    make_signal(db, signal_uid="api")
    c = TestClient(app)
    r = c.post("/api/trading/signals/api/approve", json={"approved_by": "t"})
    assert r.status_code == 409 and "STALE_ORDER_BOOK" in r.json()["detail"]
    orders = c.get("/api/trading/orders?status=REJECTED").json()["orders"]
    assert len(orders) == 1 and orders[0]["simulated"] is True
    assert c.post("/api/trading/signals/api/approve",
                  json={"order_type": "LIMIT"}).status_code == 400  # LIMIT needs a price


def test_api_approve_limit_and_trade_costs(db):
    make_config(db)
    make_market(db)
    make_signal(db, signal_uid="ok")
    c = TestClient(app)
    r = c.post("/api/trading/signals/ok/approve", json={"order_type": "LIMIT", "limit_price": 100.06})
    assert r.status_code == 200 and r.json()["order_status"] == "FILLED"
    [t] = c.get("/api/trading/trades").json()["trades"]
    assert t["costs"]["entry"]["spread"] == pytest.approx(0.5)
    assert t["entry_order_uid"] == r.json()["order_uid"]


def test_no_real_order_capability_anywhere():
    from app.quality_gate.system_validator import scan_for_order_capability
    assert scan_for_order_capability() == []


def test_cash_rechecked_at_actual_fill_price(db):
    # planned 990 USDT passes the pre-trade check (990 x 1.002 <= 1001), but the book
    # fills at 100.055 -> 1000.55 + 1.00 fee > 1001 available
    make_config(db, paper_equity=1001.0)
    make_market(db)
    make_signal(db, signal_uid="cash", risk_usdt=5.0, position_size_usdt=990.0)
    res = approve_signal("cash")
    assert res["order_code"] == "INSUFFICIENT_CASH"
    assert db.query(PaperTrade).count() == 0


# ── SHORT = 1x USD-M perpetual (strategy v2, allow_short=true) ──
# Spot book: mid 100, bids 99.95/99.94...; perp book: mid 100.08 (+8 bps basis), bids
# 100.06/100.05... The perp shape is recentred on the spot reference: ratio R = 100/100.08.

R = 100 / 100.08
PERP_TAKER = 0.0005


def open_short(db, perp=True, **market):
    make_config(db, allow_short=True)
    make_market(db, **market)
    if perp:
        make_perp_book(db)
    make_signal(db, signal_uid="sh", direction="SHORT", stop_loss=105.0, take_profit=90.0)
    res = approve_signal("sh")
    assert res["status"] == "APPROVED_AND_EXECUTED", res
    db.expire_all()
    return db.query(PaperTrade).one()


def test_short_entry_uses_perp_book_shape_and_perp_fees(db):
    t = open_short(db)
    b1, b2 = 100.06 * R, 100.05 * R
    vwap = (b1 + b2) / 2
    assert (t.direction, t.market, t.quantity) == ("SHORT", "USDM_PERP", 10)
    assert t.entry_mid == pytest.approx(100.0)              # spot reference, not the perp mid
    assert t.actual_entry == pytest.approx(vwap)
    assert t.entry_spread_cost == pytest.approx((100 - b1) * 10)
    assert t.entry_slippage_cost == pytest.approx((b1 - vwap) * 10)
    assert t.entry_fee == pytest.approx(vwap * 10 * PERP_TAKER)   # perp taker, not spot 0.1 %
    assert t.entry_basis_bps == pytest.approx(8.0)
    assert t.planned_risk_usdt == pytest.approx(50.0)
    o = db.query(PaperOrder).filter_by(order_uid=t.entry_order_uid).one()
    assert (o.side, o.status, o.market) == ("SELL", "FILLED", "USDM_PERP")
    assert "PERP_BOOK_SHAPE_ON_SPOT_REFERENCE" in o.warnings
    perp_snap = db.query(MarketSnapshot).filter_by(market="USDM_PERP").one()
    assert o.snapshot_id == perp_snap.id
    rec = db.get(TradeCostRecord, o.cost_record_id)
    assert float(rec.fee_rate) == pytest.approx(PERP_TAKER)
    assert db.get(FeeSchedule, rec.fee_schedule_id).market == "USDM_PERP"


@pytest.mark.parametrize("perp_age,code", [(None, "NO_PERP_ORDER_BOOK"),
                                           (900, "STALE_PERP_ORDER_BOOK")])
def test_short_refused_without_fresh_perp_book(db, perp_age, code):
    make_config(db, allow_short=True)
    make_market(db)
    if perp_age is not None:
        make_perp_book(db, age_seconds=perp_age)
    make_signal(db, signal_uid="np", direction="SHORT", stop_loss=105.0, take_profit=90.0)
    res = approve_signal("np")
    assert res["status"] == "ORDER_REJECTED" and res["order_code"] == code
    assert db.query(PaperTrade).count() == 0


def test_short_take_profit_settles_funding_received(db):
    t = open_short(db)
    entry = t.entry_time
    bar = next_hour(entry)
    add_funding(db, "BTCUSDT", entry - timedelta(hours=1), 0.01, 100)     # before entry: ignored
    add_funding(db, "BTCUSDT", entry + (bar - entry) / 2, 0.0001, 95)     # held: counts
    add_funding(db, "BTCUSDT", bar + timedelta(minutes=1), 0.01, 90)      # after exit: ignored
    add_bar(db, bar, 99.5, 100.0, 89.0, 89.5)
    now = bar + timedelta(minutes=30)
    make_market(db, mid=89.5, candles=False, now=now)
    make_perp_book(db, mid=89.6, now=now)
    [res] = PE.check_open_trades_against_candles(now=now)
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert (t.status, t.exit_reason, res["market"]) == ("CLOSED_TP", "TP", "USDM_PERP")
    assert t.exit_mid == pytest.approx(90.0)
    o = db.query(PaperOrder).filter_by(purpose="EXIT").one()
    assert (o.side, o.market) == ("BUY", "USDM_PERP")
    assert t.exit_price > t.exit_mid                          # buying back pays the ask
    assert t.exit_fee == pytest.approx(t.exit_price * 10 * PERP_TAKER)
    assert t.funding_events == 1
    assert t.funding_pnl == pytest.approx(0.0001 * 10 * 95)   # short receives positive funding
    assert t.gross_pnl == pytest.approx(100.0)               # (100 - 90) x 10 at reference
    assert t.net_pnl == pytest.approx(t.gross_pnl - t.total_costs + t.funding_pnl)
    # identity: net = (entry fill - exit fill) x qty - fees + funding
    assert t.net_pnl == pytest.approx((t.actual_entry - t.exit_price) * 10 - t.total_fees
                                      + t.funding_pnl)
    assert t.exit_basis_bps == pytest.approx((89.6 - 89.5) / 89.5 * 1e4, abs=1e-3)
    assert "FUNDING_DATA_INCOMPLETE" not in o.warnings


def test_short_stop_pays_negative_funding(db):
    t = open_short(db)
    bar = next_hour(t.entry_time)
    add_funding(db, "BTCUSDT", t.entry_time + (bar - t.entry_time) / 2, -0.0002, None)  # no mark
    add_bar(db, bar, 100.5, 106.0, 100.0, 105.5)
    now = bar + timedelta(hours=2)
    PE.check_open_trades_against_candles(now=now)
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert t.status == "CLOSED_SL" and t.exit_mid == pytest.approx(105.0)
    assert t.gross_pnl == pytest.approx(-50.0)
    # mark missing -> last closed 1h spot close (100) is used and flagged
    assert t.funding_pnl == pytest.approx(-0.0002 * 10 * 100)
    o = db.query(PaperOrder).filter_by(purpose="EXIT").one()
    assert "FUNDING_MARK_FROM_SPOT_CANDLE" in o.warnings
    assert t.net_pnl == pytest.approx(t.gross_pnl - t.total_costs + t.funding_pnl)
    assert t.net_pnl < t.gross_pnl < 0


def test_short_without_funding_data_is_flagged_not_hidden(db):
    t = open_short(db)
    make_market(db, mid=101.0, candles=False)
    make_perp_book(db, mid=101.08)
    res = PE.close_trade_manually(t.trade_uid)
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert t.status == "CLOSED_MANUAL" and t.funding_pnl == 0 and t.funding_events == 0
    assert "FUNDING_DATA_INCOMPLETE" in res["warnings"]
    assert t.exit_mid == pytest.approx(101.0)                  # observed spot mid


def test_short_unrealized_includes_accrued_funding(db):
    t = open_short(db)
    add_funding(db, "BTCUSDT", t.entry_time + timedelta(microseconds=1), 0.0003, 100)  # already past
    make_market(db, mid=99.0, candles=False)
    c = TestClient(app)
    [p] = c.get("/api/trading/positions?state=open").json()["positions"]
    fund = 0.0003 * 10 * 100
    assert p["market"] == "USDM_PERP" and p["accrued_funding"] == pytest.approx(fund)
    assert p["unrealized_pnl"] == pytest.approx((t.actual_entry - 99.0) * 10 - t.entry_fee + fund)


def test_long_stays_on_spot_without_funding(db):
    t = open_trade(db)
    assert t.market == "SPOT" and t.entry_basis_bps is None
    add_funding(db, "BTCUSDT", t.entry_time + timedelta(seconds=1), 0.01, 100)
    make_market(db, mid=102.0, candles=False)
    PE.close_trade_manually(t.trade_uid)
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert t.funding_pnl is None and t.net_pnl == pytest.approx(t.gross_pnl - t.total_costs)


def test_short_still_refused_when_config_disallows_it(db):
    make_config(db)                                           # allow_short=False
    make_market(db)
    make_perp_book(db)
    make_signal(db, signal_uid="ns", direction="SHORT", stop_loss=105.0, take_profit=90.0)
    res = approve_signal("ns")
    assert res["code"] == "NOT_ACTIONABLE"
    assert db.query(PaperTrade).count() == 0
