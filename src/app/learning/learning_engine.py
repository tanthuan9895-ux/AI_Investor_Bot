"""
Learning engine orchestrator — runs daily/weekly/monthly analysis.

Flow:
1. Process pending outcomes
2. Run performance analysis
3. Detect patterns
4. Cost analysis (Step 5): costs by symbol, slippage conditions, volume, order size,
   conservative profitability, gross consumed by costs
5. Generate strategy experiment proposals (if evidence warrants) — each with evidence,
   sample size, period, symbols, limitations, confidence and a validation experiment
6. Store learning run record

Proposals with a machine-runnable experiment spec (app.learning.experiments) are
AUTO_APPROVED for backtest experiments only (owner decision, 2026-12-21); all others stay
PENDING for the owner.

The engine CANNOT:
- Modify the active strategy (a validated experiment only produces a STRATEGY_REWRITE
  proposal that the owner decides on)
- Execute orders
"""

from datetime import datetime, timezone

import structlog
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import (
    LearningInsight,
    LearningRun,
    StrategyProposal,
    TradeOutcome,
)
from app.learning import experiments as X
from app.learning.cost_analysis import run_cost_analysis
from app.learning.outcome_collector import process_all_pending_outcomes
from app.metrics import portfolio_max_drawdown_pct
from app.learning.pattern_detector import detect_patterns
from app.learning.performance_analyzer import analyze_performance, compare_populations

logger = structlog.get_logger()

MIN_TRADES_FOR_PROPOSAL = 20  # Don't propose changes with fewer trades


def run_daily_learning() -> dict:
    """
    Daily learning run at 01:00 Asia/Ho_Chi_Minh.
    Does NOT mean daily strategy changes.
    """
    return _run_learning("DAILY")


def run_weekly_learning() -> dict:
    """Weekly regime review — deeper analysis."""
    return _run_learning("WEEKLY")


def run_monthly_learning() -> dict:
    """Monthly strategy review — comprehensive analysis."""
    return _run_learning("MONTHLY")


def _run_learning(run_type: str) -> dict:
    """Execute a learning run of the given type."""
    db = SessionLocal()
    try:
        # Create run record
        run = LearningRun(
            run_type=run_type,
            run_date=datetime.now(timezone.utc),
            status="RUNNING",
        )
        db.add(run)
        db.commit()
        db.refresh(run)

        logger.info("Learning run started", run_id=run.id, run_type=run_type)

        try:
            # Step 1: Process pending outcomes
            process_all_pending_outcomes()

            # Step 2: Performance analysis
            perf = analyze_performance("EXECUTED")
            overall = perf["overall"]

            run.total_closed_trades = overall["total_trades"]
            run.win_rate = overall["win_rate"]
            run.profit_factor = overall["profit_factor"]
            run.expectancy_r = overall["expectancy_r"]
            run.net_pnl = overall["total_net_pnl"]
            run.max_drawdown_pct = portfolio_max_drawdown_pct(db)

            # Step 3: Pattern detection
            pattern_results = detect_patterns(run.id, "EXECUTED")
            run.insights_generated = len(pattern_results)

            # Step 4: Cost analysis (read-only)
            cost = run_cost_analysis(db)
            cost_insights = _store_cost_findings(db, run.id, cost)
            run.insights_generated += len(cost_insights)

            # Step 5: Generate proposals if evidence warrants (never applied automatically)
            proposals = []
            if overall["total_trades"] >= MIN_TRADES_FOR_PROPOSAL:
                proposals = _generate_proposals(db, run.id, perf)
            proposals += _cost_proposals(db, run.id, cost, cost_insights)
            run.proposals_generated = len(proposals)

            # Step 6: Build report summary
            report = _build_report(run_type, overall, perf, pattern_results, proposals, cost)
            run.report_summary = report

            run.status = "COMPLETED"
            run.completed_at = datetime.now(timezone.utc)
            db.commit()

            logger.info(
                "Learning run completed",
                run_id=run.id,
                trades=overall["total_trades"],
                insights=len(pattern_results),
                proposals=len(proposals),
            )

            return {
                "run_id": run.id,
                "run_type": run_type,
                "status": "COMPLETED",
                "metrics": overall,
                "insights": run.insights_generated,
                "proposals": len(proposals),
                "cost_analysis": cost,
                "report": report,
            }

        except Exception as e:
            run.status = "FAILED"
            run.error_message = str(e)
            run.completed_at = datetime.now(timezone.utc)
            db.commit()
            logger.error("Learning run failed", run_id=run.id, error=str(e))
            return {"run_id": run.id, "status": "FAILED", "error": str(e)}

    finally:
        db.close()


