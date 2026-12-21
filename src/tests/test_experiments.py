"""Automatic strategy experiments: spec whitelist, shared trade-plan rules, candidate
versions that can never trade, auto-approval of runnable proposals, verdict criteria,
holdout only after development passes, owner decision for any rewrite."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal as D
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.database.models import (
    StrategyConfig,
    StrategyExperiment,
    StrategyProposal,
    SystemEvent,
)
from app.learning import experiments as X
from app.learning import learning_engine as LE
from app.main import app
from app.quality_gate import backtester
from app.strategy import rules
from app.strategy.strategy_engine import _calculate_trade_plan
from tests.conftest import make_config
from tests.test_backtest_costs import CFG, T0, H, _force_signals, _ind, bar

NOW = datetime(2026, 12, 21, tzinfo=timezone.utc)


# ── Spec whitelist ───────────────────────────────────────


def test_normalize_spec_accepts_whitelisted_values_canonically():
    s = X.normalize_spec({"overrides": {"stop_atr_timeframe": "4h", "stop_atr_multiplier": 2}})
    assert s == {"overrides": {"stop_atr_multiplier": 2.0, "stop_atr_timeframe": "4h"}}
    same = X.normalize_spec({"overrides": {"stop_atr_multiplier": 2.0, "stop_atr_timeframe": "4h"}})
    assert X.spec_hash(s) == X.spec_hash(same)


@pytest.mark.parametrize("spec", [
    None, {}, {"overrides": {}},
    {"overrides": {"risk_per_trade_pct": 2.0}},        # sizing is not an experiment parameter
    {"overrides": {"paper_equity": 1e6}},
    {"overrides": {"stop_atr_multiplier": 9}},          # out of bounds
    {"overrides": {"stop_atr_multiplier": True}},
    {"overrides": {"stop_atr_timeframe": "15m"}},
    {"overrides": {"allow_short": "yes"}},
])
def test_normalize_spec_refuses_anything_else(spec):
    with pytest.raises(X.SpecError):
        X.normalize_spec(spec)


def test_known_titles_have_runnable_specs():
    assert X.spec_for_title("Experiment: reduce cost per unit of risk") == {
        "overrides": {"stop_atr_multiplier": 2.5, "stop_atr_timeframe": "4h"}}
    assert X.spec_for_title("Experiment: re-examine signal edge before costs") is None


# ── Shared trade-plan rules (live and backtest) ──────────


def test_rules_defaults_reproduce_v1():
    assert rules.stop_distance(SimpleNamespace(), 2.0, 9.0) == 3.0          # 1.5 x ATR(1h)
    assert rules.stop_distance(SimpleNamespace(), None, 4.0) == 6.0         # 1h missing -> 4h
    c = SimpleNamespace(stop_atr_multiplier=2.5, stop_atr_timeframe="4h")
    assert rules.stop_distance(c, 2.0, 4.0) == 10.0
    assert rules.stop_distance(c, 2.0, None) is None
    assert rules.volume_ok(SimpleNamespace(), None)
    v = SimpleNamespace(min_volume_ratio=1.0)
    assert rules.volume_ok(v, 1.2) and not rules.volume_ok(v, 0.9) and not rules.volume_ok(v, None)


def test_live_trade_plan_uses_config_stop_rule():
    cfg = SimpleNamespace(stop_atr_multiplier=2.5, stop_atr_timeframe="4h", min_reward_risk_ratio=2.0,
                          risk_per_trade_pct=0.5)
    plan = _calculate_trade_plan("SHORT", 100.0, 2.0, cfg, 10000.0, atr_4h=4.0)
    assert plan["stop_loss"] == 110.0 and plan["take_profit"] == 80.0      # 10 = 2.5 x ATR(4h)
    assert plan["position_size_qty"] == pytest.approx(5.0)                # 50 risk / 10


def _sim(candles, cfg, atr_4h=2.0):
    day = T0 - timedelta(days=2)
    ind4 = _ind(T0 - 4 * H)
    ind4.atr_14 = atr_4h
    return backtester._simulate_bars(
        candles=candles, ind_1h_map={c.open_time: _ind(c.open_time) for c in candles},
        ind_1d_list=[_ind(day)], ind_4h_list=[ind4], config=cfg, bt_start=T0,
        close_1d={day: 1.0}, close_4h={T0 - 4 * H: 1.0})


def test_backtest_uses_the_same_rules(monkeypatch):
    _force_signals(monkeypatch)
    candles = [bar(0, 100, 100, 100, 100)]
    [p] = _sim(candles, CFG)
    assert p.stop == D("97.0")                                             # 1.5 x ATR(1h)=2
    wide = SimpleNamespace(**{**vars(CFG), "stop_atr_multiplier": 2.5, "stop_atr_timeframe": "4h"})
    [p] = _sim(candles, wide, atr_4h=4.0)
    assert p.stop == D("90.0") and p.target == D("120.0")
    picky = SimpleNamespace(**{**vars(CFG), "min_volume_ratio": 1.5})       # _ind volume 1.0
    assert _sim(candles, picky) == []


# ── Candidates can never trade ───────────────────────────


def test_candidate_copies_baseline_and_is_never_active(db):
    base = make_config(db, version=2, allow_short=True)
    spec = X.normalize_spec({"overrides": {"stop_atr_multiplier": 2.5, "stop_atr_timeframe": "4h"}})
    cand = X.create_candidate(db, base, spec)
    db.commit()
    assert (cand.version, cand.role, cand.is_active, cand.parent_version) == (3, "CANDIDATE", False, 2)
    assert cand.allow_short and cand.risk_per_trade_pct == base.risk_per_trade_pct
    assert (cand.stop_atr_multiplier, cand.stop_atr_timeframe) == (2.5, "4h")
    assert X.active_baseline(db).version == 2
    cand.is_active = True
    with pytest.raises(IntegrityError):                                    # database guard
        db.commit()
    db.rollback()


def test_candidate_threshold_consistency(db):
    base = make_config(db)
    with pytest.raises(X.SpecError):
        X.create_candidate(db, base, X.normalize_spec({"overrides": {"watchlist_below": 85.0}}))


# ── Auto-approval of runnable proposals ──────────────────


def _proposal(db, title, status="PENDING", spec=None):
    p = StrategyProposal(run_id=1, title=title, description="d", rationale="r",
                         change_type="EXPERIMENT", proposed_change="c", sample_size=50,
                         status=status, experiment_spec=spec)
    db.add(p)
    db.commit()
    return p


def test_runnable_proposals_are_auto_approved_others_wait_for_owner():
    p = StrategyProposal(title="Experiment: reduce cost per unit of risk", status="PENDING")
    LE._auto_approve_if_runnable(p)
    assert p.status == "AUTO_APPROVED" and p.reviewed_by == X.AUTO_REVIEWER
    assert p.experiment_spec["overrides"]["stop_atr_timeframe"] == "4h"
    q = StrategyProposal(title="Calibrate per-symbol fallback spread", status="PENDING")
    LE._auto_approve_if_runnable(q)
    assert q.status == "PENDING" and q.experiment_spec is None


def test_queue_once_and_no_duplicate_proposals(db):
    make_config(db, version=2)
    title = "Experiment: reduce cost per unit of risk"
    p = _proposal(db, title, "AUTO_APPROVED", X.spec_for_title(title))
    [exp] = X.queue_from_proposals(db)
    assert exp.baseline_version == 2 and exp.status == "QUEUED"
    db.refresh(p)
    assert p.status == "TESTING"
    assert X.queue_from_proposals(db) == []
    assert LE._open_duplicate(db, title)                          # not proposed again
    # a second proposal of the same spec maps to the existing experiment
    p2 = _proposal(db, title + " ", "AUTO_APPROVED", X.spec_for_title(title))
    X.queue_from_proposals(db)
    db.refresh(p2)
    assert p2.status == "TESTING" and f"#{exp.id}" in p2.review_note
    assert db.query(StrategyExperiment).count() == 1


def test_invalid_spec_is_discarded(db):
    make_config(db)
    p = _proposal(db, "x", "AUTO_APPROVED", {"overrides": {"risk_per_trade_pct": 5}})
    assert X.queue_from_proposals(db) == []
    db.refresh(p)
    assert p.status == "DISCARDED" and "invalid experiment spec" in p.review_note


# ── Verdicts ─────────────────────────────────────────────

DEV = (datetime(2025, 1, 1, tzinfo=timezone.utc), datetime(2026, 1, 1, tzinfo=timezone.utc))
SYMS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]


def res(trades=150, r=0.3, positive=4, start=DEV[0], end=DEV[1], noise=0.5, rs=None):
    """Fake evaluation: `trades` evenly spread over [start, end), R = r +- noise."""
    step = (end - start) / max(1, trades)
    rs = rs or [r + (noise if i % 2 else -noise) for i in range(trades)]
    entries = [[(start + step * i).isoformat(), x] for i, x in enumerate(rs)]
    total = sum(rs)
    by = {s: {"trades": trades // 4, "net_pnl": 10.0 if i < positive else -10.0,
              "net_r": 1.0 if i < positive else -1.0} for i, s in enumerate(SYMS)}
    m = {"trades": trades, "net_pnl": total * 50, "net_r": round(total, 4),
         "profit_factor": 1.4, "expectancy_r": total / max(1, trades), "by_symbol": by}
    return {"scenarios": {"CONSERVATIVE": m, "NORMAL": m},
            "entries": {"CONSERVATIVE": entries, "NO_COSTS": entries}}


BASE = res(r=-0.3, positive=0)


@pytest.mark.parametrize("cand,verdict", [
    (res(), None),                                   # beats the baseline -> holdout
    (res(trades=80), "INCONCLUSIVE"),                # promising, too few trades
    (res(trades=80, r=-0.1), "REJECTED"),            # few trades AND losing: rejected
    (res(r=-0.05), "REJECTED"),                      # net < 0
    (res(r=-0.3, positive=4), "REJECTED"),           # no better than the baseline
    (res(positive=2), "REJECTED"),                   # edge concentrated in 2 symbols
    (res(rs=[3.0] * 30 + [-0.2] * 120), "REJECTED"),  # one good quarter, then losing
])
def test_dev_verdict(cand, verdict):
    v, reasons, detail = X.dev_verdict(cand, BASE, *DEV, alpha=0.05)
    assert v == verdict and len(reasons) == 5
    assert detail["paired_test"]["weeks"] == 53


def test_dev_verdict_alpha_tightens_with_experiments_tried():
    """A small but real improvement passes at alpha 5% and fails after many experiments."""
    cand = res(r=-0.3 + 0.06, noise=0.5)
    cand["scenarios"]["CONSERVATIVE"]["net_r"] = 1.0       # isolate the paired criterion
    lb = lambda a: X.dev_verdict(cand, BASE, *DEV, alpha=a)[2]["paired_test"]["diff_lower_bound"]  # noqa: E731
    assert lb(0.05) > lb(0.05 / 50)


HOLD = (DEV[1], DEV[1] + timedelta(days=170))


@pytest.mark.parametrize("hold,verdict", [
    (res(trades=40, r=0.3, start=HOLD[0], end=HOLD[1]), "VALIDATED"),
    (res(trades=10, r=0.3, start=HOLD[0], end=HOLD[1]), "INCONCLUSIVE"),
    (res(trades=40, r=-0.05, start=HOLD[0], end=HOLD[1]), "REJECTED"),
])
def test_holdout_verdict(hold, verdict):
    hbase = res(trades=40, r=-0.3, start=HOLD[0], end=HOLD[1])
    assert X.holdout_verdict(hold, hbase, *HOLD, alpha=0.05)[0] == verdict


def test_pool_metrics():
    pooled = X._pool({"A": {"NORMAL": ([10.0, -5.0], [0.2, -0.1])},
                      "B": {"NORMAL": ([-5.0], [-0.1])}})["NORMAL"]
    assert pooled["trades"] == 3 and pooled["net_pnl"] == 0 and pooled["net_r"] == 0
    assert pooled["profit_factor"] == 1.0 and pooled["expectancy_r"] == 0.0
    assert pooled["by_symbol"]["B"] == {"trades": 1, "net_pnl": -5.0, "net_r": -0.1}


# ── Running an experiment ────────────────────────────────


@pytest.fixture
def harness(db, monkeypatch):
    """Active v2 + one auto-approved runnable proposal; evaluations are faked."""
    make_config(db, version=2, allow_short=True)
    title = "Experiment: reduce cost per unit of risk"
    prop = _proposal(db, title, "AUTO_APPROVED", X.spec_for_title(title))
    monkeypatch.setattr(X, "data_periods", lambda db_: (DEV[0], DEV[1], HOLD[1]))
    monkeypatch.setattr(X, "PREREGISTERED", [])
    monkeypatch.setattr(X, "N_BOOT", 500)
    calls = {"DEV": [], "HOLDOUT": []}

    def setup(cand, hold=None, base=BASE, hbase=None):
        hbase = hbase or res(trades=40, r=-0.3, start=HOLD[0], end=HOLD[1])

        def ev(version, start, end, split):
            calls[split].append(version)
            if split == "DEV":
                return base if version == 2 else cand
            return hbase if version == 2 else hold
        monkeypatch.setattr(X, "evaluate_period", ev)
    return SimpleNamespace(prop=prop, calls=calls, setup=setup)


GOOD_HOLD = res(trades=40, r=0.3, start=HOLD[0], end=HOLD[1])


def test_validated_experiment_only_proposes_a_rewrite(db, harness):
    harness.setup(res(), hold=GOOD_HOLD)
    out = X.run_pending_experiments()
    assert [r["verdict"] for r in out["results"]] == ["VALIDATED"]
    db.expire_all()
    exp = db.query(StrategyExperiment).one()
    assert exp.status == "COMPLETED" and exp.experiments_tried == 1
    assert sorted(harness.calls["HOLDOUT"]) == [2, exp.candidate_version]
    assert exp.holdout_results["look"] == 1 and exp.dev_results["protocol"] == X.PROTOCOL
    rewrite = db.get(StrategyProposal, exp.rewrite_proposal_id)
    assert (rewrite.change_type, rewrite.status) == ("STRATEGY_REWRITE", "PENDING")
    assert "1 experiment(s) tried" in rewrite.limitations
    assert db.get(StrategyProposal, harness.prop.id).status == "VALIDATED"
    # the bot keeps trading the same strategy: nothing was activated
    active = db.query(StrategyConfig).filter_by(is_active=True).all()
    assert [c.version for c in active] == [2]
    assert db.query(SystemEvent).filter_by(event_type="strategy_rewrite_proposed").count() == 1
    # owner approval records the decision and still activates nothing
    assert LE.approve_proposal(rewrite.id)["status"] == "APPROVED"
    db.expire_all()
    assert [c.version for c in db.query(StrategyConfig).filter_by(is_active=True)] == [2]


def test_rejected_in_development_never_touches_holdout(db, harness):
    harness.setup(res(r=-0.05))
    [r] = X.run_pending_experiments()["results"]
    assert r["verdict"] == "REJECTED" and harness.calls["HOLDOUT"] == []
    db.expire_all()
    assert db.get(StrategyProposal, harness.prop.id).status == "DISCARDED"
    assert db.query(StrategyProposal).filter_by(change_type="STRATEGY_REWRITE").count() == 0


def test_multiple_testing_and_holdout_ledger(db, harness):
    """Each experiment tightens alpha; each holdout look is counted."""
    harness.setup(res(), hold=GOOD_HOLD)
    X.run_pending_experiments()
    _proposal(db, "Test minimum volume ratio filter", "AUTO_APPROVED",
              X.spec_for_title("Test minimum volume ratio filter"))
    X.run_pending_experiments()
    db.expire_all()
    first, second = db.query(StrategyExperiment).order_by(StrategyExperiment.id).all()
    assert (first.experiments_tried, second.experiments_tried) == (1, 2)
    assert second.dev_results["alpha"] == pytest.approx(0.025)
    assert second.holdout_results["look"] == 2
    assert second.holdout_results["alpha"] == pytest.approx(0.025)
    # baseline evaluated once per period (cache keyed on version, periods, costs)
    assert harness.calls["DEV"].count(2) == 1 and harness.calls["HOLDOUT"].count(2) == 1


def test_baseline_cache_invalidated_when_costs_change(db, harness, monkeypatch):
    harness.setup(res(r=-0.05))
    X.run_pending_experiments()
    _proposal(db, "Test minimum volume ratio filter", "AUTO_APPROVED",
              X.spec_for_title("Test minimum volume ratio filter"))
    monkeypatch.setattr(X, "cost_fingerprint", lambda db_: "changed")
    X.run_pending_experiments()
    assert harness.calls["DEV"].count(2) == 2


def test_failure_is_recorded_and_retried(db, harness, monkeypatch):
    def boom(*a):
        raise RuntimeError("no data")
    monkeypatch.setattr(X, "evaluate_period", boom)
    [r] = X.run_pending_experiments()["results"]
    assert "no data" in r["error"]
    db.expire_all()
    exp = db.query(StrategyExperiment).one()
    assert exp.status == "FAILED" and "no data" in exp.error_message
    assert db.get(StrategyProposal, harness.prop.id).status == "AUTO_APPROVED"
    harness.setup(res(r=-0.05))
    [r] = X.run_pending_experiments()["results"]           # retried: a failed run does not block
    assert r["verdict"] == "REJECTED"


def test_max_experiments_per_run(db, harness):
    harness.setup(res(r=-0.05))
    for t in ("Raise minimum signal score threshold", "Test minimum volume ratio filter"):
        _proposal(db, t, "AUTO_APPROVED", X.spec_for_title(t))
    _proposal(db, "dup", "AUTO_APPROVED", X.spec_for_title("Test minimum volume ratio filter"))
    out = X.run_pending_experiments()
    assert out["ran"] == X.MAX_EXPERIMENTS_PER_RUN == 3
    db.expire_all()
    # the duplicate volume spec is mapped to the same experiment, nothing extra queued
    assert db.query(StrategyExperiment).filter_by(status="QUEUED").count() == 0


def test_spec_tested_once_whatever_the_baseline(db, harness):
    """A new owner version must not give an old hypothesis another holdout chance."""
    harness.setup(res(r=-0.05))
    X.run_pending_experiments()
    db.query(StrategyConfig).filter_by(version=2).update({"is_active": False})
    make_config(db, version=9)
    title = "Experiment: reduce cost per unit of risk"
    p = _proposal(db, title + " again", "AUTO_APPROVED", X.spec_for_title(title))
    assert X.queue_from_proposals(db) == []
    db.refresh(p)
    assert p.status == "DISCARDED" and "already run" in p.review_note


def test_volume_finding_is_not_mapped_to_a_mismatched_spec():
    assert X.spec_for_title("Experiment: minimum volume filter") is None


def test_preregistered_hypotheses_are_queued_once(db, monkeypatch):
    make_config(db, version=2)
    queued = X.queue_preregistered(db)
    assert len(queued) == len(X.PREREGISTERED) == 6
    assert all(e.proposal_id is None and e.reasons[0]["hypothesis"].startswith("H") for e in queued)
    assert X.queue_preregistered(db) == []
    for h in X.PREREGISTERED:                        # every one is a valid, bounded spec
        X.normalize_spec(h["spec"])
        assert len(h["rationale"]) > 30


def test_data_periods_requires_history(db):
    from tests.conftest import make_candles
    for sym in ("BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"):
        make_candles(db, sym, "1h", [100.0] * 30)
    with pytest.raises(RuntimeError, match="development period shorter"):
        X.data_periods(db)


# ── API and scheduler ────────────────────────────────────


def test_api_lists_experiments_and_policy(db, harness):
    harness.setup(res(r=-0.05))
    X.run_pending_experiments()
    body = TestClient(app).get("/api/learning/experiments").json()
    assert body["policy"]["min_dev_trades"] == 100 and body["experiments_tried"] == 1
    assert body["policy"]["holdout_start"].startswith("2026-07-01")
    [e] = body["experiments"]
    assert e["verdict"] == "REJECTED" and e["description"].startswith("stop_atr_multiplier=2.5")
    props = TestClient(app).get("/api/learning/proposals").json()["proposals"]
    assert props[0]["experiment_spec"] is not None


def test_scheduler_runs_experiments_weekly_with_catch_up(db):
    from app.scheduler import data_scheduler as S
    job = next(j for j in S.CRON_JOBS if j[0] == "experiments")
    assert job[1] == "run_experiments"
    assert "experiments" in S.last_run_times()
