"""Step 5: Learning Engine cost analysis.

Each of the six findings is checked on fixtures with a known answer; recommendations
must carry every mandatory field; the learning run must never touch the strategy.
"""

import pathlib
import re
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.costs import engine as E
from app.database.models import (
    BacktestRun,
    LearningInsight,
    StrategyConfig,
    StrategyProposal,
)
from app.learning import cost_analysis as CA
from app.learning.cost_analysis import TradeObs
from tests.conftest import make_candles, make_config, make_market

T0 = datetime(2026, 6, 1, tzinfo=timezone.utc)
REQUIRED_REC_FIELDS = ("evidence", "sample_size", "period", "symbols", "limitations",
                       "confidence", "validation_experiment")


def obs(symbol="BTCUSDT", i=0, *, notional=10_000.0, gross=10.0, costs=20.0, risk=50.0,
        slip=2.0, source="BACKTEST"):
    return TradeObs(source, symbol, T0 + timedelta(hours=i), notional, gross, costs,
                    gross - costs, risk, slip)


def snap(symbol="BTCUSDT", i=0, *, sigma=0.01, volume=1e6, slip25k=1.0, spread=0.1, slips=None,
         step=timedelta(hours=1)):
    slips = slips or {n: slip25k * n / 25_000 for n in CA.REFERENCE_SIZES_USDT}
    return {"symbol": symbol, "observed_at": T0 + step * i,
            "spread_bps": spread, "hour_utc": (T0 + step * i).hour,
            "sigma": sigma, "volume": volume, "slip": slips}


# ── helpers ──────────────────────────────────────────────


def test_confidence_needs_size_and_separation():
    assert CA.confidence(150) == "HIGH"
    assert CA.confidence(150, 1.0) == "LOW"     # large n but groups not separated
    assert CA.confidence(150, 2.2) == "MEDIUM"
    assert CA.confidence(40) == "MEDIUM"
    assert CA.confidence(29) == "LOW"


def test_welch_t_and_terciles():
    assert CA.welch_t([1, 2, 3], [1, 2, 3]) == pytest.approx(0.0)
    assert CA.welch_t([10, 11, 12], [1, 2, 3]) == pytest.approx(9 / (2 / 3) ** 0.5)
    assert CA.welch_t([1], [2, 3]) is None
    cuts = CA.terciles(list(range(9)))
    assert cuts == (3, 6)
    assert [CA.bucket(v, cuts) for v in (0, 3, 5, 6, 8)] == ["LOW", "MID", "MID", "HIGH", "HIGH"]


# ── 1. highest cost symbols ──────────────────────────────


def test_highest_cost_symbols_ranks_by_cost_in_r_and_spread():
    trades = ([obs("BTCUSDT", i, costs=10, risk=50) for i in range(20)]
              + [obs("SOLUSDT", i, costs=30, risk=50) for i in range(20)])
    snaps = [snap("BTCUSDT", i, spread=0.02) for i in range(5)] + \
            [snap("SOLUSDT", i, spread=1.2) for i in range(5)]
    f = CA.highest_cost_symbols(trades, snaps)
    assert f["status"] == "ANSWERED"
    assert f["evidence"]["ranking_by_cost_r"][0] == "SOLUSDT"
    assert f["evidence"]["by_symbol"]["SOLUSDT"]["avg_cost_per_trade_r"] == pytest.approx(0.6)
    assert f["evidence"]["by_symbol"]["BTCUSDT"]["avg_round_trip_cost_bps"] == pytest.approx(10.0)
    assert f["evidence"]["ranking_by_observed_spread"] == ["SOLUSDT", "BTCUSDT"]
    assert f["sample_size"] == 50 and f["confidence"] == "MEDIUM"
    assert f["period"]["start"] == T0.isoformat()


def test_highest_cost_symbols_without_data():
    f = CA.highest_cost_symbols([], [])
    assert f["status"] == "INSUFFICIENT_DATA" and f["confidence"] == "LOW"


# ── 2. slippage conditions ───────────────────────────────


def test_high_slippage_conditions_detects_volatility_effect():
    # slippage rises with sigma, volume constant-ish and unrelated
    snaps = [snap("BTCUSDT", i, sigma=0.001 * (i + 1), volume=1e6 + (i * 7919) % 13,
                  slip25k=0.5 + 0.1 * i) for i in range(60)]
    f = CA.high_slippage_conditions(snaps)
    assert f["status"] == "ANSWERED"
    vol = f["evidence"]["by_volatility_tercile"]
    assert vol["HIGH"]["mean_slippage_bps"] > vol["MID"]["mean_slippage_bps"] > vol["LOW"]["mean_slippage_bps"]
    assert f["evidence"]["welch_t_high_vs_low"]["volatility"] > 5
    assert f["sample_size"] == 60
    assert any("not independent" in lim for lim in f["limitations"])


