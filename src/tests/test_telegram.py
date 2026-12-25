"""Telegram notifications: notify-only, off without credentials, never break trading."""

from datetime import timedelta
from types import SimpleNamespace

import httpx

from app.config import settings
from app.notify import telegram as TG
from app.strategy import paper_executor as PE
from tests.test_paper_execution import add_bar, next_hour, open_trade


def _creds(monkeypatch):
    monkeypatch.setattr(settings, "telegram_bot_token", "123:abc")
    monkeypatch.setattr(settings, "telegram_chat_id", "42")


def test_disabled_without_credentials_sends_nothing(monkeypatch):
    calls = []
    monkeypatch.setattr(httpx, "post", lambda *a, **k: calls.append(a))
    assert not TG.enabled()
    assert TG.send("hi", background=False) is False
    assert calls == []


def test_send_posts_to_chat(monkeypatch):
    _creds(monkeypatch)
    seen = {}

    def fake_post(url, json, timeout):
        seen.update(url=url, json=json, timeout=timeout)
        return SimpleNamespace(status_code=200, text="ok")

    monkeypatch.setattr(httpx, "post", fake_post)
    assert TG.send("xin chào", background=False) is True
    assert seen["url"] == "https://api.telegram.org/bot123:abc/sendMessage"
    assert seen["json"]["chat_id"] == "42" and seen["json"]["text"] == "xin chào"
    assert seen["timeout"] == TG.TIMEOUT_SECONDS


def test_network_error_and_bad_status_are_swallowed(monkeypatch):
    _creds(monkeypatch)

    def boom(*a, **k):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(httpx, "post", boom)
    assert TG.send("x", background=False) is False
    monkeypatch.setattr(httpx, "post", lambda *a, **k: SimpleNamespace(status_code=401, text="no"))
    assert TG.send("x", background=False) is False


def test_messages_are_vietnamese_and_label_shorts():
    long_t = SimpleNamespace(direction="LONG", symbol="BTCUSDT", actual_entry=50000.0,
                             notional_usdt=2500.0, stop_loss=None, take_profit=None,
                             planned_risk_usdt=2500.0)
    m = TG.entry_message(long_t)
    assert "Long BTCUSDT" in m and "50,000.00" in m and "Dừng lỗ: —" in m and "PAPER" in m
    short_t = SimpleNamespace(direction="SHORT", symbol="ETHUSDT", actual_entry=1500.0,
                              exit_price=1530.0, exit_reason="SL", net_pnl=-31.5,
                              net_pnl_pct=-2.1, realized_rr=-1.05, hold_duration_hours=50.0)
    m = TG.exit_message(short_t)
    assert "Short giả định ETHUSDT" in m and "chạm dừng lỗ" in m
    assert "-31.50 USDT (-2.10%) | -1.05R" in m and "2.1 ngày" in m and m.startswith("🔴")


def test_entry_and_exit_send_one_notice_each(db, monkeypatch):
    sent = []
    monkeypatch.setattr(TG, "send", lambda text, **k: sent.append(text) or True)
    t = open_trade(db)
    assert len(sent) == 1 and sent[0].startswith("🟢") and "BTCUSDT" in sent[0]
    bar = next_hour(t.entry_time)
    add_bar(db, bar, 100.5, 111.0, 100.0, 110.5)
    PE.check_open_trades_against_candles(now=bar + timedelta(minutes=30))
    assert len(sent) == 2 and sent[1].startswith("✅") and "chạm chốt lời" in sent[1]


def test_failing_notifier_never_blocks_trading(db, monkeypatch):
    def boom(text, **k):
        raise RuntimeError("telegram exploded")

    monkeypatch.setattr(TG, "send", boom)
    t = open_trade(db)
    assert t.status == "OPEN"
    bar = next_hour(t.entry_time)
    add_bar(db, bar, 100.5, 111.0, 100.0, 110.5)
    [res] = PE.check_open_trades_against_candles(now=bar + timedelta(minutes=30))
    assert res["exit_reason"] == "TP"
