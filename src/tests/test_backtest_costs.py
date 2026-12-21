"""Step 3: cost engine in backtesting — hand-computed costs, with vs without costs,
no double counting, MTM drawdown, sensitivity/break-even, gaps, LONG-only, walk-forward."""

import math
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D
from types import SimpleNamespace

import pytest

from app.costs import backtest as CB
from app.costs import engine as E
from app.database.models import BacktestRun, TradeCostRecord
from app.quality_gate import backtester
from app.strategy import signal_scorer, trend_detector

T0 = datetime(2026, 6, 1, tzinfo=timezone.utc)
H = timedelta(hours=1)
FEES = E.FeeTerms(D("0.001"), D("0.001"), D("0.25"), confirmed=True, schedule_id=1)


def scenario(name="TEST", half=1, slip=2, k=0, fee=FEES):
    a = E.Assumptions(scenario=name, impact_k=D(k), fallback_half_spread_bps=D(half),
                      fallback_slippage_bps=D(slip))
    return CB.Scenario(name, a, lambda t: fee)


def path(entry=100, stop=95, target=110, exit_ref=110, reason="TP", marks=(), direction="LONG", t=T0):
    return CB.TradePath(direction=direction, entry_time=t, entry_ref=D(entry), stop=D(stop),
                        target=D(target), exit_time=t + 5 * H, exit_ref=D(exit_ref),
                        exit_reason=reason, marks=tuple(marks))


KW = dict(initial_equity=10000, risk_pct=1, symbol="BTCUSDT")


# ── Pure cost application ────────────────────────────────


def test_single_trade_hand_computed():
    r = CB.apply_costs([path()], scenario(), **KW)
    [t] = r["trades"]
    assert t["planned_risk"] == D(100) and t["rt"].quantity == D(20)
    e, x = t["entry_leg"], t["exit_leg"]
    assert e.simulated_price == D("100.03")            # 100 + (0.2 spread + 0.4 slip)/20
    assert x.simulated_price == D("109.967")           # 110 - (0.22 + 0.44)/20
    rt = t["rt"]
    assert rt.gross_pnl == D(200)                      # (110 - 100) * 20 at reference prices
    assert rt.fees == D("2.0006") + D("2.19934")
    assert (rt.spread, rt.slippage, rt.impact) == (D("0.42"), D("0.84"), D(0))
    assert rt.net_pnl == D("194.54006")
    assert rt.net_pnl == (x.simulated_price - e.simulated_price) * 20 - rt.fees
    m = r["metrics"]
    assert m["gross_pnl"] == 200 and m["net_pnl"] == pytest.approx(194.54006)
    assert m["total_cost"] == pytest.approx(5.45994)
    assert m["net_return_pct"] == pytest.approx(1.9454006)
    assert m["expectancy_r"] == pytest.approx(1.9454, abs=1e-4)
    assert m["profit_factor"] is None and m["profit_factor_undefined_reason"] == "no losing trades"


def test_without_costs_differs_exactly_by_total_cost():
    nc = CB.apply_costs([path()], CB.no_cost_scenario(), **KW)["metrics"]
    c = CB.apply_costs([path()], scenario(), **KW)["metrics"]
    assert nc["total_cost"] == 0 and nc["net_pnl"] == nc["gross_pnl"] == 200
    assert nc["gross_pnl"] == c["gross_pnl"]                       # same trade, same size
    assert nc["net_pnl"] - c["net_pnl"] == pytest.approx(c["total_cost"])


def mixed_paths():
    out, t = [], T0
    for i, (exit_ref, reason) in enumerate([(110, "TP"), (95, "SL"), (110, "TP"), (94, "SL_GAP"),
                                            (103, "END_OF_DATA")]):
        out.append(path(exit_ref=exit_ref, reason=reason, t=t + i * 10 * H))
    return out


def test_no_double_counting_over_many_trades():
    r = CB.apply_costs(mixed_paths(), scenario(k=1), stats=None, **KW)
    m = r["metrics"]
    assert m["total_cost"] == pytest.approx(m["fees"] + m["spread_cost"] + m["slippage_cost"]
                                            + m["market_impact_estimate"])
    assert m["net_pnl"] == pytest.approx(m["gross_pnl"] - m["total_cost"])
    assert m["total_trades"] == 5 and m["win_count"] + m["loss_count"] == 5