def test_slippage_conditions_confidence_needs_span_and_windows():
    def mk(step):
        return [snap("BTCUSDT", i, sigma=0.001 * (i + 1), volume=1e6 + i, slip25k=0.5 + 0.1 * i,
                     step=step) for i in range(60)]
    short = CA.high_slippage_conditions(mk(timedelta(hours=1)))       # 2.5 days
    long_ = CA.high_slippage_conditions(mk(timedelta(hours=4)))       # 10 days
    assert short["confidence"] == "LOW" and long_["confidence"] == "MEDIUM"
    assert long_["evidence"]["independent_hourly_windows"] == 60
    # 60 snapshots 5 minutes apart are only 5 hourly windows -> not enough
    dense = CA.high_slippage_conditions(mk(timedelta(minutes=5)))
    assert dense["status"] == "INSUFFICIENT_DATA" and "5 distinct hourly windows" in dense["answer"]


def test_slippage_conditions_uniform_market_is_insufficient():
    # only two distinct sigma/volume values: tercile groups cannot be formed honestly
    rows = [snap("BTCUSDT", i, sigma=0.01 if i % 2 else 0.02, volume=1e6, slip25k=1.0)
            for i in range(60)]
    f = CA.high_slippage_conditions(rows)
    assert f["status"] == "INSUFFICIENT_DATA" and "too uniform" in f["answer"]


def test_snapshot_confidence():
    assert CA.snapshot_confidence([]) == "LOW"
    rows = [snap(i=i, step=timedelta(hours=2)) for i in range(120)]   # 10 days, 120 windows
    assert CA.snapshot_confidence(rows) == "HIGH"
    assert CA.snapshot_confidence(rows[:60]) == "LOW"                  # 5 days


def test_high_slippage_conditions_insufficient_and_ignores_unusable():
    snaps = [snap(i=i) for i in range(10)] + [snap(i=i, sigma=None) for i in range(50)]
    f = CA.high_slippage_conditions(snaps)
    assert f["status"] == "INSUFFICIENT_DATA" and f["sample_size"] == 10


# ── 3. low volume profitability ──────────────────────────


class FakeStats:
    """avg volume = hour index of t; lets the test place trades in volume terciles."""

    def at(self, t):
        h = (t - T0).total_seconds() / 3600
        return E.MarketStats("1h", None, E.D(h + 1), 20)


def test_low_volume_profitability_compares_terciles(monkeypatch, db):
    monkeypatch.setattr(CA, "_candle_stats", lambda *a, **k: FakeStats())
    # low-volume (early) trades lose 0.5R net, high-volume (late) trades win 0.5R
    trades = [obs("ETHUSDT", i, gross=(-15 if i < 30 else 35 if i >= 60 else 10),
                  costs=10, risk=50) for i in range(90)]
    f = CA.low_volume_profitability(db, trades)
    g = f["evidence"]["by_volume_tercile"]
    assert f["status"] == "ANSWERED"
    assert g["LOW"]["net_expectancy_r"] == pytest.approx(-0.5)
    assert g["HIGH"]["net_expectancy_r"] == pytest.approx(0.5)
    assert g["LOW"]["n"] == g["MID"]["n"] == g["HIGH"]["n"] == 30
    assert "looks worse" in f["answer"]


def test_low_volume_profitability_insufficient(db):
    f = CA.low_volume_profitability(db, [obs(i=i) for i in range(5)])
    assert f["status"] == "INSUFFICIENT_DATA"


# ── 4. order size impact (real snapshots walked) ─────────


def test_slippage_for_size_walks_observed_book(db):
    s = make_market(db, "BTCUSDT", mid=100.0, levels=20, level_qty=5.0, candles=False)
    # 1,000 USDT -> 10 units: 5 @100.05 + 5 @100.06 -> vwap 100.055 -> 5.5 bps from mid
    assert CA.slippage_bps_for_size(s, 1_000) == pytest.approx(5.5)
    # 100 units visible in total (~10k USDT): 25k is beyond visible depth
    assert CA.slippage_bps_for_size(s, 25_000) is None
    assert CA.slippage_bps_for_size(s, 1_000, "SELL") == pytest.approx(5.5)


