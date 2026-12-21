"""Learning review fixes (2026-12-21): cooldown and time stop (backtest = live), probe replay,
weekly block-bootstrap statistics, edge study, insights never read the holdout."""

import random
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D
from types import SimpleNamespace

import pytest

from app.database.models import OHLCVCandle, PaperTrade, Signal
from app.learning import edge_study as ES
from app.learning import experiments as X
from app.learning import stats
from app.strategy import rules, strategy_engine
from app.strategy.paper_executor import find_exit
from tests.conftest import make_config
from tests.test_backtest_costs import CFG, T0, H, _force_signals, _sim, bar
from tests.test_strategy_scan import SYMBOL, forced, market  # noqa: F401  (fixtures)

UTC = timezone.utc


def cfg(**kw):
    return SimpleNamespace(**{**vars(CFG), **kw})


# ── shared rules ─────────────────────────────────────────


def test_rules_cooldown_and_time_stop():
    t = datetime(2026, 1, 1, tzinfo=UTC)
    assert not rules.in_cooldown(cfg(), t, t)                         # off by default
    assert rules.in_cooldown(cfg(cooldown_hours=24), t, t + 23 * H)
    assert not rules.in_cooldown(cfg(cooldown_hours=24), t, t + 24 * H)
    assert not rules.in_cooldown(cfg(cooldown_hours=24), None, t)
    assert not rules.time_exit_due(cfg(), t, t + 1000 * H)
    assert rules.time_exit_due(cfg(max_hold_hours=48), t, t + 48 * H)
    assert not rules.time_exit_due(cfg(max_hold_hours=48), t, t + 47 * H)


def test_spec_accepts_integer_hours_only():
    assert X.normalize_spec({"overrides": {"cooldown_hours": 24.0}}) == {"overrides": {"cooldown_hours": 24}}
    for bad in (24.5, 0, 500, True):
        with pytest.raises(X.SpecError):
            X.normalize_spec({"overrides": {"cooldown_hours": bad}})


# ── backtest ─────────────────────────────────────────────


def _flat(n, start=0):
    return [bar(i, 100, 100.5, 99.5, 100) for i in range(start, start + n)]


def test_backtest_time_stop_exits_at_bar_close(monkeypatch):
    _force_signals(monkeypatch)
    paths = _sim(_flat(8), cfg(max_hold_hours=3))
    p = paths[0]
    assert p.exit_reason == "TIME"
    assert p.exit_time == p.entry_time + 3 * H and p.exit_ref == D("100.0")
    # no time stop: the same trade stays open to the end of data
    assert _sim(_flat(8))[0].exit_reason == "END_OF_DATA"


def test_backtest_cooldown_delays_the_next_entry(monkeypatch):
    _force_signals(monkeypatch)
    # entry at the close of bar 0 (stop 97, target 106), target hit in bar 1
    candles = [bar(0, 100, 100, 100, 100), bar(1, 100, 107, 99.9, 100)] + _flat(10, start=2)
    no_cd = _sim(candles)
    with_cd = _sim(candles, cfg(cooldown_hours=5))
    assert no_cd[0].exit_reason == with_cd[0].exit_reason == "TP"
    exit_t = with_cd[0].exit_time
    assert no_cd[1].entry_time == exit_t + H                     # re-entry at once
    assert with_cd[1].entry_time >= exit_t + 5 * H               # waits for the cooldown


def test_probe_observes_every_bar_without_changing_trades(monkeypatch):
    from app.quality_gate import backtester
    _force_signals(monkeypatch)
    candles = _flat(6)
    seen = []
    day = T0 - timedelta(days=2)
    kw = dict(candles=candles, ind_1h_map={c.open_time: _ind(c.open_time) for c in candles},
              ind_1d_list=[_ind(day)], ind_4h_list=[_ind(T0 - 4 * H)], config=CFG, bt_start=T0,
              close_1d={day: 1.0}, close_4h={T0 - 4 * H: 1.0})
    with_probe = backtester._simulate_bars(probe=lambda *a: seen.append(a), **kw)
    assert with_probe == backtester._simulate_bars(**kw)
    assert len(seen) == 6 and {s[1] for s in seen} == {"SIGNAL"}   # also while in a trade


def _ind(t):
    from tests.test_backtest_costs import _ind as base
    return base(t)


# ── live ─────────────────────────────────────────────────