def _generate_proposals(db: Session, run_id: int, perf: dict) -> list[StrategyProposal]:
    """
    Generate strategy experiment proposals based on evidence.
    Proposals CANNOT modify the active strategy — user must approve.
    """
    proposals = []
    overall = perf["overall"]

    # Check insights for actionable patterns
    insights = db.query(LearningInsight).filter_by(run_id=run_id).all()

    for insight in insights:
        if insight.sample_size < MIN_TRADES_FOR_PROPOSAL:
            continue

        if insight.category == "VOLUME" and insight.metric_value and insight.metric_value > 0.3:
            proposal = StrategyProposal(
                run_id=run_id,
                title="Test minimum volume ratio filter",
                description=(
                    "High-volume-score trades show meaningfully better expectancy than "
                    "low-volume-score trades. Consider testing a minimum volume ratio filter."
                ),
                rationale=insight.evidence,
                change_type="FILTER",
                proposed_change="Add minimum volume_ratio >= 1.0 filter to signal generation",
                supporting_insights=str(insight.id),
                sample_size=insight.sample_size,
            )
            _complete_and_add(db, proposal, insight, proposals)

        if insight.category == "ENTRY_QUALITY" and insight.metric_value and insight.metric_value > 0.2:
            proposal = StrategyProposal(
                run_id=run_id,
                title="Raise minimum signal score threshold",
                description=(
                    "Higher-scored signals show significantly better outcomes. "
                    "Consider raising the TRADE_PROPOSAL threshold."
                ),
                rationale=insight.evidence,
                change_type="THRESHOLD",
                proposed_change="Raise watchlist_below threshold from 60 to 65",
                supporting_insights=str(insight.id),
                sample_size=insight.sample_size,
            )
            _complete_and_add(db, proposal, insight, proposals)

        if insight.category == "REGIME" and insight.metric_value and insight.metric_value < -0.2:
            proposal = StrategyProposal(
                run_id=run_id,
                title=f"Reduce exposure in {insight.market_regime}",
                description=(
                    f"Performance in {insight.market_regime} shows negative expectancy. "
                    "Consider reducing position size or pausing in this regime."
                ),
                rationale=insight.evidence,
                change_type="PARAMETER",
                proposed_change=f"Reduce risk_per_trade to 0.25% in {insight.market_regime}",
                supporting_insights=str(insight.id),
                sample_size=insight.sample_size,
            )
            _complete_and_add(db, proposal, insight, proposals)

    return proposals


PATTERN_VALIDATION = {
    "FILTER": "Implement the filter in a NEW candidate strategy version; backtest + rolling "
              "walk-forward on all 4 symbols under NORMAL and CONSERVATIVE costs; accept only if "
              "pooled OOS expectancy after costs improves with >= 100 OOS trades.",
    "THRESHOLD": "Candidate version with the new threshold; compare walk-forward OOS expectancy "
                 "after CONSERVATIVE costs against the active version (>= 100 OOS trades). "
                 "Thresholds are never lowered automatically.",
    "PARAMETER": "Candidate version with the parameter change; walk-forward OOS comparison after "
                 "CONSERVATIVE costs, then >= 30 days of shadow paper trading before any review.",
}


def _open_duplicate(db: Session, title: str) -> bool:
    """An open proposal with this title, or a runnable one already tested on this baseline."""
    if db.query(StrategyProposal).filter(
            StrategyProposal.title == title,
            StrategyProposal.status.in_(("PENDING", "AUTO_APPROVED", "TESTING"))).first():
        return True
    spec = X.spec_for_title(title)
    baseline = X.active_baseline(db)
    return bool(spec and baseline and X.already_tested(db, spec, baseline.version))