def test_order_size_impact_flags_sizes_reached_by_positions():
    rows = [snap("SOLUSDT", i, slips={1_000: 1.0, 5_000: 3.0, 10_000: 6.0, 25_000: None,
                                      50_000: None, 100_000: None}) for i in range(12)]
    rows += [snap("BTCUSDT", i, slips={n: 0.1 for n in CA.REFERENCE_SIZES_USDT}) for i in range(12)]
    trades = [obs("SOLUSDT", i, notional=12_000) for i in range(5)] + \
             [obs("BTCUSDT", i, notional=12_000) for i in range(5)]
    f = CA.order_size_impact(rows, trades)
    ex = f["evidence"]["excessive_from_usdt"]
    assert ex == {"BTCUSDT": None, "SOLUSDT": 10_000}
    assert f["evidence"]["slippage_bps_by_size"]["SOLUSDT"][25_000]["snapshots_beyond_visible_depth"] == 12
    assert "['SOLUSDT']" in f["answer"]
    rec = CA.recommendations({**_answered_stub(), "ORDER_SIZE_IMPACT": f})
    assert any("cap position notional" in r["title"] for r in rec)

    small = [obs("SOLUSDT", i, notional=2_000) for i in range(5)]
    f2 = CA.order_size_impact(rows, small)
    assert "stay below" in f2["answer"]
    assert CA.recommendations({**_answered_stub(), "ORDER_SIZE_IMPACT": f2}) == []


# ── 5. conservative profitability ────────────────────────


def _run(symbol, cons_net, be="EDGE_LOST_AT_BASE_COSTS", trades=40):
    m = lambda net: {"net_pnl": net, "profit_factor": 1.1 if net > 0 else 0.8,  # noqa: E731
                     "total_trades": trades, "expectancy_r": net / 1000}
    return SimpleNamespace(
        id=1, strategy_version=1, start_date=T0, end_date=T0 + timedelta(days=200),
        cost_report={"scenarios": {"NO_COSTS": {"metrics": m(100)}, "NORMAL": {"metrics": m(-50)},
                                   "CONSERVATIVE": {"metrics": m(cons_net)}},
                     "sensitivity": {"break_even": {"status": be,
                                                    "break_even_round_trip_cost_bps": 3.6}}})


def test_conservative_profitability_counts_symbols():
    f = CA.conservative_profitability({"BTCUSDT": _run("BTCUSDT", -300),
                                       "ETHUSDT": _run("ETHUSDT", 25, "EDGE_SURVIVES_BASE_COSTS")})
    assert f["status"] == "ANSWERED"
    assert f["answer"].startswith("Profitable under CONSERVATIVE costs on 1/2 symbols (['ETHUSDT'])")
    assert f["sample_size"] == 80
    assert f["evidence"]["by_symbol"]["BTCUSDT"]["break_even_round_trip_bps"] == 3.6
    assert CA.conservative_profitability({})["status"] == "INSUFFICIENT_DATA"


# ── 6. gross consumed ────────────────────────────────────


def test_gross_consumed_verdicts():
    trades = ([obs("BTCUSDT", i, gross=10, costs=15) for i in range(10)]     # consumed
              + [obs("ETHUSDT", i, gross=10, costs=6) for i in range(10)]    # partly
              + [obs("SOLUSDT", i, gross=10, costs=1) for i in range(10)]    # minor
              + [obs("BNBUSDT", i, gross=-5, costs=1) for i in range(10)])   # no gross edge
    f = CA.gross_consumed(trades)
    v = {s: r["verdict"] for s, r in f["evidence"]["by_source_and_symbol"]["BACKTEST"].items()}
    assert v == {"BTCUSDT": "CONSUMED", "ETHUSDT": "PARTLY_CONSUMED", "SOLUSDT": "MINOR",
                 "BNBUSDT": "NO_GROSS_EDGE"}
    assert f["evidence"]["by_source_and_symbol"]["BACKTEST"]["BTCUSDT"]["costs_pct_of_gross"] == 150.0
    assert f["evidence"]["by_source_and_symbol"]["BACKTEST"]["BNBUSDT"]["costs_pct_of_gross"] is None
    assert CA.gross_consumed([])["status"] == "INSUFFICIENT_DATA"


# ── recommendations ──────────────────────────────────────


def _answered_stub():
    return {k: CA.finding(k, k, k, "", status="INSUFFICIENT_DATA") for k in (
        "HIGHEST_COST_SYMBOLS", "HIGH_SLIPPAGE_CONDITIONS", "LOW_VOLUME_PROFITABILITY",
        "ORDER_SIZE_IMPACT", "CONSERVATIVE_PROFITABILITY", "GROSS_CONSUMED_BY_COSTS")}