def test_scenarios_are_ordered_and_trades_identical():
    paths = mixed_paths()
    nets = [CB.apply_costs(paths, sc, **KW)["metrics"] for sc in (
        CB.no_cost_scenario(), scenario(half=0.5, slip=0.5), scenario(half=1, slip=2),
        scenario(half=2, slip=5))]
    assert len({m["total_trades"] for m in nets}) == 1
    assert nets[0]["net_pnl"] > nets[1]["net_pnl"] > nets[2]["net_pnl"] > nets[3]["net_pnl"]
    assert nets[0]["total_cost"] == 0 < nets[1]["total_cost"] < nets[2]["total_cost"] < nets[3]["total_cost"]


def test_drawdown_is_marked_to_market():
    p = path(marks=[(T0 + 2 * H, 96.0), (T0 + 3 * H, 104.0)])
    m = CB.apply_costs([p], CB.no_cost_scenario(), **KW)["metrics"]
    # realized-only DD would be 0; at the 96 close the position is -80 on 10000
    assert m["max_drawdown_pct"] == pytest.approx(0.8)


def test_short_path_pricing():
    p = path(direction="SHORT", entry=100, stop=105, target=90, exit_ref=90)
    t = CB.apply_costs([p], scenario(), **KW)["trades"][0]
    assert (t["entry_leg"].side, t["exit_leg"].side) == ("SELL", "BUY")
    assert t["rt"].gross_pnl == D(200)


def test_candle_stats_ignore_bars_closing_later():
    bars = [SimpleNamespace(close_time=T0 + i * H, close=100 + (i % 3), quote_volume=1000.0)
            for i in range(30)]
    st = CB.CandleStats(bars, lookback=20)
    before = st.at(T0 + 25 * H)
    bars2 = bars + [SimpleNamespace(close_time=T0 + 26 * H, close=1e6, quote_volume=1e12)]
    assert CB.CandleStats(bars2, lookback=20).at(T0 + 25 * H) == before
    tail = [100 + (i % 3) for i in range(5, 26)]
    rets = [math.log(b / a) for a, b in zip(tail, tail[1:])]
    import statistics
    assert float(before.sigma_bar) == pytest.approx(statistics.stdev(rets))


def test_stressed_scenarios():
    base = scenario()
    assert CB.stressed(base, name="x", fee_multiplier=2).fee_terms_at(T0).taker_rate == D("0.002")
    assert CB.stressed(base, name="x", slippage_bps=10).assumptions.fallback_slippage_bps == 10
    assert CB.stressed(base, name="x", extra_slippage_bps=3).assumptions.fallback_slippage_bps == 5


# ── Sensitivity & break-even ─────────────────────────────


def test_sensitivity_sweeps_are_monotonic():
    s = CB.sensitivity(mixed_paths(), scenario(), **KW)
    fee_nets = [r["net_pnl"] for r in s["fee_sweep"]]
    slip_nets = [r["net_pnl"] for r in s["slippage_sweep"]]
    assert fee_nets == sorted(fee_nets, reverse=True) and len(set(fee_nets)) == len(fee_nets)
    assert slip_nets == sorted(slip_nets, reverse=True)
    assert s["fee_sweep"][0]["fee_multiplier"] == 0


def test_break_even_is_where_net_pnl_crosses_zero():
    paths, base = mixed_paths(), scenario()
    be = CB.break_even(paths, base, **KW)
    assert be["status"] == "EDGE_SURVIVES_BASE_COSTS"
    lam = be["cost_scale"]
    assert lam > 1
    at = lambda v: CB.apply_costs(paths, CB.stressed(base, name="t", cost_scale=v), **KW)["metrics"]  # noqa: E731
    assert at(lam - 0.01)["net_pnl"] > 0 > at(lam + 0.01)["net_pnl"]
    assert at(lam - 0.01)["profit_factor"] > 1 > at(lam + 0.01)["profit_factor"]   # PF crosses 1 too
    assert be["break_even_round_trip_cost_bps"] > be["base_round_trip_cost_bps"]
    assert at(1)["net_pnl"] == CB.apply_costs(paths, base, **KW)["metrics"]["net_pnl"]
    assert at(0)["total_cost"] == 0


def test_cost_scale_scales_every_component():
    p = [path()]
    one = CB.apply_costs(p, CB.stressed(scenario(k=1), name="a", cost_scale=1), **KW)["metrics"]
    two = CB.apply_costs(p, CB.stressed(scenario(k=1), name="b", cost_scale=2), **KW)["metrics"]
    for k in ("fees", "spread_cost", "slippage_cost"):
        assert two[k] == pytest.approx(2 * one[k], rel=1e-3)


