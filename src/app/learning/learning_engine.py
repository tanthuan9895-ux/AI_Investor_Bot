"""
Learning engine orchestrator — runs daily/weekly/monthly analysis.

Flow:
1. Process pending outcomes
2. Run performance analysis
3. Detect patterns
4. Generate strategy proposals (if evidence warrants)
5. Store learning run record

The engine CANNOT:
- Modify the active strategy
- Execute orders
- Auto-approve proposals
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
from app.learning.outcome_collector import process_all_pending_outcomes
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
            run.max_drawdown_pct = 0  # TODO: calc from portfolio history

            # Step 3: Pattern detection
            pattern_results = detect_patterns(run.id, "EXECUTED")
            run.insights_generated = len(pattern_results)

            # Step 4: Generate proposals if evidence warrants
            proposals = []
            if overall["total_trades"] >= MIN_TRADES_FOR_PROPOSAL:
                proposals = _generate_proposals(db, run.id, perf)
            run.proposals_generated = len(proposals)

            # Step 5: Build report summary
            report = _build_report(run_type, overall, perf, pattern_results, proposals)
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
                "insights": len(pattern_results),
                "proposals": len(proposals),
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
            db.add(proposal)
            proposals.append(proposal)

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
            db.add(proposal)
            proposals.append(proposal)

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
            db.add(proposal)
            proposals.append(proposal)

    return proposals


def _build_report(
    run_type: str,
    overall: dict,
    perf: dict,
    patterns: list,
    proposals: list,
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

        proposal.status = "TESTING"
        proposal.reviewed_by = reviewed_by
        proposal.review_note = note
        proposal.reviewed_at = datetime.now(timezone.utc)
        db.commit()

        return {"status": "TESTING", "proposal_id": proposal_id}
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
