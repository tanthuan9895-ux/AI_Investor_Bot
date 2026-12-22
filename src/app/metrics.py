"""Shared trading-metric helpers.

Conventions (used everywhere metrics are reported):
- profit_factor = gross_profit / gross_loss. It is UNDEFINED (None) when there is no
  losing trade, because the ratio is infinite or 0/0. Never return float("inf"):
  it is not valid JSON and crashes API responses.
- A trade with net_pnl <= 0 counts as a loss (breakeven is not a win).
"""

from sqlalchemy import func
from sqlalchemy.orm import Session


def profit_factor(gross_profit: float, gross_loss: float) -> float | None:
    """gross_profit / |gross_loss|, or None when undefined (no losses)."""
    gross_loss = abs(gross_loss)
    if gross_loss > 0:
        return round(gross_profit / gross_loss, 4)
    return None


def profit_factor_meets(pf: float | None, gross_profit: float, threshold: float) -> bool:
    """Threshold check that treats 'no losses but positive profit' as passing."""
    if pf is None:
        return gross_profit > 0
    return pf >= threshold


def portfolio_max_drawdown_pct(db: Session, since=None) -> float | None:
    """Maximum drawdown seen across ALL portfolio snapshots (or those at/after `since`, the
    start of the active ledger).

    `portfolio_states.max_drawdown_pct` stores the drawdown *at snapshot time*
    (peak-to-current), so the maximum drawdown is the max over the history,
    not the value of the latest snapshot. Realized-only until unrealized PnL
    is marked to market.
    """
    from app.database.models import PortfolioState

    q = db.query(func.max(PortfolioState.max_drawdown_pct))
    if since is not None:
        q = q.filter(PortfolioState.snapshot_at >= since)
    value = q.scalar()
    return float(value) if value is not None else None