def _trade(db, entry, **kw):
    t = PaperTrade(trade_uid="t1", signal_uid="s1", strategy_version=1, symbol="BTCUSDT",
                   direction="LONG", status="OPEN", planned_entry=100, actual_entry=100,
                   entry_time=entry, quantity=1, notional_usdt=100, stop_loss=95,
                   take_profit=110, **kw)
    db.add(t)
    db.commit()
    return t


def _bars(db, start, n, close=100.0):
    for i in range(n):
        ot = start + i * H
        db.add(OHLCVCandle(symbol="BTCUSDT", timeframe="1h", open_time=ot,
                           close_time=ot + H - timedelta(milliseconds=1), open=close,
                           high=close + 1, low=close - 1, close=close, volume=1,
                           quote_volume=close, trades_count=1, is_closed=True))
    db.commit()


def test_live_time_stop_matches_backtest_rule(db):
    entry = datetime(2026, 12, 1, 10, 30, tzinfo=UTC)
    trade = _trade(db, entry)
    _bars(db, datetime(2026, 12, 1, 11, tzinfo=UTC), 6, close=101.0)
    now = datetime(2026, 12, 1, 18, tzinfo=UTC)
    assert find_exit(db, trade, now, make_config(db, max_hold_hours=None)) is None
    cfg3 = SimpleNamespace(max_hold_hours=3)
    price, reason, when = find_exit(db, trade, now, cfg3)
    # first bar closing >= entry + 3h is the 13:00 bar, closing at 14:00
    assert (reason, price, when) == ("TIME", 101.0, datetime(2026, 12, 1, 14, tzinfo=UTC))


def test_live_scan_respects_cooldown(market, forced):  # noqa: F811
    db = market
    make_config(db, cooldown_hours=24)
    last_bar = (db.query(OHLCVCandle).filter_by(symbol=SYMBOL, timeframe="1h", is_closed=True)
                .order_by(OHLCVCandle.open_time.desc()).first())
    db.add(PaperTrade(trade_uid="old", signal_uid="old", strategy_version=1, symbol=SYMBOL,
                      direction="LONG", status="CLOSED_SL", planned_entry=100, actual_entry=100,
                      entry_time=last_bar.open_time - 10 * H, quantity=1, notional_usdt=100,
                      stop_loss=95, take_profit=110, exit_price=95,
                      exit_time=last_bar.open_time - 5 * H))
    db.commit()
    [res] = strategy_engine.scan_for_signals(SYMBOL)
    assert res["status"] == "NO_SIGNAL" and "cooldown" in res["reason"]
    assert db.query(Signal).count() == 0
    db.query(PaperTrade).update({"exit_time": last_bar.open_time - 30 * H})
    db.commit()
    [res] = strategy_engine.scan_for_signals(SYMBOL)
    assert res.get("approval_status") == "PENDING", res


# ── statistics ───────────────────────────────────────────


def test_weekly_sums_and_bootstrap():
    s = datetime(2026, 1, 1, tzinfo=UTC)
    w = stats.weekly_sums([(s, 1.0), (s + timedelta(days=8), 2.0), (s + timedelta(days=9), 1.0)],
                          s, s + timedelta(days=21))
    assert w == [1.0, 3.0, 0.0]
    rng = random.Random(0)
    zero = [rng.gauss(0, 1) for _ in range(200)]
    pos = [x + 1.0 for x in zero]
    assert stats.lower_bound(pos, 0.05) > 0.5
    assert stats.lower_bound(zero, 0.05) < 0


def test_paired_test_false_positive_rate_is_controlled():
    """Candidate = baseline + pure noise: the paired lower bound is rarely > 0."""
    s = datetime(2025, 1, 1, tzinfo=UTC)
    e = s + timedelta(days=364)
    rng = random.Random(1)
    passes = 0
    for k in range(40):
        times = [s + timedelta(hours=rng.randrange(364 * 24)) for _ in range(300)]
        base = [(t, rng.choice([2.0, -1.0, -1.0])) for t in times]
        cand = [(t, r + rng.gauss(0, 1)) for t, r in base]
        passes += stats.paired_weekly(cand, base, s, e, 0.05, n_boot=400)["diff_lower_bound"] > 0
    assert passes <= 6        # ~5% expected; generous bound for 40 trials


# ── edge study ───────────────────────────────────────────


