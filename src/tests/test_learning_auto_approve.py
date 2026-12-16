"""Tests for proposal generation and auto-approval in the learning engine.

Run from src/:  python -m pytest tests

Uses in-memory SQLite; never connects to the configured database.
"""

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.learning.learning_engine as le
from app.database.models import LearningInsight, LearningRun, StrategyProposal
from app.learning.performance_analyzer import _calc_metrics

TABLES = [m.__table__ for m in (StrategyProposal, LearningInsight, LearningRun)]

# Metrics sitting exactly on the auto-approve limits
PASSING = {
    "total_trades": 50,
    "win_rate": 55.0,
    "expectancy_r": 0.1,
    "profit_factor": 1.5,
    "total_net_pnl": 1,
    "total_fees": 1,
    "avg_hold_hours": 1,
    "max_consecutive_losses": 1,
}


@pytest.fixture(autouse=True)
def db(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    StrategyProposal.metadata.create_all(engine, tables=TABLES)
    factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    monkeypatch.setattr(le, "SessionLocal", factory)
    session = factory()
    yield session
    session.close()
    engine.dispose()


def make_proposal(**overrides):
    fields = {
        "run_id": 1,
        "title": "t",
        "description": "d",
        "rationale": "r",
        "change_type": "FILTER",
        "sample_size": 30,
        "proposed_change": "Add filter",
    }
    return StrategyProposal(**{**fields, **overrides})


def add_insight(db, category, value, run_id=1):
    db.add(
        LearningInsight(
            run_id=run_id,
            category=category,
            title="t",
            description="d",
            evidence="e",
            sample_size=30,
            confidence="HIGH",
            metric_value=value,
            market_regime="BEAR",
        )
    )
    db.commit()


def generate(db, run_id=1, **overrides):
    result = le._generate_proposals(db, run_id, {"overall": {**PASSING, **overrides}})
    db.commit()
    return result


def test_auto_approves_at_exact_limits():
    assert le._can_auto_approve(make_proposal(), PASSING)[0]


@pytest.mark.parametrize(
    "overrides",
    [{"total_trades": 49}, {"win_rate": 54.99}, {"expectancy_r": 0}, {"expectancy_r": -1}],
)
def test_weak_performance_blocks_auto_approve(overrides):
    assert not le._can_auto_approve(make_proposal(), {**PASSING, **overrides})[0]


@pytest.mark.parametrize(
    "overrides",
    [
        {"sample_size": 29},
        {"change_type": "PARAMETER"},
        {"change_type": "WEIGHT"},
        {"change_type": "NEW_RULE"},
        {"proposed_change": "Use WIDER STOP"},
    ],
)
def test_unsafe_proposal_blocks_auto_approve(overrides):
    assert not le._can_auto_approve(make_proposal(**overrides), PASSING)[0]


@pytest.mark.parametrize(
    "category, value, status, reviewer",
    [
        ("VOLUME", 0.5, "TESTING", "AUTO"),
        ("ENTRY_QUALITY", 0.5, "TESTING", "AUTO"),
        ("REGIME", -0.5, "PENDING", None),
    ],
)
def test_generated_proposal_status(db, category, value, status, reviewer):
    add_insight(db, category, value)
    [proposal] = generate(db)
    assert (proposal.status, proposal.reviewed_by) == (status, reviewer)


def test_auto_and_manual_approval_give_same_status(db):
    add_insight(db, "VOLUME", 0.5)
    [auto] = generate(db)
    manual = make_proposal()
    db.add(manual)
    db.commit()
    assert auto.status == le.approve_proposal(manual.id)["status"]


@pytest.mark.parametrize("status", ["PENDING", "APPROVED", "TESTING"])
def test_open_proposal_is_not_duplicated(db, status):
    add_insight(db, "VOLUME", 0.5, run_id=1)
    [first] = generate(db, run_id=1)
    first.status = status
    db.commit()

    add_insight(db, "VOLUME", 0.5, run_id=2)
    assert generate(db, run_id=2) == []
    assert db.query(StrategyProposal).count() == 1


@pytest.mark.parametrize("status", ["REJECTED", "DISCARDED", "PROMOTED"])
def test_closed_proposal_can_be_raised_again(db, status):
    add_insight(db, "VOLUME", 0.5, run_id=1)
    [first] = generate(db, run_id=1)
    first.status = status
    db.commit()

    add_insight(db, "VOLUME", 0.5, run_id=2)
    assert len(generate(db, run_id=2)) == 1


def test_daily_run_completes_with_no_closed_trades(monkeypatch):
    monkeypatch.setattr(le, "process_all_pending_outcomes", lambda: None)
    monkeypatch.setattr(
        le, "analyze_performance", lambda _population: {"overall": _calc_metrics([])}
    )
    monkeypatch.setattr(le, "detect_patterns", lambda *_: [])

    result = le.run_daily_learning()
    assert result["status"] == "COMPLETED", result
    assert result["proposals"] == 0


def test_daily_run_reports_auto_and_pending(db, monkeypatch):
    def fake_detect(run_id, _population):
        add_insight(db, "VOLUME", 0.5, run_id)
        add_insight(db, "REGIME", -0.5, run_id)
        return []

    monkeypatch.setattr(le, "process_all_pending_outcomes", lambda: None)
    monkeypatch.setattr(le, "analyze_performance", lambda _population: {"overall": PASSING})
    monkeypatch.setattr(le, "detect_patterns", fake_detect)

    first = le.run_daily_learning()
    assert first["status"] == "COMPLETED"
    assert "Auto-approved (1)" in first["report"]
    assert "Pending manual review (1)" in first["report"]

    second = le.run_daily_learning()
    assert second["status"] == "COMPLETED"
    assert second["proposals"] == 0
