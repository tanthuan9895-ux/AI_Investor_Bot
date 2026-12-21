"""Collector storage (closed flag, real counts/gaps) and closed-candle freshness."""

from datetime import datetime, timedelta, timezone

from app.collector.collector_service import CollectorService
from app.collector.validator import MAX_STALENESS, check_data_freshness, validate_candles
from app.database.models import DataFreshness, OHLCVCandle

H = timedelta(hours=1)


def kline(open_time, close=100.0):
    return {
        "open_time": open_time, "close_time": open_time + H - timedelta(milliseconds=1),
        "open": close, "high": close + 1, "low": close - 1, "close": close,
        "volume": 10.0, "quote_volume": 1000.0, "trades_count": 5,
    }


def test_upsert_marks_forming_candle_and_counts_from_db(db):
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    # 5 closed bars with one missing bar (gap), plus the forming bar
    opens = [now - H * k for k in (7, 6, 5, 3, 2, 1)] + [now]
    svc = CollectorService()
    svc._upsert_candles("BTCUSDT", "1h", validate_candles([kline(o) for o in opens], "1h"))
    # re-upserting the same batch must not inflate counts
    svc._upsert_candles("BTCUSDT", "1h", validate_candles([kline(o) for o in opens], "1h"))

    forming = db.query(OHLCVCandle).filter_by(symbol="BTCUSDT", open_time=now).one()
    assert forming.is_closed is False
    assert db.query(OHLCVCandle).filter_by(symbol="BTCUSDT", is_closed=True).count() == 6

    f = db.query(DataFreshness).filter_by(symbol="BTCUSDT", timeframe="1h").one()
    assert f.candle_count == 7
    assert f.gap_count == 1
    assert f.latest_open_time == now
    assert f.latest_closed_open_time == now - H


def test_freshness_measured_from_close_of_latest_closed_bar():
    now = datetime(2026, 12, 21, 10, 20, tzinfo=timezone.utc)
    # newest closed 1h bar 09:00-10:00 -> closed 20 min ago -> fresh
    fresh = check_data_freshness(datetime(2026, 12, 21, 9, tzinfo=timezone.utc), "1h", now)
    assert fresh["is_fresh"] and fresh["staleness_seconds"] == 20 * 60
    # newest closed bar is 08:00-09:00 -> closed 80 min ago, so the 09:00 bar is missing
    stale = check_data_freshness(datetime(2026, 12, 21, 8, tzinfo=timezone.utc), "1h", now)
    assert stale["staleness_seconds"] == 80 * 60
    assert MAX_STALENESS["1h"] == timedelta(minutes=75)
    assert stale["is_fresh"] is False


def test_daily_bar_is_fresh_all_day_until_next_close_plus_grace():
    day_open = datetime(2026, 12, 20, tzinfo=timezone.utc)  # closes 2026-12-21 00:00
    for hours_after_close in (0.5, 12, 23.9, 25.9):
        now = day_open + timedelta(days=1, hours=hours_after_close)
        assert check_data_freshness(day_open, "1d", now)["is_fresh"], hours_after_close
    assert not check_data_freshness(day_open, "1d", day_open + timedelta(days=1, hours=26.5))["is_fresh"]


def test_no_closed_data_is_not_fresh():
    assert check_data_freshness(None, "4h")["is_fresh"] is False
