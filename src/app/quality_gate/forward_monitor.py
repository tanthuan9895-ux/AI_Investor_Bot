"""
Forward paper monitor — tracks continuous forward paper trading progress.

Records daily snapshots of:
- Running metrics (trades, win rate, PF, expectancy, PnL, drawdown)
- Market regime coverage
- System health (data gaps, uptime, signal flow)
- Degradation alerts
"""

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.metrics import portfolio_max_drawdown_pct, profit_factor
from app.database.models import (
    DataFreshness,
    ForwardPaperStatus,
    PortfolioState,
    Signal,
    StrategyConfig,
    SystemEvent,
    TradeOutcome,
)

logger = structlog.get_logger()

# Alert thresholds
DRAWDOWN_WARNING = 7.0  # % — warn user
DRAWDOWN_CRITICAL = 10.0  # % — suggest pausing
LOSING_STREAK_WARNING = 5  # consecutive losses


def capture_daily_snapshot() -> dict:
    """
    Capture a daily forward paper trading snapshot.
    Called by the scheduler after the daily learning run.
    """
    db = SessionLocal()
    try:
        config = (
            db.query(StrategyConfig).filter_by(is_active=True)
            .order_by(StrategyConfig.version.desc()).first()
        )
        if not config:
            return {"error": "No active strategy config"}

        sv = config.version
        now = datetime.now(timezone.utc)

        # Get all executed outcomes for this strategy version
        outcomes = (
            db.query(TradeOutcome)
            .filter_by(population="EXECUTED", strategy_version=sv)
            .order_by(TradeOutcome.created_at.asc())
            .all()
        )

        # Calculate days running
        earliest = min((o.created_at for o in outcomes), default=now)
        days_running = (now - earliest).days if outcomes else 0

        # Metrics
        total_trades = len(outcomes)
        wins = [o for o in outcomes if (o.net_pnl or 0) > 0]
        losses = [o for o in outcomes if (o.net_pnl or 0) <= 0]
        win_rate = (len(wins) / total_trades * 100) if total_trades else 0

        gross_profit = sum(o.net_pnl or 0 for o in wins)
        gross_loss = abs(sum(o.net_pnl or 0 for o in losses))
        pf = profit_factor(gross_profit, gross_loss)

        r_mults = [o.r_multiple for o in outcomes if o.r_multiple is not None]
        expectancy = sum(r_mults) / len(r_mults) if r_mults else 0
        net_pnl = sum(o.net_pnl or 0 for o in outcomes)

        # Portfolio state
        portfolio = (
            db.query(PortfolioState)
            .order_by(PortfolioState.snapshot_at.desc())
            .first()
        )
        equity = portfolio.equity if portfolio else config.paper_equity
        max_dd = portfolio_max_drawdown_pct(db) or 0.0

        # Regime coverage
        regimes = set(o.market_regime for o in outcomes if o.market_regime)
        current_regime = outcomes[-1].market_regime if outcomes else None

        # Data health
        freshness = db.query(DataFreshness).all()
        data_gaps = sum(f.gap_count for f in freshness)

        # Signal flow
        total_signals = db.query(func.count(Signal.id)).filter_by(strategy_version=sv).scalar() or 0
        expired_signals = (
            db.query(func.count(Signal.id))
            .filter(
                Signal.strategy_version == sv,
                Signal.approval_status == "EXPIRED",
            )
            .scalar() or 0
        )

        # System uptime (approximate from events)
        week_ago = now - timedelta(days=7)
        startup_events = (
            db.query(func.count(SystemEvent.id))
            .filter(
                SystemEvent.event_type == "startup",
                SystemEvent.created_at >= week_ago,
            )
            .scalar() or 0
        )
        # More than 3 restarts in a week suggests instability
        uptime_pct = max(0, 100.0 - (startup_events - 1) * 5) if startup_events > 0 else 100.0

        snapshot = ForwardPaperStatus(
            strategy_version=sv,
            snapshot_date=now,
            days_running=days_running,
            total_trades=total_trades,
            win_rate=round(win_rate, 2),
            profit_factor=pf,
            expectancy_r=round(expectancy, 4),
            net_pnl=round(net_pnl, 2),
            max_drawdown_pct=round(max_dd, 4),
            current_equity=round(equity, 2),
            regimes_seen=",".join(regimes),
            current_regime=current_regime,
            data_gaps=data_gaps,
            system_uptime_pct=round(uptime_pct, 2),
            signals_generated=total_signals,
            signals_expired=expired_signals,
        )
        db.add(snapshot)
        db.commit()

        # Check for alerts
        alerts = _check_alerts(outcomes, max_dd, data_gaps)

        result = {
            "strategy_version": sv,
            "days_running": days_running,
            "total_trades": total_trades,
            "win_rate": round(win_rate, 2),
            "profit_factor": pf,
            "expectancy_r": round(expectancy, 4),
            "net_pnl": round(net_pnl, 2),
            "max_drawdown_pct": round(max_dd, 4),
            "equity": round(equity, 2),
            "regimes": list(regimes),
            "alerts": alerts,
        }

        if alerts:
            logger.warning("Forward paper alerts", **result)
        else:
            logger.info("Forward paper snapshot captured", **result)

        return result

    except Exception as e:
        db.rollback()
        logger.error("Forward paper snapshot failed", error=str(e))
        return {"error": str(e)}
    finally:
        db.close()


def _check_alerts(outcomes: list, max_dd: float, data_gaps: int) -> list[str]:
    """Check for degradation alerts."""
    alerts = []

    # Drawdown alerts
    if max_dd >= DRAWDOWN_CRITICAL:
        alerts.append(f"CRITICAL: Max drawdown {max_dd:.2f}% exceeds {DRAWDOWN_CRITICAL}%")
    elif max_dd >= DRAWDOWN_WARNING:
        alerts.append(f"WARNING: Max drawdown {max_dd:.2f}% approaching limit")

    # Losing streak
    if outcomes:
        streak = 0
        for o in reversed(outcomes):
            if (o.net_pnl or 0) <= 0:
                streak += 1
            else:
                break
        if streak >= LOSING_STREAK_WARNING:
            alerts.append(f"WARNING: {streak} consecutive losing trades")

    # Data gaps
    if data_gaps > 10:
        alerts.append(f"WARNING: {data_gaps} data gaps detected")

    return alerts


def get_forward_paper_history(
    strategy_version: int | None = None,
    limit: int = 90,
) -> list[dict]:
    """Get forward paper status history for charting."""
    db = SessionLocal()
    try:
        query = db.query(ForwardPaperStatus).order_by(ForwardPaperStatus.snapshot_date.desc())
        if strategy_version:
            query = query.filter_by(strategy_version=strategy_version)
        snapshots = query.limit(limit).all()

        return [
            {
                "date": s.snapshot_date.isoformat(),
                "strategy_version": s.strategy_version,
                "days_running": s.days_running,
                "total_trades": s.total_trades,
                # Ratios are undefined before the first closed trade (stored as 0.0).
                "win_rate": s.win_rate if s.total_trades else None,
                "profit_factor": s.profit_factor if s.total_trades else None,
                "expectancy_r": s.expectancy_r if s.total_trades else None,
                "net_pnl": s.net_pnl,
                "max_drawdown_pct": s.max_drawdown_pct,
                "equity": s.current_equity,
                "regimes": s.regimes_seen.split(",") if s.regimes_seen else [],
                "current_regime": s.current_regime,
                "data_gaps": s.data_gaps,
                "uptime_pct": s.system_uptime_pct,
            }
            for s in snapshots
        ]
    finally:
        db.close()
