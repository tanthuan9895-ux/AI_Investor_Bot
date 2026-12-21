"""Migrations: no model drift, legacy create_all DBs, 0002 data migration, round trip."""

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, text

from app.config import settings
from app.database.database import Base, engine
from app.database.init_db import _alembic_config

SCRATCH_DB = "aibot_migration_scratch_test"
HEAD = ScriptDirectory.from_config(_alembic_config()).get_current_head()


@pytest.fixture
def scratch_engine():
    admin = engine.execution_options(isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        c.execute(text(f"DROP DATABASE IF EXISTS {SCRATCH_DB}"))
        c.execute(text(f"CREATE DATABASE {SCRATCH_DB}"))
    url = settings.database_url.rsplit("/", 1)[0] + f"/{SCRATCH_DB}"
    eng = create_engine(url)
    yield eng
    eng.dispose()
    with admin.connect() as c:
        c.execute(text(f"DROP DATABASE IF EXISTS {SCRATCH_DB}"))


def run(eng, fn, *args):
    cfg = _alembic_config()
    with eng.begin() as conn:
        cfg.attributes["connection"] = conn
        fn(cfg, *args)


def test_models_match_migrations():
    with engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn, opts={"compare_type": True}),
                                Base.metadata)
    assert diff == []


def test_roundtrip_downgrade_upgrade(scratch_engine):
    run(scratch_engine, command.upgrade, "head")
    run(scratch_engine, command.downgrade, "base")
    run(scratch_engine, command.upgrade, "head")
    with scratch_engine.connect() as c:
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == HEAD
        # 0003 seeds are recreated, not duplicated, by a round trip
        assert c.execute(text("SELECT count(*) FROM cost_assumption_sets")).scalar() == 3
        assert c.execute(text("SELECT count(*) FROM fee_schedules")).scalar() == 8   # spot + perp


def test_0002_backfills_signal_lifecycle_and_closed_flag(scratch_engine):
    run(scratch_engine, command.upgrade, "0001")
    common = ("strategy_version, symbol, score_total, score_trend, score_pullback, score_momentum, "
              "score_volume, score_rr, entry_price, stop_loss, take_profit, position_size_usdt, "
              "position_size_qty, planned_rr, risk_usdt, trigger_timeframe, trigger_open_time")
    vals = "1,'BTCUSDT',1,1,1,1,1,1,100,95,110,1,1,2,1,'1h',now()"
    rows = [  # uid, direction, status, approval_status, expires, reason
        ("watch", "LONG", "WATCHLIST", "PENDING", "now() + interval '1h'", "NULL"),
        ("short", "SHORT", "TRADE_PROPOSAL", "PENDING", "now() + interval '1h'", "NULL"),
        ("late", "LONG", "TRADE_PROPOSAL", "PENDING", "now() - interval '1h'", "NULL"),
        ("old_exp", "LONG", "TRADE_PROPOSAL", "REJECTED", "now() - interval '1h'",
         "'Signal expired before approval'"),
        ("live", "LONG", "TRADE_PROPOSAL", "PENDING", "now() + interval '1h'", "NULL"),
    ]
    with scratch_engine.begin() as c:
        for uid, d, st, ap, exp, reason in rows:
            c.execute(text(
                f"INSERT INTO signals (signal_uid, direction, status, approval_status, expires_at, "
                f"rejection_reason, {common}) VALUES ('{uid}','{d}','{st}','{ap}',{exp},{reason},{vals})"
            ))
        for ot, ct in (("now() - interval '2h'", "now() - interval '1h'"),
                       ("now()", "now() + interval '1h'")):
            c.execute(text(
                "INSERT INTO ohlcv_candles (symbol, timeframe, open_time, close_time, open, high, low, "
                f"close, volume, quote_volume, trades_count) VALUES ('BTCUSDT','1h',{ot},{ct},1,1,1,1,1,1,1)"
            ))
        c.execute(text("INSERT INTO indicators (symbol, timeframe, open_time) VALUES ('BTCUSDT','1h',now())"))

    run(scratch_engine, command.upgrade, "head")

    with scratch_engine.connect() as c:
        status = dict(c.execute(text("SELECT signal_uid, approval_status FROM signals")).all())
        assert status == {"watch": "NOT_ACTIONABLE", "short": "NOT_ACTIONABLE", "late": "EXPIRED",
                          "old_exp": "EXPIRED", "live": "PENDING"}
        closed = [r[0] for r in c.execute(text("SELECT is_closed FROM ohlcv_candles ORDER BY open_time"))]
        assert closed == [True, False]
        assert c.execute(text("SELECT count(*) FROM indicators")).scalar() == 0


def test_0002_refuses_duplicate_paper_trades(scratch_engine):
    run(scratch_engine, command.upgrade, "0001")
    with scratch_engine.begin() as c:
        for uid in ("t1", "t2"):
            c.execute(text(
                "INSERT INTO paper_trades (trade_uid, signal_uid, strategy_version, symbol, direction, "
                "status, planned_entry, actual_entry, entry_slippage, entry_fee, entry_time, order_type, "
                "quantity, notional_usdt, stop_loss, take_profit) VALUES "
                f"('{uid}','dup',1,'BTCUSDT','LONG','OPEN',1,1,0,0,now(),'MARKET',1,1,0.5,2)"
            ))
    with pytest.raises(RuntimeError, match="duplicate paper trades"):
        run(scratch_engine, command.upgrade, "head")


def test_legacy_create_all_database_is_stamped_and_upgraded(scratch_engine, monkeypatch):
    """A DB created by the old create_all path (no alembic_version) must upgrade cleanly."""
    run(scratch_engine, command.upgrade, "0001")
    with scratch_engine.begin() as c:
        c.execute(text("DROP TABLE alembic_version"))

    import app.database.init_db as init_mod
    monkeypatch.setattr(init_mod, "engine", scratch_engine)
    real_config = init_mod._alembic_config

    def cfg_with_scratch():
        cfg = real_config()
        cfg.set_main_option("sqlalchemy.url", str(scratch_engine.url.render_as_string(hide_password=False)))
        return cfg

    monkeypatch.setattr(init_mod, "_alembic_config", cfg_with_scratch)
    # env.py overrides sqlalchemy.url from settings, so hand it the connection instead
    with scratch_engine.begin() as conn:
        orig = cfg_with_scratch

        def cfg_conn():
            cfg = orig()
            cfg.attributes["connection"] = conn
            return cfg

        monkeypatch.setattr(init_mod, "_alembic_config", cfg_conn)
        init_mod.init_db()

    with scratch_engine.connect() as c:
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == HEAD
        cols = {r[0] for r in c.execute(text(
            "SELECT column_name FROM information_schema.columns WHERE table_name='ohlcv_candles'"))}
        assert "is_closed" in cols
