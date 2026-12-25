"""Shared pytest fixtures.

Tests run against a real, disposable PostgreSQL (see `make test-db`), because
the app relies on PostgreSQL features (ON CONFLICT upserts, row locks).

Safety: the test session refuses to run unless the target database name ends
with `_test`, so it can never truncate a real database.
"""

import os
from datetime import datetime, timedelta, timezone

# Point the app at the test database BEFORE any app module is imported.
os.environ["POSTGRES_HOST"] = os.environ.get("TEST_POSTGRES_HOST", "localhost")
os.environ["POSTGRES_PORT"] = os.environ.get("TEST_POSTGRES_PORT", "55432")
os.environ["POSTGRES_USER"] = os.environ.get("TEST_POSTGRES_USER", "test")
os.environ["POSTGRES_PASSWORD"] = os.environ.get("TEST_POSTGRES_PASSWORD", "test")
os.environ["POSTGRES_DB"] = os.environ.get("TEST_POSTGRES_DB", "aibot_test")
# Never send real Telegram messages from tests, whatever .env holds.
os.environ["TELEGRAM_BOT_TOKEN"] = ""
os.environ["TELEGRAM_CHAT_ID"] = ""

import pytest  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.config import settings  # noqa: E402

if not settings.postgres_db.endswith("_test"):
    raise RuntimeError(f"Refusing to run tests against non-test database {settings.postgres_db!r}")

from app.database.database import Base, SessionLocal, engine  # noqa: E402
from app.database.init_db import init_db  # noqa: E402
from app.database.models import (  # noqa: E402
    Indicator,
    OHLCVCandle,
    Signal,
    StrategyConfig,
)

TF_DELTA = {"1h": timedelta(hours=1), "4h": timedelta(hours=4), "1d": timedelta(days=1)}


# Reference tables seeded by migrations: keep the seed rows, drop rows tests add.
SEEDED_TABLES = ("fee_schedules", "cost_assumption_sets")
_seed_max_id: dict[str, int] = {}


@pytest.fixture(scope="session", autouse=True)
def _schema():
    """Fresh schema for the whole session, built by the real migrations."""
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    init_db()
    with engine.begin() as conn:
        for t in SEEDED_TABLES:
            _seed_max_id[t] = conn.execute(text(f"SELECT coalesce(max(id), 0) FROM {t}")).scalar()
    yield


@pytest.fixture(autouse=True)
def _clean_tables():
    yield
    names = ", ".join(t.name for t in Base.metadata.sorted_tables if t.name not in SEEDED_TABLES)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))
        for t in SEEDED_TABLES:
            conn.execute(text(f"DELETE FROM {t} WHERE id > :m"), {"m": _seed_max_id[t]})


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


# ── Factories ────────────────────────────────────────────


def make_config(db, **overrides) -> StrategyConfig:
    values = dict(
        version=1, name="test", paper_equity=10000.0, risk_per_trade_pct=0.5,
        max_concurrent_positions=4, min_reward_risk_ratio=2.0, maker_fee_pct=0.1,
        taker_fee_pct=0.1, slippage_pct=0.05, reject_below=40.0, watchlist_below=60.0,
        strong_above=80.0, weight_trend=25.0, weight_pullback=25.0, weight_momentum=20.0,
        weight_volume=15.0, weight_rr=15.0, is_active=True, allow_short=False,
    )
    values.update(overrides)
    cfg = StrategyConfig(**values)
    db.add(cfg)
    db.commit()
    return cfg


def make_signal(db, **overrides) -> Signal:
    now = datetime.now(timezone.utc)
    values = dict(
        signal_uid=f"sig{now.timestamp()}", strategy_version=1, symbol="BTCUSDT",
        direction="LONG", status="TRADE_PROPOSAL", score_total=70, score_trend=20,
        score_pullback=20, score_momentum=10, score_volume=10, score_rr=10,
        entry_price=100.0, stop_loss=95.0, take_profit=110.0, position_size_usdt=1000.0,
        position_size_qty=10.0, planned_rr=2.0, risk_usdt=50.0, approval_status="PENDING",
        trigger_timeframe="1h", trigger_open_time=now - timedelta(hours=1),
        expires_at=now + timedelta(hours=4),
    )
    values.update(overrides)
    sig = Signal(**values)
    db.add(sig)
    db.commit()
    return sig


