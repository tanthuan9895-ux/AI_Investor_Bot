"""SMA trend strategy (research spec F1b-01): rules, signal scan, approval, signal exit, guards."""

from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd
import pytest

from app.database.models import PaperTrade, Signal, TradeOutcome
from app.learning import experiments as X
from app.learning.edge_study import run_edge_study
from app.learning.outcome_collector import process_all_pending_outcomes
from app.quality_gate.backtester import run_backtest
from app.strategy import auto_approval as AA
from app.strategy import sma_trend as T
from app.strategy.paper_executor import EXIT_STATUS, check_open_trades_against_candles
from app.strategy.risk_manager import check_risk
from tests.conftest import make_candles, make_config, make_market, make_signal

DAY = timedelta(days=1)


def sma_config(db, **kw):
    values = dict(strategy_type="SMA_TREND", sma_length=50, vol_target_pct=10.0,
                  max_position_pct=25.0, role="LIVE")
    values.update(kw)
    return make_config(db, **values)


def rising(n=60, start=100.0, step=1.0, wiggle=0.02):
    """Rising closes with alternating noise, so the volatility estimate is not zero."""
    return [start + step * i + (wiggle * start if i % 2 else -wiggle * start) for i in range(n)]


# ── Pure rules ───────────────────────────────────────────


def test_rules_match_the_research_pandas_definitions():
    rng = np.random.default_rng(1)
    closes = list(100 * np.cumprod(1 + rng.normal(0, 0.03, 120)))
    s = pd.Series(closes)
    assert T.sma(closes, 50) == pytest.approx(s.rolling(50).mean().iloc[-1])
    assert T.realized_vol_ann(closes) == pytest.approx(
        s.pct_change().rolling(30).std().iloc[-1] * np.sqrt(365))
    assert T.wants_long(closes, 50) == (closes[-1] > s.rolling(50).mean().iloc[-1])
    assert T.sma(closes[:49], 50) is None and T.wants_long(closes[:49], 50) is None
    assert T.realized_vol_ann(closes[:30]) is None


def test_entry_fraction_is_vol_targeted_and_capped():
    cfg = type("C", (), {"max_position_pct": 25.0, "vol_target_pct": 10.0})()
    calm = [100 * (1.001 if i % 2 else 0.999) for i in range(40)]    # tiny vol -> cap
    assert T.entry_fraction(cfg, calm) == pytest.approx(0.25)
    rng = np.random.default_rng(2)
    wild = list(100 * np.cumprod(1 + rng.normal(0, 0.05, 40)))      # ~95%/yr vol
    vol = T.realized_vol_ann(wild)
    assert T.entry_fraction(cfg, wild) == pytest.approx(0.10 / vol) and 0.10 / vol < 0.25
    assert T.entry_fraction(cfg, wild[:10]) is None


# ── Signal scan ──────────────────────────────────────────


def test_scan_above_sma_creates_one_long_signal_without_levels(db):
    cfg = sma_config(db)
    make_candles(db, "BTCUSDT", "1d", rising())
    make_market(db, mid=150.0)
    out = T.scan_sma_trend(db, "BTCUSDT", cfg)
    assert out["status"] == "STRONG_PROPOSAL"
    s = db.query(Signal).one()
    assert s.direction == "LONG" and s.stop_loss is None and s.take_profit is None
    assert s.trigger_timeframe == "1d" and s.approval_status == "PENDING"
    frac = T.entry_fraction(cfg, [float(c) for c in rising()])
    assert s.position_size_usdt == pytest.approx(frac * 10000, abs=0.01)
    assert s.position_size_qty == pytest.approx(frac * 10000 / 150.0, rel=1e-5)
    # one decision per closed daily candle
    assert T.scan_sma_trend(db, "BTCUSDT", cfg)["status"] == "DUPLICATE"
    assert db.query(Signal).count() == 1


def test_scan_below_sma_gives_no_signal(db):
    cfg = sma_config(db)
    make_candles(db, "BTCUSDT", "1d", list(reversed(rising())))
    make_market(db, mid=100.0)
    out = T.scan_sma_trend(db, "BTCUSDT", cfg)
    assert out["status"] == "NO_SIGNAL" and "SMA50" in out["reason"]
    assert db.query(Signal).count() == 0


def test_scan_blocks_on_stale_or_short_daily_history(db):
    cfg = sma_config(db)
    make_candles(db, "BTCUSDT", "1d", rising(), end_closed_at=datetime.now(timezone.utc) - 4 * DAY)
    make_market(db, mid=150.0)
    assert T.scan_sma_trend(db, "BTCUSDT", cfg)["reason"] == "stale daily candles"
    assert T.scan_sma_trend(db, "ETHUSDT", cfg)["reason"] == "no closed daily candles"


def test_scan_short_history_is_warming_up(db):
    cfg = sma_config(db)
    make_candles(db, "BTCUSDT", "1d", rising(20))
    make_market(db, mid=150.0)
    assert T.scan_sma_trend(db, "BTCUSDT", cfg)["reason"] == "fewer than 50 daily closes"


