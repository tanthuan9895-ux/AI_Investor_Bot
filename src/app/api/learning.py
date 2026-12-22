"""Learning Engine API endpoints — reports, insights, proposals, replay."""

import asyncio

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.database.models import (
    LearningInsight,
    LearningRun,
    StrategyExperiment,
    StrategyProposal,
    TradeOutcome,
)
from app.learning import experiments as X
from app.learning.cost_analysis import run_cost_analysis
from app.learning.decision_replay import list_replayable_signals, replay_signal
from app.learning.learning_engine import (
    approve_proposal,
    reject_proposal,
    run_daily_learning,
    run_monthly_learning,
    run_weekly_learning,
)
from app.learning.performance_analyzer import analyze_performance, compare_populations

router = APIRouter(prefix="/api/learning", tags=["learning"])


def _iso(d):
    return d.isoformat() if d else None


# ── Schemas ──────────────────────────────────────────────


class ProposalReviewRequest(BaseModel):
    reviewed_by: str = "user"
    note: str | None = None


# ── Cost analysis (Step 5, read-only) ────────────────────


@router.get("/cost-analysis")
def get_cost_analysis(
    snapshot_days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
):
    """Six cost findings + candidate experiments, computed on demand. Changes nothing."""
    return run_cost_analysis(db, snapshot_days=snapshot_days)


# ── Learning Runs ────────────────────────────────────────


@router.post("/run/daily")
def trigger_daily():
    """Trigger a daily learning run."""
    return run_daily_learning()


@router.post("/run/weekly")
def trigger_weekly():
    """Trigger a weekly learning run."""
    return run_weekly_learning()


@router.post("/run/monthly")
def trigger_monthly():
    """Trigger a monthly learning run."""
    return run_monthly_learning()


def _run_ratios(r: LearningRun) -> dict:
    """Ratios of a run; null when it had no closed trades (the stored 0.0 means "no data")."""
    has = bool(r.total_closed_trades)
    return {"win_rate": r.win_rate if has else None,
            "profit_factor": r.profit_factor if has else None,
            "expectancy_r": r.expectancy_r if has else None}