def make_candles(db, symbol, timeframe, closes, end_closed_at=None, forming=False, base_volume=100.0):
    """Insert consecutive closed candles ending just before `end_closed_at` (default: now).

    With forming=True an extra, still-open candle is appended.
    """
    delta = TF_DELTA[timeframe]
    now = datetime.now(timezone.utc)
    end = end_closed_at or now
    # align so the last closed candle closes at or before `end`
    epoch = datetime(2020, 1, 1, tzinfo=timezone.utc)
    last_open = epoch + ((end - epoch) // delta) * delta - delta
    first_open = last_open - delta * (len(closes) - 1)
    rows = []
    for i, c in enumerate(closes):
        ot = first_open + delta * i
        rows.append(OHLCVCandle(
            symbol=symbol, timeframe=timeframe, open_time=ot,
            close_time=ot + delta - timedelta(milliseconds=1),
            open=c, high=c * 1.01, low=c * 0.99, close=c, volume=base_volume,
            quote_volume=base_volume * c, trades_count=10, is_closed=True,
        ))
    if forming:
        ot = last_open + delta
        c = closes[-1]
        rows.append(OHLCVCandle(
            symbol=symbol, timeframe=timeframe, open_time=ot,
            close_time=ot + delta - timedelta(milliseconds=1),
            open=c, high=c * 1.5, low=c * 0.5, close=c * 1.4, volume=1.0,
            quote_volume=c, trades_count=1, is_closed=False,
        ))
    db.add_all(rows)
    db.commit()
    _refresh_freshness(db, symbol, timeframe)
    return rows


def _refresh_freshness(db, symbol, timeframe):
    """Mirror what the collector writes to data_freshness after an upsert."""
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    from app.collector.collector_service import CollectorService
    from app.database.models import DataFreshness

    stats = CollectorService._series_stats(db, symbol, timeframe)
    stmt = pg_insert(DataFreshness).values(symbol=symbol, timeframe=timeframe, **stats)
    stmt = stmt.on_conflict_do_update(constraint="uq_freshness", set_=stats)
    db.execute(stmt)
    db.commit()


__all__ = ["make_config", "make_signal", "make_candles", "Indicator", "TF_DELTA"]


def make_market(db, symbol="BTCUSDT", mid=100.0, *, age_seconds=30, levels=20, level_qty=5.0,
                half_spread=0.05, tick=0.01, candles=True, now=None):
    """Fresh 1h candles + an order book snapshot around `mid` (bids/asks `levels` deep)."""
    from app.costs.service import snapshot_from_depth

    now = now or datetime.now(timezone.utc)
    if candles:
        make_candles(db, symbol, "1h", [mid] * 30)
    bids = [[f"{mid - half_spread - i * tick:.8f}", str(level_qty)] for i in range(levels)]
    asks = [[f"{mid + half_spread + i * tick:.8f}", str(level_qty)] for i in range(levels)]
    snap = snapshot_from_depth(symbol, {"lastUpdateId": 1, "bids": bids, "asks": asks},
                               now - timedelta(seconds=age_seconds))
    db.add(snap)
    db.commit()
    return snap


def make_perp_book(db, symbol="BTCUSDT", mid=100.08, *, age_seconds=30, levels=20, level_qty=5.0,
                   half_spread=0.02, tick=0.01, now=None):
    """A USD-M perpetual order book snapshot (default: 8 bps above a 100 spot mid, tighter)."""
    from app.costs.service import snapshot_from_depth

    now = now or datetime.now(timezone.utc)
    bids = [[f"{mid - half_spread - i * tick:.8f}", str(level_qty)] for i in range(levels)]
    asks = [[f"{mid + half_spread + i * tick:.8f}", str(level_qty)] for i in range(levels)]
    snap = snapshot_from_depth(symbol, {"lastUpdateId": 1, "bids": bids, "asks": asks},
                               now - timedelta(seconds=age_seconds), "USDM_PERP")
    db.add(snap)
    db.commit()
    return snap


def add_funding(db, symbol, when, rate, mark=None):
    from decimal import Decimal

    from app.database.models import FundingRate
    db.add(FundingRate(symbol=symbol, funding_time=when, funding_rate=Decimal(str(rate)),
                       mark_price=None if mark is None else Decimal(str(mark)), source="test"))
    db.commit()


@pytest.fixture(autouse=True)
def _no_network_on_approval(monkeypatch):
    """The approve endpoint refreshes the public order book first; never in tests."""
    import app.api.trading as trading_api
    monkeypatch.setattr(trading_api, "REFRESH_BOOK_ON_APPROVAL", False)