def _auto_approve_if_runnable(proposal: StrategyProposal) -> None:
    """Runnable experiments are approved for backtesting only (owner decision)."""
    spec = X.spec_for_title(proposal.title)
    if spec is None:
        return
    proposal.experiment_spec = spec
    proposal.status = "AUTO_APPROVED"
    proposal.reviewed_by = X.AUTO_REVIEWER
    proposal.review_note = X.AUTO_NOTE
    proposal.reviewed_at = datetime.now(timezone.utc)


def _outcome_period(db: Session):
    from sqlalchemy import func
    return db.query(func.min(TradeOutcome.created_at), func.max(TradeOutcome.created_at)).one()


def _complete_and_add(db: Session, proposal: StrategyProposal, insight: LearningInsight,
                      proposals: list) -> None:
    """Pattern-based proposals get the same mandatory fields as cost proposals."""
    if _open_duplicate(db, proposal.title):
        return
    start, end = _outcome_period(db)
    proposal.evidence = {"insight_id": insight.id, "metric_name": insight.metric_name,
                         "metric_value": insight.metric_value, "evidence": insight.evidence}
    proposal.symbols = insight.symbol or "ALL"
    proposal.period_start, proposal.period_end = start, end
    proposal.confidence = insight.confidence
    proposal.limitations = ("Paper-trade sample; confidence reflects sample size, not a "
                            "significance test. Mixed market regimes and strategy versions may "
                            "be pooled.")
    proposal.validation_experiment = PATTERN_VALIDATION.get(proposal.change_type,
                                                            PATTERN_VALIDATION["PARAMETER"])
    _auto_approve_if_runnable(proposal)
    db.add(proposal)
    proposals.append(proposal)


def _parse_dt(v):
    return datetime.fromisoformat(v) if v else None


def _store_cost_findings(db: Session, run_id: int, cost: dict) -> dict:
    """Persist each cost finding as a LearningInsight (category COST). Returns key -> insight."""
    out = {}
    for f in cost["findings"]:
        ins = LearningInsight(
            run_id=run_id, category="COST", title=f["title"],
            description=f["answer"],
            evidence=f"status={f['status']}; sources={f['data_provenance']}",
            symbol=f["symbols"][0] if len(f["symbols"]) == 1 else None,
            sample_size=f["sample_size"], confidence=f["confidence"],
            metric_name=f["key"].lower(), details=f,
            period_start=_parse_dt(f["period"]["start"]), period_end=_parse_dt(f["period"]["end"]),
            limitations="\n".join(f["limitations"]) or None,
        )
        db.add(ins)
        out[f["key"]] = ins
    db.commit()
    return out


def _cost_proposals(db: Session, run_id: int, cost: dict, insights: dict) -> list[StrategyProposal]:
    proposals = []
    for r in cost["recommendations"]:
        if r["sample_size"] < MIN_TRADES_FOR_PROPOSAL or _open_duplicate(db, r["title"]):
            continue
        ins = insights.get(r["finding_key"])
        p = StrategyProposal(
            run_id=run_id, title=r["title"], description=r["description"],
            rationale=r["evidence"]["answer"], change_type=r["change_type"],
            proposed_change=r["proposed_change"],
            supporting_insights=str(ins.id) if ins is not None else None,
            sample_size=r["sample_size"], evidence=r["evidence"],
            symbols=",".join(r["symbols"]) or "ALL",
            period_start=_parse_dt(r["period"]["start"]), period_end=_parse_dt(r["period"]["end"]),
            limitations="\n".join(r["limitations"]), confidence=r["confidence"],
            validation_experiment=r["validation_experiment"], status="PENDING",
        )
        _auto_approve_if_runnable(p)
        db.add(p)
        proposals.append(p)
    db.commit()
    return proposals


