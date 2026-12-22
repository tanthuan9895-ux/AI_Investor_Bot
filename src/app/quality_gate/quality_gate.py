"""
Quality Gate evaluator — the final arbiter before any LIVE consideration.

Two independent tracks:
1. System Validation — software correctness, data integrity, controls
2. Trading Performance — expectancy, drawdown, profit factor, sample size

Statuses: PASS / FAIL / INCONCLUSIVE

CRITICAL RULES:
- No automatic transition to LIVE
- No date-based activation
- INCONCLUSIVE if sample/regime coverage is insufficient
- Explicit user approval mandatory after reviewing evidence
"""

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.metrics import portfolio_max_drawdown_pct, profit_factor, profit_factor_meets
from app.database.models import (
    BacktestRun,
    ForwardPaperStatus,
    PaperTrade,
    PortfolioState,
    QualityGateReport,
    Signal,
    StrategyConfig,
    TradeOutcome,
)
from app.quality_gate.system_validator import run_system_validation

logger = structlog.get_logger()

# Provisional thresholds (NOT universal standards or proof of profitability)
MIN_TRADES = 50
TARGET_TRADES = 100
MIN_PROFIT_FACTOR = 1.2
MAX_DRAWDOWN_PCT = 10.0
MIN_FORWARD_DAYS = 90
MIN_REGIMES = 2  # Need at least 2 different regimes


def run_quality_gate(strategy_version: int | None = None) -> dict:
    """
    Run the full Quality Gate evaluation.
    Returns a comprehensive report with PASS/FAIL/INCONCLUSIVE status.
    """
    db = SessionLocal()
    try:
        config = None
        if strategy_version:
            config = db.query(StrategyConfig).filter_by(version=strategy_version).first()
        else:
            config = (
                db.query(StrategyConfig).filter_by(is_active=True)
                .order_by(StrategyConfig.version.desc()).first()
            )

        if not config:
            return {"error": "No strategy config found"}

        sv = config.version

        # Create the report record
        report = QualityGateReport(
            strategy_version=sv,
            overall_status="INCONCLUSIVE",
            system_status="INCONCLUSIVE",
            trading_status="INCONCLUSIVE",
        )
        db.add(report)
        db.commit()
        db.refresh(report)

        # ── Track 1: System Validation ───────────────────
        sys_checks = run_system_validation(report.id)
        total_checks = len(sys_checks)
        passed_checks = sum(1 for c in sys_checks if c["status"] == "PASS")
        failed_checks = sum(1 for c in sys_checks if c["status"] == "FAIL")

        if failed_checks > 0:
            system_status = "FAIL"
        elif total_checks == passed_checks:
            system_status = "PASS"
        else:
            system_status = "INCONCLUSIVE"

        report.system_status = system_status
        report.system_checks_total = total_checks
        report.system_checks_passed = passed_checks
        report.system_checks_failed = failed_checks

        # ── Track 2: Trading Performance ─────────────────
        outcomes = (
            db.query(TradeOutcome)
            .filter_by(population="EXECUTED", strategy_version=sv)
            .all()
        )

        closed_trades = len(outcomes)
        trading_status, trading_details = _evaluate_trading_performance(
            outcomes, db, sv
        )

        report.trading_status = trading_status
        report.closed_trades = closed_trades
        report.profit_factor = trading_details.get("profit_factor")
        report.max_drawdown_pct = trading_details.get("max_drawdown_pct")
        report.expectancy_r = trading_details.get("expectancy_r")
        report.net_pnl = trading_details.get("net_pnl")
        report.win_rate = trading_details.get("win_rate")
        report.forward_paper_days = trading_details.get("forward_days", 0)
        report.regimes_covered = trading_details.get("regimes_str", "")
        report.sample_sufficient = closed_trades >= MIN_TRADES

        # Backtest references
        backtests = (
            db.query(BacktestRun)
            .filter_by(strategy_version=sv, status="COMPLETED")
            .all()
        )
        report.backtest_ids = ",".join(str(b.id) for b in backtests) if backtests else None

        # ── Overall Status ───────────────────────────────
        if system_status == "FAIL" or trading_status == "FAIL":
            overall = "FAIL"
        elif system_status == "PASS" and trading_status == "PASS":
            overall = "PASS"
        else:
            overall = "INCONCLUSIVE"

        report.overall_status = overall
        report.report_text = _build_gate_report(report, sys_checks, trading_details)

        db.commit()

        logger.info(
            "Quality Gate evaluated",
            version=sv,
            overall=overall,
            system=system_status,
            trading=trading_status,
            trades=closed_trades,
        )

        return {
            "gate_id": report.id,
            "strategy_version": sv,
            "overall_status": overall,
            "system_status": system_status,
            "trading_status": trading_status,
            "system_checks": {
                "total": total_checks,
                "passed": passed_checks,
                "failed": failed_checks,
            },
            "trading_metrics": trading_details,
            "report": report.report_text,
        }

    except Exception as e:
        db.rollback()
        logger.error("Quality Gate evaluation failed", error=str(e))
        return {"error": str(e)}
    finally:
        db.close()