def test_every_recommendation_has_mandatory_fields():
    trades = [obs("BTCUSDT", i, gross=10, costs=20) for i in range(40)]
    snaps = [snap("SOLUSDT", i, spread=2.5) for i in range(12)]
    findings = {
        **_answered_stub(),
        "GROSS_CONSUMED_BY_COSTS": CA.gross_consumed(trades),
        "CONSERVATIVE_PROFITABILITY": CA.conservative_profitability(
            {"BTCUSDT": _run("BTCUSDT", -300, "NO_GROSS_EDGE")}),
        "HIGHEST_COST_SYMBOLS": CA.highest_cost_symbols(trades, snaps),
    }
    recs = CA.recommendations(findings)
    assert len(recs) == 3
    cal = next(r for r in recs if r["change_type"] == "COST_MODEL")
    assert cal["confidence"] == "LOW" and cal["sample_size"] == 12      # 12 snapshots, < 7 days
    assert cal["period"]["start"] == T0.isoformat()
    for r in recs:
        for k in REQUIRED_REC_FIELDS:
            assert r[k] not in (None, "", [], {}), (r["title"], k)
        assert r["period"]["start"] and r["period"]["end"]
        assert r["sample_size"] > 0
        assert r["change_type"] in ("EXPERIMENT", "COST_MODEL")
        assert "walk-forward" in r["validation_experiment"] or "Compare" in r["validation_experiment"] \
            or "Re-run" in r["validation_experiment"]


def test_no_recommendation_from_insufficient_findings():
    assert CA.recommendations(_answered_stub()) == []


def test_low_confidence_volume_effect_is_not_recommended():
    f = CA.finding("LOW_VOLUME_PROFITABILITY", "t", "q", "low volume looks worse", sample_size=12,
                   conf="LOW")
    assert CA.recommendations({**_answered_stub(), "LOW_VOLUME_PROFITABILITY": f}) == []


# ── end to end through the learning engine ───────────────


def _backtest_run(db, symbol="BTCUSDT", n=30):
    trades = []
    for i in range(n):
        t = T0 + timedelta(hours=6 * i)
        trades.append({
            "entry_time": t.isoformat(), "exit_time": (t + timedelta(hours=3)).isoformat(),
            "direction": "LONG", "exit_reason": "SL", "entry_ref": "100", "exit_ref": "99",
            "entry_price": "100.01", "exit_price": "98.99", "quantity": "100",
            "gross_pnl": "5", "fees": "20", "spread": "1", "slippage": "2", "impact": "0.5",
            "net_pnl": "-18.5", "r_multiple": "-0.37",
        })
    m = lambda net: {"net_pnl": net, "profit_factor": 0.6, "total_trades": n,  # noqa: E731
                     "expectancy_r": -0.3}
    run = BacktestRun(
        strategy_version=1, symbol=symbol, status="COMPLETED", start_date=T0,
        end_date=T0 + timedelta(days=200), data_split="FULL", total_trades=n,
        cost_scenario="NORMAL",
        cost_report={"primary_scenario": "NORMAL", "trades": trades,
                     "scenarios": {"NO_COSTS": {"metrics": m(150)}, "NORMAL": {"metrics": m(-555)},
                                   "CONSERVATIVE": {"metrics": m(-900)}},
                     "sensitivity": {"break_even": {"status": "EDGE_LOST_AT_BASE_COSTS",
                                                    "break_even_round_trip_cost_bps": 3.0}}})
    db.add(run)
    db.commit()
    return run


def _strategy_fingerprint(db):
    cols = [c.key for c in StrategyConfig.__table__.columns]
    return [tuple(getattr(c, k) for k in cols)
            for c in db.query(StrategyConfig).order_by(StrategyConfig.id)]