def test_strategy_engine_dispatches_on_strategy_type(db, monkeypatch):
    from app.strategy import strategy_engine as E
    sma_config(db)
    make_candles(db, "BTCUSDT", "1d", rising())
    make_market(db, mid=150.0)
    monkeypatch.setattr(E, "_check_all_data_fresh", lambda db, symbol: True)
    assert E.scan_for_signals("BTCUSDT")[0]["status"] == "STRONG_PROPOSAL"


# ── Approval, execution, signal exit ─────────────────────


def test_risk_check_skips_stop_based_limits_only_for_sma(db):
    cfg = sma_config(db)
    sig = make_signal(db, signal_uid="s", status="STRONG_PROPOSAL", stop_loss=None, take_profit=None,
                      planned_rr=0.0, risk_usdt=2500.0, position_size_usdt=2500.0)
    assert check_risk(sig, cfg).approved
    pull = make_config(db, version=2, is_active=False)
    res = check_risk(sig, pull)
    assert not res.approved and "Signal risk" in res.reason


def test_signal_is_auto_executed_and_exits_on_a_close_below_sma(db, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "paper_auto_approve", True)
    cfg = sma_config(db)
    closes = rising()
    make_candles(db, "BTCUSDT", "1d", closes)
    make_market(db, mid=150.0)
    T.scan_sma_trend(db, "BTCUSDT", cfg)
    out = AA.auto_approve_pending()
    assert out["results"][0]["status"] == "APPROVED_AND_EXECUTED", out
    trade = db.query(PaperTrade).one()
    assert trade.stop_loss is None and trade.take_profit is None
    assert trade.planned_risk_usdt == pytest.approx(trade.notional_usdt)

    # still above the SMA: the trade stays open (no stop/target to hit)
    assert check_open_trades_against_candles() == []
    db.expire_all()
    assert db.query(PaperTrade).one().status == "OPEN"
    # already long: no second signal
    assert T.scan_sma_trend(db, "BTCUSDT", cfg)["reason"] == "LONG position already open"

    # three daily closes after entry, the last one far below the SMA -> SIGNAL exit
    trade = db.query(PaperTrade).one()
    last_open = (db.query(Signal).one().trigger_open_time)
    entry = last_open + DAY + timedelta(minutes=5)
    trade.entry_time = entry
    db.commit()
    from app.database.models import OHLCVCandle
    for i, c in enumerate([170.0, 165.0, 90.0], start=1):
        ot = last_open + DAY * i
        db.add(OHLCVCandle(symbol="BTCUSDT", timeframe="1d", open_time=ot,
                           close_time=ot + DAY - timedelta(milliseconds=1), open=c, high=c, low=c,
                           close=c, volume=1, quote_volume=c, trades_count=1, is_closed=True))
    db.commit()
    now = last_open + DAY * 4 + timedelta(minutes=10)
    closed = check_open_trades_against_candles(now=now)
    assert len(closed) == 1 and closed[0]["exit_reason"] == "SIGNAL"
    db.expire_all()
    t = db.query(PaperTrade).one()
    assert t.status == "CLOSED_SIGNAL" and t.exit_time == last_open + DAY * 4
    assert t.net_pnl is not None and t.realized_rr == pytest.approx(t.net_pnl / t.notional_usdt, rel=1e-4)

    # learning outcome recorded without an R multiple (no stop)
    process_all_pending_outcomes()
    o = db.query(TradeOutcome).filter_by(trade_uid=t.trade_uid).one()
    assert o.setup_type == "SMA_TREND" and o.r_multiple is None and o.stop_loss is None


def test_find_sma_exit_ignores_closes_before_entry(db):
    cfg = sma_config(db)
    closes = rising() + [50.0]                  # the last close is below the SMA
    make_candles(db, "BTCUSDT", "1d", closes)
    bars = T.daily_bars(db, "BTCUSDT", datetime.now(timezone.utc))
    entry_after_last_close = bars[-1].open_time + DAY + timedelta(minutes=1)
    trade = PaperTrade(symbol="BTCUSDT", entry_time=entry_after_last_close)
    assert T.find_sma_exit(db, trade, cfg, datetime.now(timezone.utc) + DAY) is None
    trade.entry_time = bars[-1].open_time            # entered before that close
    ref, reason, when = T.find_sma_exit(db, trade, cfg, datetime.now(timezone.utc) + DAY)
    assert (ref, reason, when) == (50.0, "SIGNAL", bars[-1].open_time + DAY)


def test_every_exit_reason_has_a_status():
    for reason in ("SL", "SL_GAP", "TP", "TP_GAP", "MANUAL", "TIME", "SIGNAL"):
        assert EXIT_STATUS[reason].startswith("CLOSED_")


# ── Guards: pullback tooling does not run on the SMA version ─


def test_pullback_tooling_refuses_the_sma_version(db):
    cfg = sma_config(db)
    assert X.active_baseline(db) is None
    now = datetime.now(timezone.utc)
    assert "PULLBACK" in run_backtest("BTCUSDT", cfg.version, now - 30 * DAY, now)["error"]
    assert run_edge_study(store=False)["skipped"] is True
