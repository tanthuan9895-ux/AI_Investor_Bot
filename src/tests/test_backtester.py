"""Backtester: no higher-timeframe look-ahead, own-timeframe closes, naive dates."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.quality_gate import backtester
from app.strategy import trend_detector
from tests.conftest import make_config

DAY = datetime(2026, 6, 10, tzinfo=timezone.utc)


def ind(open_time, **kw):
    base = dict(ema_20=1.0, ema_50=1.0, ema_200=1.0, rsi_14=50.0, atr_14=1.0, volume_ratio=1.0,
                macd_histogram=0.1, macd_line=0.1, macd_signal=0.0)
    base.update(kw)
    return SimpleNamespace(open_time=open_time, **base)


def test_decision_uses_only_closed_htf_bars(monkeypatch):
    seen = []

    def spy_trend(d1):
        seen.append(d1)
        return SimpleNamespace(direction="NEUTRAL", description="")

    monkeypatch.setattr(trend_detector, "detect_trend_1d", spy_trend)

    # 1H bar 10:00-11:00 on DAY -> decision at 11:00
    bar = SimpleNamespace(open_time=DAY + timedelta(hours=10), close=999.0, high=1000, low=998)
    ind_1d = [ind(DAY - timedelta(days=1), ema_20=111.0), ind(DAY, ema_20=222.0)]
    ind_4h = [ind(DAY + timedelta(hours=4), ema_20=4.0), ind(DAY + timedelta(hours=8), ema_20=8.0)]
    close_1d = {DAY - timedelta(days=1): 1000.0, DAY: 2000.0}
    close_4h = {DAY + timedelta(hours=4): 40.0, DAY + timedelta(hours=8): 80.0}

    cfg = SimpleNamespace(paper_equity=10000, weight_trend=25, weight_pullback=25, weight_momentum=20,
                          weight_volume=15, weight_rr=15, reject_below=40, watchlist_below=60,
                          strong_above=80, slippage_pct=0.05, taker_fee_pct=0.1,
                          risk_per_trade_pct=0.5, min_reward_risk_ratio=2.0)
    backtester._simulate_bars(
        candles=[bar], ind_1h_map={bar.open_time: ind(bar.open_time)},
        ind_1d_list=ind_1d, ind_4h_list=ind_4h, config=cfg, bt_start=DAY,
        close_1d=close_1d, close_4h=close_4h,
    )
    [d1] = seen
    # Today's daily bar closes at 24:00 -> not visible at 11:00; yesterday's is used
    assert d1["ema_20"] == 111.0
    # and the 1D detector receives the 1D bar's own close, not the 1H close
    assert d1["close"] == 1000.0


def test_4h_bar_closing_exactly_at_decision_is_visible(monkeypatch):
    seen = []
    monkeypatch.setattr(trend_detector, "detect_trend_1d",
                        lambda d1: SimpleNamespace(direction="UP", description=""))
    monkeypatch.setattr(trend_detector, "detect_pullback_4h",
                        lambda h4, t: seen.append(h4) or SimpleNamespace(is_pullback=False, description=""))
    # 1H bar 11:00-12:00 -> decision 12:00 -> 4H bar 08:00-12:00 has just closed
    bar = SimpleNamespace(open_time=DAY + timedelta(hours=11), close=1.0, high=1, low=1)
    cfg = SimpleNamespace(paper_equity=10000, weight_trend=25, weight_pullback=25, weight_momentum=20,
                          weight_volume=15, weight_rr=15, reject_below=40, watchlist_below=60,
                          strong_above=80)
    backtester._simulate_bars(
        candles=[bar], ind_1h_map={bar.open_time: ind(bar.open_time)},
        ind_1d_list=[ind(DAY - timedelta(days=1))],
        ind_4h_list=[ind(DAY + timedelta(hours=4), ema_20=4.0), ind(DAY + timedelta(hours=8), ema_20=8.0)],
        config=cfg, bt_start=DAY, close_1d={DAY - timedelta(days=1): 1.0},
        close_4h={DAY + timedelta(hours=4): 40.0, DAY + timedelta(hours=8): 80.0},
    )
    assert seen[0]["ema_20"] == 8.0 and seen[0]["close"] == 80.0


def test_naive_dates_from_ui_are_treated_as_utc(db):
    make_config(db)
    res = backtester.run_backtest("BTCUSDT", 1, datetime(2024, 1, 1), datetime(2024, 2, 1))
    # previously: TypeError comparing naive and aware datetimes
    assert "Insufficient candles" in res["error"]


@pytest.mark.parametrize("dt", [datetime(2024, 1, 1), datetime(2024, 1, 1, tzinfo=timezone.utc)])
def test_as_utc(dt):
    assert backtester._as_utc(dt) == datetime(2024, 1, 1, tzinfo=timezone.utc)
