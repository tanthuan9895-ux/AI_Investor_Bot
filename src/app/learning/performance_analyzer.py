"""
Performance analyzer — deterministic computation of trading metrics.
All calculations use only closed/recorded outcome data.

Metrics: win rate, profit factor, expectancy R, avg win/loss,
net PnL, drawdown, fees, grouped by symbol/setup/regime.
"""

from dataclasses import dataclass, field
from datetime import datetime, timezone

import structlog
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import TradeOutcome

logger = structlog.get_logger()


@dataclass
class PerformanceMetrics:
    """Complete performance breakdown."""
    total_trades: int = 0
    win_count: int = 0
    loss_count: int = 0
    win_rate: float = 0.0
    profit_factor: float = 0.0
    expectancy_r: float = 0.0
    avg_win: float = 0.0
    avg_loss: float = 0.0
    avg_win_r: float = 0.0
    avg_loss_r: float = 0.0
    total_net_pnl: float = 0.0
    total_gross_pnl: float = 0.0
    total_fees: float = 0.0
    max_win: float = 0.0
    max_loss: float = 0.0
    avg_hold_hours: float = 0.0
    consecutive_losses_max: int = 0

    # Grouped breakdowns
    by_symbol: dict = field(default_factory=dict)
    by_regime: dict = field(default_factory=dict)
    by_exit_reason: dict = field(default_factory=dict)


def _calc_metrics(outcomes: list[TradeOutcome]) -> dict:
    """Calculate core metrics from a list of outcomes."""
    if not outcomes:
        return {
            "total_trades": 0, "win_count": 0, "loss_count": 0,
            "win_rate": 0, "profit_factor": 0, "expectancy_r": 0,
            "avg_win": 0, "avg_loss": 0, "total_net_pnl": 0,
            "total_fees": 0, "avg_hold_hours": 0,
            "max_consecutive_losses": 0,
        }

    wins = [o for o in outcomes if (o.net_pnl or 0) > 0]
    losses = [o for o in outcomes if (o.net_pnl or 0) <= 0]

    gross_profit = sum(o.net_pnl for o in wins) if wins else 0
    gross_loss = abs(sum(o.net_pnl for o in losses)) if losses else 0

    total = len(outcomes)
    win_rate = (len(wins) / total * 100) if total > 0 else 0
    profit_factor = (gross_profit / gross_loss) if gross_loss > 0 else float("inf") if gross_profit > 0 else 0

    r_multiples = [o.r_multiple for o in outcomes if o.r_multiple is not None]
    expectancy_r = (sum(r_multiples) / len(r_multiples)) if r_multiples else 0

    avg_win = (gross_profit / len(wins)) if wins else 0
    avg_loss = (gross_loss / len(losses)) if losses else 0

    total_net_pnl = sum(o.net_pnl or 0 for o in outcomes)
    total_fees = sum(o.total_fees or 0 for o in outcomes)

    hold_hours = [o.hold_duration_hours for o in outcomes if o.hold_duration_hours is not None]
    avg_hold = (sum(hold_hours) / len(hold_hours)) if hold_hours else 0

    # Consecutive losses
    max_consec_loss = 0
    current_streak = 0
    for o in sorted(outcomes, key=lambda x: x.created_at):
        if (o.net_pnl or 0) <= 0:
            current_streak += 1
            max_consec_loss = max(max_consec_loss, current_streak)
        else:
            current_streak = 0

    return {
        "total_trades": total,
        "win_count": len(wins),
        "loss_count": len(losses),
        "win_rate": round(win_rate, 2),
        "profit_factor": round(profit_factor, 4),
        "expectancy_r": round(expectancy_r, 4),
        "avg_win": round(avg_win, 2),
        "avg_loss": round(avg_loss, 2),
        "total_net_pnl": round(total_net_pnl, 2),
        "total_fees": round(total_fees, 2),
        "avg_hold_hours": round(avg_hold, 2),
        "max_consecutive_losses": max_consec_loss,
    }


def analyze_performance(
    population: str = "EXECUTED",
    symbol: str | None = None,
    strategy_version: int | None = None,
) -> dict:
    """
    Analyze performance for a given population.
    Returns overall metrics plus breakdowns by symbol, regime, and exit reason.
    """
    db = SessionLocal()
    try:
        query = db.query(TradeOutcome).filter_by(population=population)
        if symbol:
            query = query.filter_by(symbol=symbol.upper())
        if strategy_version:
            query = query.filter_by(strategy_version=strategy_version)

        outcomes = query.order_by(TradeOutcome.created_at.asc()).all()

        overall = _calc_metrics(outcomes)

        # Group by symbol
        by_symbol = {}
        symbols = set(o.symbol for o in outcomes)
        for s in symbols:
            group = [o for o in outcomes if o.symbol == s]
            by_symbol[s] = _calc_metrics(group)

        # Group by market regime
        by_regime = {}
        regimes = set(o.market_regime for o in outcomes if o.market_regime)
        for r in regimes:
            group = [o for o in outcomes if o.market_regime == r]
            by_regime[r] = _calc_metrics(group)

        # Group by exit reason
        by_exit = {}
        exit_reasons = set(o.exit_reason for o in outcomes if o.exit_reason)
        for er in exit_reasons:
            group = [o for o in outcomes if o.exit_reason == er]
            by_exit[er] = _calc_metrics(group)

        # R-multiple distribution
        r_multiples = [o.r_multiple for o in outcomes if o.r_multiple is not None]
        r_distribution = {}
        if r_multiples:
            r_distribution = {
                "min": round(min(r_multiples), 4),
                "max": round(max(r_multiples), 4),
                "median": round(sorted(r_multiples)[len(r_multiples) // 2], 4),
                "positive_count": sum(1 for r in r_multiples if r > 0),
                "negative_count": sum(1 for r in r_multiples if r <= 0),
            }

        return {
            "population": population,
            "overall": overall,
            "by_symbol": by_symbol,
            "by_regime": by_regime,
            "by_exit_reason": by_exit,
            "r_distribution": r_distribution,
        }

    finally:
        db.close()


def compare_populations() -> dict:
    """
    Compare EXECUTED vs WATCHLIST vs REJECTED outcomes.
    Helps identify missed opportunities or quality of rejection decisions.
    """
    return {
        "executed": analyze_performance("EXECUTED"),
        "watchlist": analyze_performance("WATCHLIST"),
        "rejected": analyze_performance("REJECTED"),
    }
