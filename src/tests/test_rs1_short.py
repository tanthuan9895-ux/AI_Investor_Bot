"""RS-1 short book on the SMA trend version: rule, scan, re-arm, exits, one position per coin."""

from datetime import datetime, timedelta, timezone

import pytest

from app.database.models import OHLCVCandle, PaperTrade, Signal
from app.strategy import auto_approval as AA
from app.strategy import sma_trend as T
from app.strategy.paper_executor import check_open_trades_against_candles, find_exit
from tests.conftest import _refresh_freshness, make_config, make_market, make_perp_book

DAY = timedelta(days=1)


def rs1_config(db, **kw):
    values = dict(strategy_type="SMA_TREND", sma_length=50, vol_target_pct=10.0,
                  max_position_pct=25.0, allow_short=True, short_module="FAILED_RALLY",
                  regime_sma_length=100, short_target_r=2.0, short_max_days=15)
    values.update(kw)
    return make_config(db, **values)


def last_closed_open(now=None):
    now = now or datetime.now(timezone.utc)
    return now.replace(hour=0, minute=0, second=0, microsecond=0) - DAY


def add_daily(db, symbol, ohlc, last_open=None):
    """ohlc: list of (open, high, low, close), the last one opening at `last_open`."""
    last_open = last_open or last_closed_open()
    first = last_open - DAY * (len(ohlc) - 1)
    for i, (o, h, l, c) in enumerate(ohlc):
        ot = first + DAY * i
        db.add(OHLCVCandle(symbol=symbol, timeframe="1d", open_time=ot,
                           close_time=ot + DAY - timedelta(milliseconds=1), open=o, high=h, low=l,
                           close=c, volume=1, quote_volume=c, trades_count=1, is_closed=True))
    db.commit()
    _refresh_freshness(db, symbol, "1d")
    return first


def plain(closes):
    return [(c, c * 1.01, c * 0.99, c) for c in closes]


def falling(n, start, step):
    return [start - step * i for i in range(n)]


def failed_rally_bars():
    """60 falling days, a rally to the SMA50 the day before, then a close below the prior low."""
    bars = plain(falling(58, 200.0, 1.0))
    bars.append((143.0, 170.0, 158.0, 160.0))     # rally: high reaches the SMA50 (~166)
    bars.append((159.0, 159.5, 149.0, 150.0))     # failed: close < SMA50 and < previous low 158
    return bars


def bear_btc(db, n=130):
    add_daily(db, "BTCUSDT", plain(falling(n, 60000.0, 100.0)))


def bull_btc(db, n=130):
    add_daily(db, "BTCUSDT", plain([30000.0 + 100.0 * i for i in range(n)]))


# ── Pure rules ───────────────────────────────────────────


def test_failed_rally_and_regime_rules():
    bars = failed_rally_bars()
    c, h, l = [b[3] for b in bars], [b[1] for b in bars], [b[2] for b in bars]
    assert T.failed_rally(c, h, l) is True
    assert T.failed_rally(c[:-1], h[:-1], l[:-1]) is False        # the rally day itself closes above
    assert T.failed_rally(c[:40], h[:40], l[:40]) is None          # warming up
    flat_high = [x * 1.01 for x in c]                              # no touch of the SMA
    assert T.failed_rally(c, flat_high, l) is False
    assert T.btc_bear(falling(120, 100.0, 0.5), 100) is True
    assert T.btc_bear([50.0 + i for i in range(120)], 100) is False
    assert T.btc_bear([1.0] * 50, 100) is None


def test_short_levels_stop_is_five_day_high_with_minimum_distance():
    assert T.short_levels([1, 2, 110, 105, 104, 103, 102], 100.0, 2.0) == (110, 80.0)
    stop, target = T.short_levels([90.0] * 5, 100.0, 2.0)          # highs below the price
    assert stop == pytest.approx(100.5) and target == pytest.approx(99.0)


# ── Scan ─────────────────────────────────────────────────


def test_scan_creates_short_with_levels_in_bear_regime(db):
    cfg = rs1_config(db)
    bear_btc(db)
    add_daily(db, "ETHUSDT", failed_rally_bars())
    make_market(db, "ETHUSDT", mid=150.0)
    out = T.scan_sma_trend(db, "ETHUSDT", cfg)
    assert out["status"] == "STRONG_PROPOSAL" and out["direction"] == "SHORT", out
    s = db.query(Signal).one()
    assert s.stop_loss == pytest.approx(170.0)                    # highest high of the last 5 days
    assert s.take_profit == pytest.approx(150.0 - 2 * 20.0)
    assert s.planned_rr == 2.0 and s.trend_1d == "DOWN"
    assert s.risk_usdt == pytest.approx(s.position_size_qty * 20.0, rel=1e-4)
    assert T.scan_sma_trend(db, "ETHUSDT", cfg)["status"] == "DUPLICATE"


def test_no_short_in_bull_regime_or_without_the_module(db):
    cfg = rs1_config(db)
    bull_btc(db)
    add_daily(db, "ETHUSDT", failed_rally_bars())
    make_market(db, "ETHUSDT", mid=150.0)
    assert "bull regime" in T.scan_sma_trend(db, "ETHUSDT", cfg)["reason"]
    long_only = rs1_config(db, version=2, is_active=False, short_module=None)
    assert "<= SMA50" in T.scan_sma_trend(db, "ETHUSDT", long_only)["reason"]
    assert db.query(Signal).count() == 0