def _evaluate_trading_performance(
    outcomes: list[TradeOutcome],
    db: Session,
    strategy_version: int,
) -> tuple[str, dict]:
    """Evaluate trading performance track. Returns (status, details)."""

    closed = len(outcomes)
    details = {
        "closed_trades": closed,
        "min_required": MIN_TRADES,
        "target": TARGET_TRADES,
    }

    if closed == 0:
        details["reason"] = "No closed trades"
        return "INCONCLUSIVE", details

    # Calculate metrics
    wins = [o for o in outcomes if (o.net_pnl or 0) > 0]
    losses = [o for o in outcomes if (o.net_pnl or 0) <= 0]

    gross_profit = sum(o.net_pnl or 0 for o in wins)
    gross_loss = abs(sum(o.net_pnl or 0 for o in losses))

    win_rate = (len(wins) / closed * 100) if closed else 0
    pf = profit_factor(gross_profit, gross_loss)

    r_multiples = [o.r_multiple for o in outcomes if o.r_multiple is not None]
    expectancy = sum(r_multiples) / len(r_multiples) if r_multiples else 0

    net_pnl = sum(o.net_pnl or 0 for o in outcomes)
    total_fees = sum(o.total_fees or 0 for o in outcomes)

    # Maximum drawdown over this version's paper ledger (not the latest snapshot, and not
    # earlier ledgers: a version with ledger_start restarted from its own paper equity)
    from app.strategy.risk_manager import ledger_start
    cfg = db.query(StrategyConfig).filter_by(version=strategy_version).first()
    max_dd = portfolio_max_drawdown_pct(db, since=ledger_start(cfg)) or 0.0

    # Forward paper duration
    earliest_trade = min((o.created_at for o in outcomes), default=datetime.now(timezone.utc))
    forward_days = (datetime.now(timezone.utc) - earliest_trade).days

    # Regime coverage
    regimes = set(o.market_regime for o in outcomes if o.market_regime)
    regime_count = len(regimes)

    details.update({
        "win_rate": round(win_rate, 2),
        "profit_factor": pf,
        "profit_factor_note": None if pf is not None else "undefined: no losing trades",
        "expectancy_r": round(expectancy, 4),
        "net_pnl": round(net_pnl, 2),
        "total_fees": round(total_fees, 2),
        "max_drawdown_pct": round(max_dd, 4),
        "forward_days": forward_days,
        "regimes_seen": list(regimes),
        "regimes_str": ",".join(regimes),
        "regime_count": regime_count,
    })

    # Evaluate against thresholds
    reasons = []

    # Insufficient sample → INCONCLUSIVE
    if closed < MIN_TRADES:
        reasons.append(f"Insufficient trades: {closed} < {MIN_TRADES}")
        details["reason"] = "; ".join(reasons)
        return "INCONCLUSIVE", details

    # Insufficient regime coverage → INCONCLUSIVE
    if regime_count < MIN_REGIMES:
        reasons.append(f"Insufficient regime coverage: {regime_count} < {MIN_REGIMES}")
        details["reason"] = "; ".join(reasons)
        return "INCONCLUSIVE", details

    # Insufficient forward paper time → INCONCLUSIVE
    if forward_days < MIN_FORWARD_DAYS:
        reasons.append(f"Insufficient forward paper time: {forward_days} < {MIN_FORWARD_DAYS} days")
        details["reason"] = "; ".join(reasons)
        return "INCONCLUSIVE", details

    # Check FAIL conditions
    fail_reasons = []
    if not profit_factor_meets(pf, gross_profit, MIN_PROFIT_FACTOR):
        fail_reasons.append(f"Profit factor {pf} < {MIN_PROFIT_FACTOR}")
    if max_dd > MAX_DRAWDOWN_PCT:
        fail_reasons.append(f"Max drawdown {max_dd:.2f}% > {MAX_DRAWDOWN_PCT}%")
    if expectancy <= 0:
        fail_reasons.append(f"Negative expectancy: {expectancy:.4f}R")

    if fail_reasons:
        details["reason"] = "; ".join(fail_reasons)
        return "FAIL", details

    # All criteria met
    details["reason"] = "All provisional criteria met"
    return "PASS", details