def test_break_even_when_edge_already_lost_and_when_no_gross_edge():
    # small winners: gross edge exists, but base costs eat it -> lambda* < 1
    p = [path(exit_ref=D("100.2")), path(exit_ref=D("100.2"), t=T0 + 20 * H)]
    be = CB.break_even(p, scenario(half=1, slip=2), **KW)
    assert be["status"] == "EDGE_LOST_AT_BASE_COSTS" and 0 < be["cost_scale"] < 1
    assert be["break_even_round_trip_cost_bps"] < be["base_round_trip_cost_bps"]
    losers = [path(exit_ref=95, reason="SL")]
    assert CB.break_even(losers, scenario(), **KW)["status"] == "NO_GROSS_EDGE"
    assert CB.break_even([], scenario(), **KW)["status"] == "NO_TRADES"


# ── Paths from the backtester ────────────────────────────


@pytest.mark.parametrize("bar,expected", [
    (dict(open=94, high=96, low=93), (94, "SL_GAP")),
    (dict(open=111, high=112, low=94), (111, "TP_GAP")),
    (dict(open=100, high=111, low=94), (95, "SL")),     # both inside -> stop first
    (dict(open=100, high=111, low=99), (110, "TP")),
    (dict(open=100, high=101, low=99), None),
])
def test_long_exit_rules(bar, expected):
    trade = {"direction": "LONG", "sl": 95, "tp": 110}
    assert backtester._check_bt_exit(trade, SimpleNamespace(**bar)) == expected


def test_short_gap_exit():
    trade = {"direction": "SHORT", "sl": 105, "tp": 90}
    assert backtester._check_bt_exit(trade, SimpleNamespace(open=106, high=107, low=104)) == (106, "SL_GAP")


def _ind(open_time):
    return SimpleNamespace(open_time=open_time, ema_20=1.0, ema_50=1.0, ema_200=1.0, rsi_14=50.0,
                           atr_14=2.0, volume_ratio=1.0, macd_histogram=0.1, macd_line=0.1,
                           macd_signal=0.0)


def _force_signals(monkeypatch, direction="UP"):
    monkeypatch.setattr(trend_detector, "detect_trend_1d",
                        lambda d1: SimpleNamespace(direction=direction, description=""))
    monkeypatch.setattr(trend_detector, "detect_pullback_4h",
                        lambda h4, t: SimpleNamespace(is_pullback=True, description=""))
    monkeypatch.setattr(trend_detector, "confirm_entry_1h",
                        lambda h1, t: SimpleNamespace(confirmed=True, description=""))
    monkeypatch.setattr(signal_scorer, "score_signal",
                        lambda *a, **k: SimpleNamespace(status="TRADE_PROPOSAL", total=70))


CFG = SimpleNamespace(paper_equity=10000, weight_trend=25, weight_pullback=25, weight_momentum=20,
                      weight_volume=15, weight_rr=15, reject_below=40, watchlist_below=60,
                      strong_above=80, risk_per_trade_pct=1, min_reward_risk_ratio=2.0,
                      allow_short=False)


def _sim(candles, cfg=CFG):
    day = T0 - timedelta(days=2)
    return backtester._simulate_bars(
        candles=candles, ind_1h_map={c.open_time: _ind(c.open_time) for c in candles},
        ind_1d_list=[_ind(day)], ind_4h_list=[_ind(T0 - 4 * H)], config=cfg, bt_start=T0,
        close_1d={day: 1.0}, close_4h={T0 - 4 * H: 1.0})


def bar(i, o, h, low, c):
    return SimpleNamespace(open_time=T0 + i * H, open=o, high=h, low=low, close=c)


def test_paths_enter_at_close_exit_later_with_marks(monkeypatch):
    _force_signals(monkeypatch)
    # ATR 2 -> stop 3 below, target 6 above the 100 close
    candles = [bar(0, 100, 100, 100, 100), bar(1, 100, 101, 99, 100.5),
               bar(2, 100.5, 106.5, 100, 106)]
    [p] = _sim(candles)[:1]
    assert p.entry_time == T0 + H and p.entry_ref == D("100.0")
    assert (p.stop, p.target) == (D("97.0"), D("106.0"))
    assert (p.exit_reason, p.exit_ref, p.exit_time) == ("TP", D("106.0"), T0 + 2 * H)
    assert p.marks == ((T0 + 2 * H, 100.5),)


