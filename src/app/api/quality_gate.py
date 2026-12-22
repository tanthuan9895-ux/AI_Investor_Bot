"""Quality Gate API endpoints — backtests, system checks, gate evaluation, forward paper."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.database.models import BacktestRun, QualityGateReport, SystemValidationCheck
from app.quality_gate.backtester import run_backtest, run_walk_forward
from app.quality_gate.forward_monitor import capture_daily_snapshot, get_forward_paper_history
from app.quality_gate.quality_gate import review_gate, run_quality_gate

router = APIRouter(prefix="/api/quality-gate", tags=["quality-gate"])


# ── Schemas ──────────────────────────────────────────────


class BacktestRequest(BaseModel):
    symbol: str = "BTCUSDT"
    strategy_version: int = 1
    start_date: datetime
    end_date: datetime
    data_split: str = "IN_SAMPLE"


class WalkForwardRequest(BaseModel):
    symbol: str = "BTCUSDT"
    strategy_version: int = 1
    start_date: datetime
    end_date: datetime
    train_months: int = 3
    test_months: int = 1


class GateReviewRequest(BaseModel):
    decision: str  # CONTINUE_PAPER / CONSIDER_LIVE / REJECT
    reviewed_by: str = "user"
    note: str | None = None


# ── Backtests ────────────────────────────────────────────


@router.post("/backtest")
def trigger_backtest(req: BacktestRequest):
    """Run a historical backtest."""
    result = run_backtest(
        symbol=req.symbol.upper(),
        strategy_version=req.strategy_version,
        start_date=req.start_date,
        end_date=req.end_date,
        data_split=req.data_split,
    )
    if "error" in result:
        raise HTTPException(400, result["error"])
    return result


@router.post("/walk-forward")
def trigger_walk_forward(req: WalkForwardRequest):
    """Run a walk-forward test with rolling train/test windows."""
    result = run_walk_forward(
        symbol=req.symbol.upper(),
        strategy_version=req.strategy_version,
        total_start=req.start_date,
        total_end=req.end_date,
        train_months=req.train_months,
        test_months=req.test_months,
    )
    if "error" in result:
        raise HTTPException(400, result["error"])
    return result


@router.get("/backtests")
def list_backtests(
    strategy_version: int | None = None,
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
):
    """List backtest runs."""
    query = db.query(BacktestRun).order_by(BacktestRun.started_at.desc())
    if strategy_version:
        query = query.filter_by(strategy_version=strategy_version)
    runs = query.limit(limit).all()

    return {
        "backtests": [
            {
                "id": r.id,
                "strategy_version": r.strategy_version,
                "symbol": r.symbol,
                "status": r.status,
                "data_split": r.data_split,
                "start_date": r.start_date.isoformat(),
                "end_date": r.end_date.isoformat(),
                "total_trades": r.total_trades,
                "win_rate": r.win_rate,
                "profit_factor": r.profit_factor,
                "expectancy_r": r.expectancy_r,
                "net_pnl": r.net_pnl,
                "gross_pnl": r.gross_pnl,
                "total_fees": r.total_fees,
                "total_costs": r.total_costs,
                "net_return_pct": r.net_return_pct,
                "cost_scenario": r.cost_scenario,
                "max_drawdown_pct": r.max_drawdown_pct,
                "intrabar_assumption": r.intrabar_assumption,
                "started_at": r.started_at.isoformat(),
                "completed_at": r.completed_at.isoformat() if r.completed_at else None,
            }
            for r in runs
        ]
    }


# ── Quality Gate ─────────────────────────────────────────


@router.get("/backtests/{backtest_id}/cost-report")
def get_backtest_cost_report(backtest_id: int, db: Session = Depends(get_db)):
    """Per-scenario cost breakdown, sensitivity, break-even and trade log of one run."""
    run = db.get(BacktestRun, backtest_id)
    if run is None:
        raise HTTPException(404, "Backtest not found")
    if run.cost_report is None:
        raise HTTPException(404, "No cost report (run predates the cost engine or failed)")
    return {"backtest_id": run.id, "symbol": run.symbol, "data_split": run.data_split,
            "status": run.status, "cost_report": run.cost_report}


@router.post("/evaluate")
def trigger_gate_evaluation(strategy_version: int | None = None):
    """Run the full Quality Gate evaluation."""
    result = run_quality_gate(strategy_version)
    if "error" in result:
        raise HTTPException(400, result["error"])
    return result


def _criteria(r: QualityGateReport) -> list[dict]:
    """Per-criterion view of a stored report, against the gate's own thresholds.

    Display only: the verdict stays the one `evaluate_trading` stored. Sample criteria are
    checked first (any miss → INCONCLUSIVE), then performance ones (any miss → FAIL); `met` is
    null when the value is unknown.
    """
    from app.quality_gate import quality_gate as qg

    regimes = [x for x in (r.regimes_covered or "").split(",") if x]
    pf = r.profit_factor
    if pf is not None:
        pf_met = pf >= qg.MIN_PROFIT_FACTOR
    elif r.closed_trades and r.net_pnl is not None:
        pf_met = r.net_pnl > 0            # no losing trades: passes when the trades made money
    else:
        pf_met = None

    def row(key, kind, value, op, threshold, met):
        return {"key": key, "kind": kind, "value": value, "operator": op,
                "threshold": threshold, "met": met}

    return [
        row("closed_trades", "sample", r.closed_trades, ">=", qg.MIN_TRADES,
            r.closed_trades >= qg.MIN_TRADES),
        row("regime_count", "sample", len(regimes), ">=", qg.MIN_REGIMES,
            len(regimes) >= qg.MIN_REGIMES),
        row("forward_paper_days", "sample", r.forward_paper_days, ">=", qg.MIN_FORWARD_DAYS,
            r.forward_paper_days >= qg.MIN_FORWARD_DAYS),
        row("profit_factor", "performance", pf, ">=", qg.MIN_PROFIT_FACTOR, pf_met),
        row("max_drawdown_pct", "performance", r.max_drawdown_pct, "<=", qg.MAX_DRAWDOWN_PCT,
            None if r.max_drawdown_pct is None else r.max_drawdown_pct <= qg.MAX_DRAWDOWN_PCT),
        row("expectancy_r", "performance", r.expectancy_r, ">", 0,
            None if r.expectancy_r is None else r.expectancy_r > 0),
    ]


@router.get("/reports")
def list_gate_reports(
    limit: int = Query(default=10, le=50),
    db: Session = Depends(get_db),
):
    """List Quality Gate reports."""
    reports = (
        db.query(QualityGateReport)
        .order_by(QualityGateReport.created_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "reports": [
            {
                "id": r.id,
                "strategy_version": r.strategy_version,
                "overall_status": r.overall_status,
                "system_status": r.system_status,
                "trading_status": r.trading_status,
                "closed_trades": r.closed_trades,
                "profit_factor": r.profit_factor,
                "max_drawdown_pct": r.max_drawdown_pct,
                "expectancy_r": r.expectancy_r,
                "forward_paper_days": r.forward_paper_days,
                "sample_sufficient": r.sample_sufficient,
                "criteria": _criteria(r),
                "review_decision": r.review_decision,
                "reviewed_by": r.reviewed_by,
                "created_at": r.created_at.isoformat(),
                "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            }
            for r in reports
        ]
    }


@router.get("/reports/{gate_id}")
def get_gate_report(gate_id: int, db: Session = Depends(get_db)):
    """Get a specific Quality Gate report with full details."""
    report = db.query(QualityGateReport).filter_by(id=gate_id).first()
    if not report:
        raise HTTPException(404, "Report not found")

    checks = (
        db.query(SystemValidationCheck)
        .filter_by(gate_id=gate_id)
        .order_by(SystemValidationCheck.category)
        .all()
    )

    return {
        "id": report.id,
        "strategy_version": report.strategy_version,
        "overall_status": report.overall_status,
        "system_status": report.system_status,
        "trading_status": report.trading_status,
        "system_checks": [
            {
                "category": c.category,
                "check_name": c.check_name,
                "status": c.status,
                "details": c.details,
            }
            for c in checks
        ],
        "trading_metrics": {
            "closed_trades": report.closed_trades,
            "profit_factor": report.profit_factor,
            "max_drawdown_pct": report.max_drawdown_pct,
            "expectancy_r": report.expectancy_r,
            "net_pnl": report.net_pnl,
            "win_rate": report.win_rate,
            "forward_paper_days": report.forward_paper_days,
            "regimes_covered": report.regimes_covered,
            "sample_sufficient": report.sample_sufficient,
        },
        "criteria": _criteria(report),
        "review": {
            "decision": report.review_decision,
            "reviewed_by": report.reviewed_by,
            "note": report.review_note,
            "reviewed_at": report.reviewed_at.isoformat() if report.reviewed_at else None,
        },
        "report_text": report.report_text,
        "created_at": report.created_at.isoformat(),
    }


@router.post("/reports/{gate_id}/review")
def review_report(gate_id: int, body: GateReviewRequest):
    """
    User reviews a Quality Gate report.
    Decision: CONTINUE_PAPER / CONSIDER_LIVE / REJECT
    """
    result = review_gate(
        gate_id=gate_id,
        decision=body.decision,
        reviewed_by=body.reviewed_by,
        note=body.note,
    )
    if "error" in result:
        raise HTTPException(400, result["error"])
    return result


# ── Forward Paper ────────────────────────────────────────


@router.get("/forward-paper")
def get_forward_paper_status(
    strategy_version: int | None = None,
    limit: int = Query(default=90, le=365),
):
    """Get forward paper trading history (daily snapshots)."""
    return {"snapshots": get_forward_paper_history(strategy_version, limit)}


@router.post("/forward-paper/snapshot")
def trigger_forward_snapshot():
    """Manually trigger a forward paper snapshot."""
    return capture_daily_snapshot()