def _build_gate_report(
    report: QualityGateReport,
    sys_checks: list[dict],
    trading: dict,
) -> str:
    """Build human-readable Quality Gate report."""
    lines = [
        "=" * 60,
        "  QUALITY GATE REPORT",
        f"  Strategy v{report.strategy_version}",
        f"  {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
        "=" * 60,
        "",
        f"  OVERALL STATUS: {report.overall_status}",
        "",
        "-" * 60,
        "  TRACK 1: SYSTEM VALIDATION",
        f"  Status: {report.system_status}",
        f"  Checks: {report.system_checks_passed}/{report.system_checks_total} passed, "
        f"{report.system_checks_failed} failed",
        "",
    ]

    for check in sys_checks:
        icon = "PASS" if check["status"] == "PASS" else "FAIL" if check["status"] == "FAIL" else "SKIP"
        lines.append(f"    [{icon}] {check['check']}: {check['details']}")

    lines.extend([
        "",
        "-" * 60,
        "  TRACK 2: TRADING PERFORMANCE",
        f"  Status: {report.trading_status}",
        f"  Closed trades:    {trading.get('closed_trades', 0)} "
        f"(min: {MIN_TRADES}, target: {TARGET_TRADES})",
        f"  Win rate:          {trading.get('win_rate', 0)}%",
        f"  Profit factor:     {trading.get('profit_factor', 0)} "
        f"(threshold: >= {MIN_PROFIT_FACTOR})",
        f"  Expectancy:        {trading.get('expectancy_r', 0)}R",
        f"  Net PnL:           {trading.get('net_pnl', 0)} USDT",
        f"  Max drawdown:      {trading.get('max_drawdown_pct', 0)}% "
        f"(threshold: <= {MAX_DRAWDOWN_PCT}%)",
        f"  Forward paper:     {trading.get('forward_days', 0)} days "
        f"(min: {MIN_FORWARD_DAYS})",
        f"  Regimes covered:   {trading.get('regime_count', 0)} "
        f"(min: {MIN_REGIMES})",
        "",
    ])

    if trading.get("reason"):
        lines.append(f"  Assessment: {trading['reason']}")
        lines.append("")

    lines.extend([
        "-" * 60,
        "  IMPORTANT REMINDERS",
        "  - These are PROVISIONAL thresholds, not universal standards",
        "  - PASS does not guarantee future profitability",
        "  - No automatic transition to LIVE is permitted",
        "  - Explicit user approval required after reviewing this report",
        "  - Paper Trading must continue even if LIVE is ever approved",
        "=" * 60,
    ])

    return "\n".join(lines)


def review_gate(
    gate_id: int,
    decision: str,
    reviewed_by: str = "user",
    note: str | None = None,
) -> dict:
    """
    User reviews a Quality Gate report.
    Decision: CONTINUE_PAPER / CONSIDER_LIVE / REJECT
    """
    db = SessionLocal()
    try:
        report = db.query(QualityGateReport).filter_by(id=gate_id).first()
        if not report:
            return {"error": "Gate report not found"}

        valid_decisions = ["CONTINUE_PAPER", "CONSIDER_LIVE", "REJECT"]
        if decision not in valid_decisions:
            return {"error": f"Decision must be one of {valid_decisions}"}

        report.reviewed_by = reviewed_by
        report.review_decision = decision
        report.review_note = note
        report.reviewed_at = datetime.now(timezone.utc)
        db.commit()

        return {
            "gate_id": gate_id,
            "decision": decision,
            "reviewed_by": reviewed_by,
        }
    finally:
        db.close()