def test_entry_bar_cannot_exit_on_itself(monkeypatch):
    _force_signals(monkeypatch)
    # the signal bar's own range already touches the levels -> ignored (decision at close)
    paths = _sim([bar(0, 100, 200, 1, 100)])
    assert [p.exit_reason for p in paths] == ["END_OF_DATA"]
    assert paths[0].exit_ref == D("100.0") and paths[0].marks == ()


def test_short_signals_skipped_unless_allowed(monkeypatch):
    _force_signals(monkeypatch, direction="DOWN")
    candles = [bar(0, 100, 100, 100, 100), bar(1, 100, 101, 99, 100)]
    assert _sim(candles) == []
    allowed = SimpleNamespace(**{**vars(CFG), "allow_short": True})
    assert [p.direction for p in _sim(candles, allowed)] == ["SHORT"]


# ── Full backtest against the DB ─────────────────────────


def _seed_market(db, n_1h=400):
    """Closed 1h/4h/1d candles + indicators ending now; wavy prices so SL/TP both occur."""
    from tests.conftest import make_candles
    from app.collector.indicator_engine import compute_indicators

    wave = lambda i, base: base * (1 + 0.03 * math.sin(i / 9.0))  # noqa: E731
    make_candles(db, "ETHUSDT", "1d", [wave(i, 3000) for i in range(260)])
    make_candles(db, "ETHUSDT", "4h", [wave(i, 3000) for i in range(320)])
    # thin 1h volume so the sqrt impact model exceeds the fallback slippage
    make_candles(db, "ETHUSDT", "1h", [wave(i, 3000) for i in range(n_1h)], base_volume=1.0)
    for tf in ("1d", "4h", "1h"):
        compute_indicators("ETHUSDT", tf)


def test_run_backtest_end_to_end_with_costs(db, monkeypatch):
    from tests.conftest import make_config
    from fastapi.testclient import TestClient
    from app.main import app

    make_config(db)
    _seed_market(db)
    _force_signals(monkeypatch)
    now = datetime.now(timezone.utc)
    res = backtester.run_backtest("ETHUSDT", 1, now - timedelta(days=8), now)
    assert res["status"] == "COMPLETED", res
    rep = res["cost_report"]
    sc = rep["scenarios"]
    assert set(sc) == {"NO_COSTS", "OPTIMISTIC", "NORMAL", "CONSERVATIVE"}
    n = sc["NORMAL"]["metrics"]["total_trades"]
    assert n >= 3 and all(v["metrics"]["total_trades"] == n for v in sc.values())
    nets = [sc[k]["metrics"]["net_pnl"] for k in ("NO_COSTS", "OPTIMISTIC", "NORMAL", "CONSERVATIVE")]
    assert nets == sorted(nets, reverse=True) and len(set(nets)) == 4
    assert sc["NO_COSTS"]["metrics"]["total_cost"] == 0
    for k in ("OPTIMISTIC", "NORMAL", "CONSERVATIVE"):
        m = sc[k]["metrics"]
        assert m["net_pnl"] == pytest.approx(m["gross_pnl"] - m["total_cost"], abs=1e-4)
        assert sc[k]["assumptions"]["params_hash"]
    assert sc["NORMAL"]["metrics"]["market_impact_estimate"] > 0   # impact from 1h candles

    # every required report field for the primary scenario
    for key in ("gross_pnl", "fees", "spread_cost", "slippage_cost", "market_impact_estimate",
                "total_cost", "net_pnl", "net_return_pct", "profit_factor", "win_rate_pct",
                "expectancy_r", "expectancy_quote", "max_drawdown_pct"):
        assert key in sc["NORMAL"]["metrics"]
    assert rep["sensitivity"]["break_even"]["status"]
    assert len(rep["trades"]) == n

    run = db.get(BacktestRun, res["backtest_id"])
    m = sc["NORMAL"]["metrics"]
    assert (run.net_pnl, run.gross_pnl, run.total_fees, run.total_costs) == (
        m["net_pnl"], m["gross_pnl"], m["fees"], m["total_cost"])
    assert run.cost_scenario == "NORMAL"
    recs = db.query(TradeCostRecord).filter(TradeCostRecord.context == "BACKTEST").all()
    assert len(recs) == n * 2 * 3
    assert all(r.snapshot_id is None and r.provenance["mid"] == "ASSUMED" for r in recs)

    # deterministic / reproducible
    again = backtester.run_backtest("ETHUSDT", 1, now - timedelta(days=8), now)
    assert {k: v["metrics"] for k, v in again["cost_report"]["scenarios"].items()} == \
           {k: v["metrics"] for k, v in sc.items()}

    body = TestClient(app).get(f"/api/quality-gate/backtests/{res['backtest_id']}/cost-report").json()
    assert body["cost_report"]["primary_scenario"] == "NORMAL"