def _build_report(
    run_type: str,
    overall: dict,
    perf: dict,
    patterns: list,
    proposals: list,
    cost: dict | None = None,
) -> str:
    """Build a human-readable learning report."""
    lines = [
        f"{'=' * 50}",
        f"  {run_type} Learning Report",
        f"  {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
        f"{'=' * 50}",
        "",
        "OVERALL PERFORMANCE (Executed Trades)",
        f"  Closed trades:    {overall['total_trades']}",
        f"  Win rate:         {overall['win_rate']}%",
        f"  Profit factor:    {overall['profit_factor']}",
        f"  Expectancy:       {overall['expectancy_r']}R",
        f"  Net PnL:          {overall['total_net_pnl']} USDT",
        f"  Total fees:       {overall['total_fees']} USDT",
        f"  Avg hold time:    {overall['avg_hold_hours']}h",
        f"  Max consec loss:  {overall['max_consecutive_losses']}",
        "",
    ]

    # By symbol
    if perf.get("by_symbol"):
        lines.append("BY SYMBOL")
        for sym, m in perf["by_symbol"].items():
            lines.append(f"  {sym}: {m['total_trades']} trades, {m['win_rate']}% WR, {m['expectancy_r']}R")
        lines.append("")

    # By regime
    if perf.get("by_regime"):
        lines.append("BY MARKET REGIME")
        for reg, m in perf["by_regime"].items():
            lines.append(f"  {reg}: {m['total_trades']} trades, {m['win_rate']}% WR, {m['expectancy_r']}R")
        lines.append("")

    # Patterns
    if patterns:
        lines.append(f"PATTERNS DETECTED: {len(patterns)}")
        for p in patterns[:5]:
            lines.append(f"  - {p.get('title', 'Unknown')}")
        lines.append("")

    # Cost analysis
    if cost:
        lines.append("COST ANALYSIS (read-only)")
        for f in cost["findings"]:
            lines.append(f"  [{f['confidence']}] {f['title']} (n={f['sample_size']}, {f['status']})")
            lines.append(f"      {f['answer']}")
        lines.append("")

    # Proposals
    if proposals:
        lines.append(f"STRATEGY PROPOSALS: {len(proposals)} (require user approval)")
        for p in proposals[:3]:
            lines.append(f"  - {p.title if hasattr(p, 'title') else p}")
        lines.append("")
    else:
        lines.append("No strategy proposals (insufficient evidence or sample size)")
        lines.append("")

    lines.append("NOTE: These are observations, not recommendations.")
    lines.append("Strategy changes require out-of-sample validation and user approval.")

    return "\n".join(lines)


# ── Proposal management ──────────────────────────────────


def approve_proposal(proposal_id: int, reviewed_by: str = "user", note: str | None = None) -> dict:
    """Approve a strategy proposal for shadow testing."""
    db = SessionLocal()
    try:
        proposal = db.query(StrategyProposal).filter_by(id=proposal_id).first()
        if not proposal:
            return {"error": "Proposal not found"}
        if proposal.status != "PENDING":
            return {"error": f"Proposal already {proposal.status}"}

        # A STRATEGY_REWRITE approval records the owner's decision; creating and
        # activating a new owner version is a separate, deliberate step.
        proposal.status = "APPROVED" if proposal.change_type == "STRATEGY_REWRITE" else "TESTING"
        proposal.reviewed_by = reviewed_by
        proposal.review_note = note
        proposal.reviewed_at = datetime.now(timezone.utc)
        db.commit()

        return {"status": proposal.status, "proposal_id": proposal_id}
    finally:
        db.close()


def reject_proposal(proposal_id: int, reviewed_by: str = "user", note: str | None = None) -> dict:
    """Reject a strategy proposal."""
    db = SessionLocal()
    try:
        proposal = db.query(StrategyProposal).filter_by(id=proposal_id).first()
        if not proposal:
            return {"error": "Proposal not found"}

        proposal.status = "REJECTED"
        proposal.reviewed_by = reviewed_by
        proposal.review_note = note
        proposal.reviewed_at = datetime.now(timezone.utc)
        db.commit()

        return {"status": "REJECTED", "proposal_id": proposal_id}
    finally:
        db.close()
