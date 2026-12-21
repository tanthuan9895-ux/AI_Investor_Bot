"""25% notional cap per trade (owner decision 2026-12-21): live trade plan, backtest sizing,
migration 0010 creates a new active version and leaves the old ones intact."""

from decimal import Decimal as D

import pytest
from alembic import command
from sqlalchemy import text

from app.costs import backtest as CB
from app.strategy.strategy_engine import _calculate_trade_plan
from tests.conftest import make_config
from tests.test_backtest_costs import KW, path, scenario
from tests.test_migrations import run, scratch_engine  # noqa: F401  (fixture)


def test_live_plan_capped_at_25pct_of_equity(db):
    cfg = make_config(db, max_position_pct=25.0)
    # stop 1.5 x 0.8 = 1.2 on a 100 entry -> uncapped 50 / 1.2 = 41.67 units = 4,167 USDT
    plan = _calculate_trade_plan("LONG", 100.0, 0.8, cfg, 10000.0)
    assert plan["position_size_usdt"] == pytest.approx(2500.0)
    assert plan["position_size_qty"] == pytest.approx(25.0)
    assert plan["risk_usdt"] == pytest.approx(30.0)          # 25 units x 1.2 < 50
    assert plan["planned_rr"] == 2.0


def test_live_plan_unchanged_when_under_cap_or_no_cap(db):
    capped = make_config(db, max_position_pct=25.0)
    wide = _calculate_trade_plan("SHORT", 100.0, 10.0, capped, 10000.0)   # stop 15 -> 333 USDT
    assert wide["risk_usdt"] == pytest.approx(50.0)
    assert wide["position_size_usdt"] == pytest.approx(333.33, abs=0.01)
    capped.max_position_pct = None
    plain = _calculate_trade_plan("LONG", 100.0, 0.8, capped, 10000.0)
    assert plain["risk_usdt"] == pytest.approx(50.0)
    assert plain["position_size_usdt"] == pytest.approx(4166.67, abs=0.01)


def test_backtest_sizing_uses_the_same_cap():
    p = path(entry=100, stop=99, exit_ref=102)            # 1% stop: 1% risk -> 100 units
    free = CB.apply_costs([p], CB.no_cost_scenario(), **KW)["trades"][0]
    cap = CB.apply_costs([p], CB.no_cost_scenario(), max_position_pct=25, **KW)["trades"][0]
    assert free["entry_leg"].filled_qty == D(100)
    assert cap["entry_leg"].filled_qty == D(25)           # 25% of 10,000 / 100
    assert cap["planned_risk"] == D(25)
    assert cap["r_multiple"] == pytest.approx(D(2))       # R stays measured on actual risk
    c = CB.apply_costs([p], scenario(), max_position_pct=25, **KW)["trades"][0]
    assert c["entry_leg"].filled_qty == D(25)


def test_0010_adds_capped_version_from_active_owner_version(scratch_engine):  # noqa: F811
    run(scratch_engine, command.upgrade, "0009")
    cols = ("paper_equity, risk_per_trade_pct, max_concurrent_positions, min_reward_risk_ratio, "
            "maker_fee_pct, taker_fee_pct, slippage_pct, reject_below, watchlist_below, "
            "strong_above, weight_trend, weight_pullback, weight_momentum, weight_volume, weight_rr")
    vals = "10000, 0.5, 4, 2, 0.1, 0.1, 0.05, 40, 60, 80, 25, 25, 20, 15, 15"
    with scratch_engine.begin() as c:
        c.execute(text(f"INSERT INTO strategy_configs (version, name, is_active, allow_short, {cols}) "
                       f"VALUES (1, 'v1', false, false, {vals}), (2, 'v2', true, true, {vals})"))
        c.execute(text(f"INSERT INTO strategy_configs (version, name, is_active, allow_short, role, "
                       f"stop_atr_multiplier, {cols}) VALUES (3, 'cand', false, true, 'CANDIDATE', 2.5, {vals})"))
    run(scratch_engine, command.upgrade, "0010")
    q = ("SELECT version, is_active, role, parent_version, allow_short, max_position_pct, "
         "stop_atr_multiplier FROM strategy_configs ORDER BY version")
    with scratch_engine.connect() as c:
        rows = [tuple(r) for r in c.execute(text(q))]
    assert rows == [(1, False, "LIVE", None, False, None, 1.5),
                    (2, False, "LIVE", None, True, None, 1.5),
                    (3, False, "CANDIDATE", None, True, None, 2.5),
                    (4, True, "LIVE", 2, True, 25.0, 1.5)]
    run(scratch_engine, command.downgrade, "0009")
    with scratch_engine.connect() as c:
        rows = [tuple(r) for r in c.execute(text(
            "SELECT version, is_active FROM strategy_configs ORDER BY version"))]
    assert rows == [(1, False), (2, True), (3, False)]


def test_0010_noop_on_empty_database(scratch_engine):  # noqa: F811
    run(scratch_engine, command.upgrade, "0010")
    with scratch_engine.connect() as c:
        assert c.execute(text("SELECT count(*) FROM strategy_configs")).scalar() == 0