@router.get("/runs")
def list_runs(
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
):
    """List learning run history."""
    runs = (
        db.query(LearningRun)
        .order_by(LearningRun.started_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "runs": [
            {
                "id": r.id,
                "run_type": r.run_type,
                "status": r.status,
                "total_trades": r.total_closed_trades,
                **_run_ratios(r),
                "net_pnl": r.net_pnl,
                "insights_generated": r.insights_generated,
                "proposals_generated": r.proposals_generated,
                "started_at": r.started_at.isoformat(),
                "completed_at": r.completed_at.isoformat() if r.completed_at else None,
            }
            for r in runs
        ]
    }


@router.get("/runs/{run_id}")
def get_run(run_id: int, db: Session = Depends(get_db)):
    """Get a specific learning run with its report."""
    run = db.query(LearningRun).filter_by(id=run_id).first()
    if not run:
        raise HTTPException(404, "Run not found")
    return {
        "id": run.id,
        "run_type": run.run_type,
        "status": run.status,
        "total_trades": run.total_closed_trades,
        **_run_ratios(run),
        "net_pnl": run.net_pnl,
        "insights_generated": run.insights_generated,
        "proposals_generated": run.proposals_generated,
        "report_summary": run.report_summary,
        "error_message": run.error_message,
        "started_at": run.started_at.isoformat(),
        "completed_at": run.completed_at.isoformat() if run.completed_at else None,
    }


# ── Performance ──────────────────────────────────────────


@router.get("/performance")
def get_performance(
    population: str = Query(default="EXECUTED"),
    symbol: str | None = None,
):
    """Get performance analysis for a population."""
    return analyze_performance(population=population, symbol=symbol)


@router.get("/performance/compare")
def get_population_comparison():
    """Compare EXECUTED vs WATCHLIST vs REJECTED outcomes."""
    return compare_populations()


# ── Insights ─────────────────────────────────────────────


@router.get("/insights")
def list_insights(
    run_id: int | None = None,
    category: str | None = None,
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
):
    """List learning insights with optional filters."""
    query = db.query(LearningInsight).order_by(LearningInsight.created_at.desc())
    if run_id:
        query = query.filter_by(run_id=run_id)
    if category:
        query = query.filter_by(category=category.upper())
    insights = query.limit(limit).all()

    return {
        "insights": [
            {
                "id": i.id,
                "run_id": i.run_id,
                "category": i.category,
                "title": i.title,
                "description": i.description,
                "evidence": i.evidence,
                "symbol": i.symbol,
                "market_regime": i.market_regime,
                "sample_size": i.sample_size,
                "confidence": i.confidence,
                "metric_name": i.metric_name,
                "metric_value": i.metric_value,
                "details": i.details,
                "period_start": _iso(i.period_start),
                "period_end": _iso(i.period_end),
                "limitations": i.limitations,
                "created_at": i.created_at.isoformat(),
            }
            for i in insights
        ]
    }


# ── Strategy Proposals ───────────────────────────────────


@router.get("/proposals")
def list_proposals(
    status: str | None = None,
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
):
    """List strategy proposals."""
    query = db.query(StrategyProposal).order_by(StrategyProposal.created_at.desc())
    if status:
        query = query.filter_by(status=status.upper())
    proposals = query.limit(limit).all()

    return {
        "proposals": [
            {
                "id": p.id,
                "run_id": p.run_id,
                "title": p.title,
                "description": p.description,
                "rationale": p.rationale,
                "change_type": p.change_type,
                "proposed_change": p.proposed_change,
                "sample_size": p.sample_size,
                "evidence": p.evidence,
                "symbols": p.symbols,
                "period_start": _iso(p.period_start),
                "period_end": _iso(p.period_end),
                "limitations": p.limitations,
                "confidence": p.confidence,
                "validation_experiment": p.validation_experiment,
                "experiment_spec": p.experiment_spec,
                "status": p.status,
                "reviewed_by": p.reviewed_by,
                "review_note": p.review_note,
                "reviewed_at": p.reviewed_at.isoformat() if p.reviewed_at else None,
                "created_at": p.created_at.isoformat(),
            }
            for p in proposals
        ]
    }


@router.post("/proposals/{proposal_id}/approve")
def approve(proposal_id: int, body: ProposalReviewRequest):
    """Approve a strategy proposal for shadow testing."""
    result = approve_proposal(proposal_id, reviewed_by=body.reviewed_by, note=body.note)
    if "error" in result:
        raise HTTPException(400, result["error"])
    return result


@router.post("/proposals/{proposal_id}/reject")
def reject(proposal_id: int, body: ProposalReviewRequest):
    """Reject a strategy proposal."""
    result = reject_proposal(proposal_id, reviewed_by=body.reviewed_by, note=body.note)
    if "error" in result:
        raise HTTPException(400, result["error"])
    return result


# ── Experiments (backtests only; never change the active strategy) ──

_experiment_task: asyncio.Task | None = None


def _without_entries(d: dict) -> dict:
    """Experiment dict without the per-trade `entries` lists (hundreds of KB per experiment).

    The full record, entries included, stays available at /experiments/{id}.
    """
    out = dict(d)
    for key in ("dev_results", "holdout_results"):
        res = out.get(key)
        if not isinstance(res, dict):
            continue
        res = dict(res)
        for side in ("baseline", "candidate"):
            if isinstance(res.get(side), dict) and "entries" in res[side]:
                res[side] = {k: v for k, v in res[side].items() if k != "entries"}
        out[key] = res
    return out


@router.get("/experiments")
def list_experiments(limit: int = Query(default=20, le=100),
                     include_entries: bool = Query(default=False),
                     db: Session = Depends(get_db)):
    rows = (db.query(StrategyExperiment).order_by(StrategyExperiment.id.desc())
            .limit(limit).all())
    return {
        "policy": {
            "protocol": X.PROTOCOL,
            "auto_approval": "runnable experiment proposals are approved for backtesting only",
            "adoption": "a VALIDATED experiment creates a STRATEGY_REWRITE proposal; the owner decides",
            "scenario": X.SCENARIO, "min_dev_trades": X.MIN_DEV_TRADES,
            "min_oos_trades": X.MIN_DEV_TRADES,
            "alpha": X.ALPHA, "block_weeks": X.BLOCK_WEEKS,
            "min_positive_symbols": X.MIN_POSITIVE_SYMBOLS,
            "min_positive_period_share": X.MIN_POSITIVE_PERIOD_SHARE,
            "holdout_start": X.HOLDOUT_START.isoformat(),
            "holdout_min_trades": X.HOLDOUT_MIN_TRADES,
            "holdout_looks": X.holdout_looks(db),
            "max_experiments_per_run": X.MAX_EXPERIMENTS_PER_RUN,
            "allowed_overrides": {k: list(v[1]) for k, v in X.ALLOWED_OVERRIDES.items()},
            "preregistered": X.PREREGISTERED,
        },
        "experiments_tried": X.experiments_tried(db, 2**31 - 1),
        "experiments": [X.experiment_dict(e) if include_entries else _without_entries(X.experiment_dict(e))
                        for e in rows],
    }


@router.get("/experiments/{experiment_id}")
def get_experiment(experiment_id: int, db: Session = Depends(get_db)):
    e = db.get(StrategyExperiment, experiment_id)
    if e is None:
        raise HTTPException(404, "Experiment not found")
    return X.experiment_dict(e)


@router.post("/experiments/run")
async def run_experiments_now():
    """Start queued/auto-approved experiments in a worker thread (returns immediately)."""
    global _experiment_task
    if _experiment_task is not None and not _experiment_task.done():
        raise HTTPException(409, "An experiment run is already in progress")
    _experiment_task = asyncio.create_task(asyncio.to_thread(X.run_pending_experiments))
    return {"status": "STARTED"}


@router.get("/edge-study")
def latest_edge_study(db: Session = Depends(get_db)):
    """Latest baseline-free edge study (signals vs random entries, development period)."""
    row = (db.query(LearningInsight).filter_by(category="EDGE_STUDY")
           .order_by(LearningInsight.id.desc()).first())
    if row is None:
        return {"study": None}
    return {"study": row.details, "created_at": row.created_at.isoformat() if row.created_at else None,
            "summary": row.description}


_edge_task = None


@router.post("/edge-study/run")
async def run_edge_study_now():
    global _edge_task
    if _edge_task is not None and not _edge_task.done():
        raise HTTPException(409, "An edge study is already running")
    from app.learning.edge_study import run_edge_study
    _edge_task = asyncio.create_task(asyncio.to_thread(run_edge_study))
    return {"status": "STARTED"}


# ── Outcomes ─────────────────────────────────────────────


@router.get("/outcomes")
def list_outcomes(
    population: str | None = None,
    symbol: str | None = None,
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
):
    """List trade outcomes."""
    query = db.query(TradeOutcome).order_by(TradeOutcome.created_at.desc())
    if population:
        query = query.filter_by(population=population.upper())
    if symbol:
        query = query.filter_by(symbol=symbol.upper())
    outcomes = query.limit(limit).all()

    return {
        "outcomes": [
            {
                "signal_uid": o.signal_uid,
                "trade_uid": o.trade_uid,
                "symbol": o.symbol,
                "population": o.population,
                "direction": o.direction,
                "is_hypothetical": o.is_hypothetical,
                "entry_price": o.entry_price,
                "exit_price": o.exit_price,
                "exit_reason": o.exit_reason,
                "net_pnl": o.net_pnl,
                "r_multiple": o.r_multiple,
                "market_regime": o.market_regime,
                "hold_duration_hours": o.hold_duration_hours,
                "score_total": o.score_total,
                "created_at": o.created_at.isoformat(),
            }
            for o in outcomes
        ]
    }


# ── Decision Replay ──────────────────────────────────────


@router.get("/replay")
def list_replay_signals(
    symbol: str | None = None,
    limit: int = Query(default=50, le=200),
):
    """List signals available for replay."""
    return {"signals": list_replayable_signals(symbol=symbol, limit=limit)}


@router.get("/replay/{signal_uid}")
def get_replay(signal_uid: str):
    """
    Reconstruct the full decision context for a historical signal.
    Shows everything known at signal time + subsequent outcome (clearly marked as hindsight).
    """
    result = replay_signal(signal_uid)
    if not result:
        raise HTTPException(404, "Signal not found")
    return result