def test_edge_classification():
    assert ES.classify(30, 50, 25) == "EDGE_COVERS_COSTS"
    assert ES.classify(5, 50, 25) == "EDGE_BELOW_COSTS"
    assert ES.classify(-10, 20, 25) == "NO_EDGE_AFTER_COSTS"
    assert ES.classify(-10, 40, 25) == "UNCLEAR"


def _market(n_hours, drift_bps=0.0, seed=0):
    rng = random.Random(seed)
    t0 = datetime(2025, 1, 1, tzinfo=UTC)
    p, closes = 100.0, {}
    for i in range(n_hours):
        p *= 1 + rng.gauss(drift_bps, 30) / 1e4
        closes[t0 + i * H] = p
    return sorted(closes), closes


def test_edge_study_detects_a_planted_edge_and_not_a_fake_one():
    bars, closes = _market(24 * 200)
    rng = random.Random(3)
    # planted: events chosen where the next 24h really went up
    good = [(t, "LONG") for t in bars[:-30] if closes[t + 24 * H] / closes[t] > 1.01][:300]
    rows = ES.edge_for_events(good, bars, closes, 24, rng)
    s = ES.summarize(rows, bars[0], bars[-1], cost_bps=20.0)
    assert s["edge_bps"] > 100 and s["verdict"] == "EDGE_COVERS_COSTS"
    # random events: no edge
    rand = [(t, "LONG") for t in random.Random(4).sample(bars[:-30], 300)]
    s = ES.summarize(ES.edge_for_events(rand, bars, closes, 24, rng), bars[0], bars[-1], 20.0)
    assert s["ci_low_bps"] < 0 < s["ci_high_bps"] and s["verdict"] in ("UNCLEAR", "NO_EDGE_AFTER_COSTS")


def test_edge_study_groups_are_nested_and_signals_deduplicated(monkeypatch):
    from app.quality_gate import backtester
    t0 = datetime(2025, 1, 1, tzinfo=UTC)
    stages = ["NONE", "TREND", "PULLBACK", "SIGNAL", "SIGNAL", "TREND", "SIGNAL"]

    def fake(symbol, version, start, end, probe):
        for i, st in enumerate(stages):
            probe(t0 + i * H, st, None if st == "NONE" else "LONG", 100.0)
        return len(stages)
    monkeypatch.setattr(backtester, "replay_stages", fake)
    bars, closes, groups = ES.collect("BTCUSDT", 1, t0, t0 + 10 * H)
    assert len(bars) == 7 and len(closes) == 7
    assert len(groups["TREND"]) == 6 and len(groups["PULLBACK"]) == 4
    assert [t for t, _ in groups["SIGNAL"]] == [t0 + 3 * H, t0 + 6 * H]   # one per episode


def test_edge_study_never_reads_the_holdout(db, monkeypatch):
    calls = []

    def fake_collect(sym, version, start, end):
        calls.append(end)
        return [], {}, {g: [] for g in ES.GROUPS}
    monkeypatch.setattr(ES, "collect", fake_collect)
    make_config(db)
    out = ES.run_edge_study(version=1, start=datetime(2022, 1, 1, tzinfo=UTC),
                            end=datetime(2026, 12, 1, tzinfo=UTC), store=True)
    assert set(calls) == {X.HOLDOUT_START}
    assert out["period_end"] == X.HOLDOUT_START.isoformat()
    from app.database.models import LearningInsight
    assert db.query(LearningInsight).filter_by(category="EDGE_STUDY").count() == 1


# ── insights never read the holdout ──────────────────────


def test_cost_insights_drop_trades_in_the_holdout(db):
    from app.database.models import BacktestRun
    from app.learning import cost_analysis as CA
    make_config(db)
    trade = lambda t: {"entry_time": t.isoformat(), "net_pnl": "-1", "r_multiple": "-0.1",  # noqa: E731
                       "fees": "1", "spread": "0", "slippage": "0", "impact": "0",
                       "entry_price": "100", "quantity": "1", "gross_pnl": "0"}
    before, after = X.HOLDOUT_START - timedelta(days=3), X.HOLDOUT_START + timedelta(days=3)
    db.add(BacktestRun(strategy_version=1, symbol="BTCUSDT", status="COMPLETED",
                       start_date=before - timedelta(days=30), end_date=after + timedelta(days=30),
                       data_split="FULL", cost_report={"trades": [trade(before), trade(after)]}))
    db.commit()
    obs, runs = CA.load_backtest_trades(db)
    assert len(obs) == 1 and obs[0].entry_time == before