def test_learning_run_stores_cost_findings_and_never_touches_strategy(db):
    from app.learning.learning_engine import run_daily_learning

    make_config(db)
    _backtest_run(db, "BTCUSDT")
    _backtest_run(db, "ETHUSDT")
    make_market(db, "BTCUSDT", mid=100.0)
    before = _strategy_fingerprint(db)

    result = run_daily_learning()
    assert result["status"] == "COMPLETED", result
    assert result["insights"] >= 6
    db.expire_all()

    cost_ins = db.query(LearningInsight).filter_by(category="COST").all()
    assert len(cost_ins) == 6
    by_key = {i.details["key"]: i for i in cost_ins}
    g = by_key["GROSS_CONSUMED_BY_COSTS"]
    assert g.sample_size == 60 and g.period_start is not None and g.limitations
    assert g.details["evidence"]["by_source_and_symbol"]["BACKTEST"]["BTCUSDT"]["verdict"] == "CONSUMED"

    props = db.query(StrategyProposal).all()
    titles = {p.title for p in props}
    assert "Experiment: reduce cost per unit of risk" in titles
    cost_r = next(p for p in props if p.title == "Experiment: reduce cost per unit of risk")
    assert cost_r.experiment_spec == {"overrides": {"stop_atr_multiplier": 2.5,
                                                    "stop_atr_timeframe": "4h"}}
    for p in props:
        # runnable experiments are auto-approved for BACKTESTS only (owner decision);
        # everything else waits for the owner. The strategy itself is never touched.
        if p.experiment_spec is not None:
            assert p.status == "AUTO_APPROVED" and p.reviewed_by == "auto:experiment-policy"
        else:
            assert p.status == "PENDING"
        for k in ("evidence", "symbols", "period_start", "period_end", "limitations",
                  "confidence", "validation_experiment"):
            assert getattr(p, k), (p.title, k)
    assert "COST ANALYSIS" in result["report"]
    assert _strategy_fingerprint(db) == before

    # second run: no duplicate open proposals
    assert run_daily_learning()["status"] == "COMPLETED"
    db.expire_all()
    assert db.query(StrategyProposal).count() == len(props)
    assert db.query(LearningInsight).filter_by(category="COST").count() == 12


def test_cost_analysis_endpoint(db):
    from fastapi.testclient import TestClient
    from app.main import app

    _backtest_run(db, "BTCUSDT")
    r = TestClient(app).get("/api/learning/cost-analysis")
    assert r.status_code == 200
    body = r.json()
    assert [f["key"] for f in body["findings"]] == [
        "HIGHEST_COST_SYMBOLS", "HIGH_SLIPPAGE_CONDITIONS", "LOW_VOLUME_PROFITABILITY",
        "ORDER_SIZE_IMPACT", "CONSERVATIVE_PROFITABILITY", "GROSS_CONSUMED_BY_COSTS"]
    assert body["sources"]["backtest_trades"] == 30
    for f in body["findings"]:
        assert set(f) >= {"status", "evidence", "sample_size", "period", "symbols",
                          "limitations", "confidence", "data_provenance"}
    # proposals list exposes the new fields
    lst = TestClient(app).get("/api/learning/proposals").json()["proposals"]
    assert lst == [] or "validation_experiment" in lst[0]


def test_snapshot_observations_use_candles_closed_before_snapshot(db):
    make_candles(db, "BTCUSDT", "1h", [100 + (i % 3) for i in range(30)])
    make_market(db, "BTCUSDT", mid=100.0, candles=False)
    rows = CA.load_snapshot_observations(db)
    assert len(rows) == 1
    r = rows[0]
    assert r["sigma"] is not None and r["volume"] is not None
    assert r["slip"][1_000] == pytest.approx(5.5)
    assert r["slip"][100_000] is None


# ── static guarantees ────────────────────────────────────


LEARNING_DIR = pathlib.Path(__file__).resolve().parents[1] / "app" / "learning"


@pytest.mark.parametrize("path", sorted(LEARNING_DIR.glob("*.py")), ids=lambda p: p.name)
def test_learning_code_never_writes_strategy_or_trading_mode(path):
    src = path.read_text()
    forbidden = [
        r"StrategyConfig\(",                 # creating strategy versions
        r"\.is_active\s*=",                  # activating/deactivating a strategy
        r"\.(reject_below|watchlist_below|strong_above|risk_per_trade_pct|allow_short)\s*=",
        r"\.weight_\w+\s*=",                 # changing scoring thresholds / weights
        r"TRADING_MODE", r"LIVE", r"create_order|new_order|/api/v3/order",
    ]
    for pat in forbidden:
        hits = [ln for ln in src.splitlines() if re.search(pat, ln) and not ln.strip().startswith("#")]
        hits = [h for h in hits if "Thresholds are never lowered" not in h]
        if path.name == "experiments.py" and pat == r"StrategyConfig\(":
            # the one allowed exception (owner decision 2026-12-21): experiment candidates,
            # created inactive with the candidate role (the DB also refuses an active one)
            assert hits == ["    cand = StrategyConfig("], hits
            call = src[src.index("cand = StrategyConfig("):]
            call = call[:call.index(")\n")]
            assert "role=ROLE_CANDIDATE, is_active=False" in call, call
            continue
        assert not hits, (path.name, pat, hits)