def test_entry_fee_counted_once(db, monkeypatch):
    from tests.conftest import make_config
    make_config(db)
    _seed_market(db)
    _force_signals(monkeypatch)
    now = datetime.now(timezone.utc)
    res = backtester.run_backtest("ETHUSDT", 1, now - timedelta(days=8), now)
    trades = res["cost_report"]["trades"]
    assert res["total_fees"] == pytest.approx(sum(float(t["fees"]) for t in trades), abs=1e-4)
    recs = db.query(TradeCostRecord).filter(TradeCostRecord.ref_id.like(f"{res['backtest_id']}:NORMAL:%")).all()
    assert res["total_fees"] == pytest.approx(sum(float(r.fee_quote) for r in recs), abs=1e-4)


# ── Walk-forward ─────────────────────────────────────────


def _fake_result(trades_net, split):
    sc = {}
    for name, cost in (("NO_COSTS", 0), ("NORMAL", 1)):
        nets = [x - cost for x in trades_net]
        sc[name] = {"metrics": {"total_trades": len(nets), "win_count": sum(x > 0 for x in nets),
                                "loss_count": sum(x <= 0 for x in nets), "gross_pnl": sum(trades_net),
                                "fees": cost * len(nets), "spread_cost": 0, "slippage_cost": 0,
                                "market_impact_estimate": 0, "total_cost": cost * len(nets),
                                "net_pnl": sum(nets), "max_drawdown_pct": 1.0, "profit_factor": 9.9},
                    "trade_net_pnl": nets, "trade_r": [x / 10 for x in nets]}
    return {"backtest_id": 1, "status": "COMPLETED", "total_trades": len(trades_net),
            "profit_factor": 9.9, "expectancy_r": 0.1, "cost_report": {"scenarios": sc, "trades": []}}


def test_walk_forward_tiles_oos_and_pools_trades(db, monkeypatch):
    from tests.conftest import make_config
    make_config(db)
    calls = []
    window_trades = iter([[10, -5], [20], [-8, 4], [6], [3, 3], [-2]])

    def fake_run(symbol, version, start, end, split):
        calls.append((start, end, split))
        return _fake_result(next(window_trades), split)

    monkeypatch.setattr(backtester, "run_backtest", fake_run)
    start = datetime(2025, 1, 1, tzinfo=timezone.utc)
    res = backtester.run_walk_forward("BTCUSDT", 1, start, start + timedelta(days=180), 3, 1)
    tests = [(s, e) for s, e, split in calls if split == "OUT_OF_SAMPLE"]
    assert res["windows"] == 3
    assert tests[0][0] == start + timedelta(days=90)
    assert all(a[1] == b[0] for a, b in zip(tests, tests[1:]))       # contiguous, no gaps
    for s, e, split in calls:
        if split == "IN_SAMPLE":
            assert e - s == timedelta(days=90)
    # pooled OOS trades: [20], [6], [-2] -> NORMAL nets 19, 5, -3
    p = res["oos"]["scenarios"]["NORMAL"]
    assert p["total_trades"] == 3 and p["net_pnl"] == 21
    assert p["profit_factor"] == pytest.approx(24 / 3)                 # pooled, not averaged
    assert res["oos"]["scenarios"]["NO_COSTS"]["profit_factor"] == pytest.approx(26 / 2)
    run = db.get(BacktestRun, res["backtest_id"])
    assert run.status == "COMPLETED" and run.profit_factor == pytest.approx(8.0)


def test_walk_forward_fails_loudly_on_window_error(db, monkeypatch):
    from tests.conftest import make_config
    make_config(db)
    monkeypatch.setattr(backtester, "run_backtest", lambda *a: {"error": "Insufficient candles"})
    start = datetime(2025, 1, 1, tzinfo=timezone.utc)
    res = backtester.run_walk_forward("BTCUSDT", 1, start, start + timedelta(days=150), 3, 1)
    assert "Insufficient candles" in res["error"]
    assert db.query(BacktestRun).filter_by(data_split="WALK_FORWARD").one().status == "FAILED"