def closed_short(db, cfg, exit_time, reason):
    db.add(PaperTrade(trade_uid=f"t{reason}{exit_time.timestamp()}", signal_uid=f"s{exit_time.timestamp()}",
                      strategy_version=cfg.version, symbol="ETHUSDT", direction="SHORT",
                      status="CLOSED_SL", planned_entry=150, actual_entry=150, entry_time=exit_time - DAY,
                      quantity=1, notional_usdt=150, stop_loss=170, take_profit=110,
                      exit_time=exit_time, exit_reason=reason, net_pnl=-1))
    db.commit()


@pytest.mark.parametrize("reason,exit_offset_h,armed", [
    ("SL", -30, True),      # a close with the condition false came after the exit
    ("SL", -10, False),     # only the triggering close came after the exit
    ("REGIME", -10, True),  # no re-arm needed after a regime exit
])
def test_rearm_after_stop_target_or_time_exit(db, reason, exit_offset_h, armed):
    cfg = rs1_config(db)
    bear_btc(db)
    add_daily(db, "ETHUSDT", failed_rally_bars())
    make_market(db, "ETHUSDT", mid=150.0)
    last_close = last_closed_open() + DAY
    closed_short(db, cfg, last_close + timedelta(hours=exit_offset_h), reason)
    out = T.scan_sma_trend(db, "ETHUSDT", cfg)
    assert (out["status"] == "STRONG_PROPOSAL") is armed, out


def test_one_position_per_coin(db):
    cfg = rs1_config(db)
    bear_btc(db)
    add_daily(db, "ETHUSDT", failed_rally_bars())
    make_market(db, "ETHUSDT", mid=150.0)
    db.add(PaperTrade(trade_uid="L", signal_uid="L", strategy_version=cfg.version, symbol="ETHUSDT",
                      direction="LONG", status="OPEN", planned_entry=150, actual_entry=150,
                      entry_time=datetime.now(timezone.utc), quantity=1, notional_usdt=150))
    db.commit()
    assert "LONG position already open" in T.scan_sma_trend(db, "ETHUSDT", cfg)["reason"]


# ── Execution and exits ──────────────────────────────────


def test_short_signal_executes_as_perp_with_levels(db, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "paper_auto_approve", True)
    cfg = rs1_config(db)
    bear_btc(db)
    add_daily(db, "ETHUSDT", failed_rally_bars())
    make_market(db, "ETHUSDT", mid=150.0)
    make_perp_book(db, "ETHUSDT", mid=150.05)
    T.scan_sma_trend(db, "ETHUSDT", cfg)
    out = AA.auto_approve_pending()
    assert out["results"][0]["status"] == "APPROVED_AND_EXECUTED", out
    t = db.query(PaperTrade).one()
    assert t.direction == "SHORT" and t.market == "USDM_PERP"
    assert t.stop_loss == pytest.approx(170.0) and t.take_profit == pytest.approx(110.0)
    assert check_open_trades_against_candles() == []           # nothing hit yet


def open_short(db, cfg, entry_time):
    t = PaperTrade(trade_uid="S", signal_uid="S", strategy_version=cfg.version, symbol="ETHUSDT",
                   direction="SHORT", status="OPEN", planned_entry=150, actual_entry=150,
                   entry_time=entry_time, quantity=1, notional_usdt=150, stop_loss=1000.0,
                   take_profit=1.0, market="USDM_PERP")
    db.add(t)
    db.commit()
    return t


def test_time_exit_after_15_daily_bars(db):
    cfg = rs1_config(db)
    bear_btc(db)
    first = add_daily(db, "ETHUSDT", plain(falling(40, 200.0, 1.0)))
    entry = first + DAY * 20 + timedelta(minutes=10)              # just after the open of bar 20
    t = open_short(db, cfg, entry)
    ref, reason, when = find_exit(db, t, datetime.now(timezone.utc), cfg)
    assert reason == "TIME" and when == first + DAY * 35          # close of the 15th bar (20..34)
    assert ref == pytest.approx(200.0 - 34)


def test_regime_exit_when_btc_closes_above_its_sma(db):
    cfg = rs1_config(db)
    btc = plain(falling(125, 60000.0, 100.0)) + plain([70000.0] * 5)   # BTC jumps above SMA100
    add_daily(db, "BTCUSDT", btc)
    first = add_daily(db, "ETHUSDT", plain(falling(40, 200.0, 1.0)))
    entry = first + DAY * 30 + timedelta(minutes=10)
    t = open_short(db, cfg, entry)
    ref, reason, when = find_exit(db, t, datetime.now(timezone.utc), cfg)
    assert reason == "REGIME" and when == first + DAY * 36        # first BTC close above (bar 35)


def test_stop_before_signal_exit(db):
    cfg = rs1_config(db)
    bear_btc(db)
    first = add_daily(db, "ETHUSDT", plain(falling(40, 200.0, 1.0)))
    entry = first + DAY * 20 + timedelta(minutes=10)
    t = open_short(db, cfg, entry)
    t.stop_loss = 182.0                                           # 1h bar on day 21 goes above
    db.commit()
    ot = first + DAY * 21 + timedelta(hours=3)
    db.add(OHLCVCandle(symbol="ETHUSDT", timeframe="1h", open_time=ot,
                       close_time=ot + timedelta(hours=1) - timedelta(milliseconds=1), open=179,
                       high=183, low=178, close=180, volume=1, quote_volume=1, trades_count=1,
                       is_closed=True))
    db.commit()
    ref, reason, when = find_exit(db, t, datetime.now(timezone.utc), cfg)
    assert reason == "SL" and ref == 182.0 and when == ot
