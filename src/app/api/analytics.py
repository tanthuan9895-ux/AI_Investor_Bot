"""Analytics API — dashboard overview, monthly summary, per-coin comparison, frequency.

All periods are UTC and half-open [start, end). Metrics without data are null, not 0.
"""

from datetime import date, datetime, time, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.analytics.monthly_analytics import (
    FutureMonthError,
    get_monthly_summary,
    get_months_available,
    get_per_coin_comparison,
    get_strategy_versions,
    get_trading_frequency,
)
from app.analytics.pnl_series import pnl_series
from app.analytics.pnl_summary import pnl_summary
from app.database.models import StrategyConfig
from app.strategy.risk_manager import ledger_start
from app.analytics.trade_metrics import overview
from app.database.database import get_db

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

Timeframe = Literal["1h", "4h", "1d"]


def _future(e: FutureMonthError):
    return HTTPException(400, f"FUTURE_MONTH: {e}")


@router.get("/overview")
def dashboard_overview(
    start: date | None = Query(default=None, description="First UTC day included"),
    end: date | None = Query(default=None, description="Last UTC day included"),
    symbol: str | None = Query(default=None),
    strategy_version: int | None = Query(default=None),
    timeframe: Timeframe | None = Query(default=None),
    scope: Literal["all", "current"] = Query(
        default="all", description="current: only the active strategy's ledger"),
    db: Session = Depends(get_db),
):
    """Trading cost overview, performance overview and symbol comparison (closed trades)."""
    s = datetime.combine(start, time.min, timezone.utc) if start else None
    e = datetime.combine(end, time.min, timezone.utc) + timedelta(days=1) if end else None
    if s and e and s >= e:
        raise HTTPException(400, "BAD_PERIOD: start must be on or before end")
    ledger, ledger_eq = None, None
    if scope == "current":
        cfg = (db.query(StrategyConfig).filter_by(is_active=True)
               .order_by(StrategyConfig.version.desc()).first())
        ledger = ledger_start(cfg)
        ledger_eq = float(cfg.paper_equity) if cfg is not None else None
    return overview(db, s, e, symbol=symbol.upper() if symbol else None,
                    strategy_version=strategy_version, timeframe=timeframe,
                    ledger=ledger, ledger_equity=ledger_eq)


@router.get("/pnl-series")
def pnl_series_route(
    range: Literal["7d", "30d", "90d", "1y", "all"] = Query(default="30d"),
    symbol: str | None = Query(default=None),
    scope: Literal["current", "all"] = Query(default="current"),
    db: Session = Depends(get_db),
):
    """Overview chart: net P&L per day/week/month over a rolling range, plus cumulative net
    and the previous period of the same length (closed trades, UTC)."""
    return pnl_series(db, range, symbol.upper() if symbol else None, scope)


@router.get("/pnl")
def pnl(
    period: Literal["day", "month", "year"] = Query(default="month"),
    day: date | None = Query(default=None, description="Any UTC day inside the period (default today)"),
    symbol: str | None = Query(default=None),
    scope: Literal["current", "all"] = Query(
        default="current", description="current: the active strategy's ledger; all: every trade"),
    db: Session = Depends(get_db),
):
    """Owner dashboard: trades, profit, loss, costs and net per period, per coin and in total."""
    return pnl_summary(db, period, day or datetime.now(timezone.utc).date(),
                       symbol.upper() if symbol else None, scope)


@router.get("/monthly")
def monthly_summary(
    year: int = Query(..., ge=2020, le=2100, description="Year"),
    month: int = Query(..., ge=1, le=12, description="Month (1-12)"),
    symbol: str | None = Query(default=None, description="Filter by symbol (e.g. BTCUSDT)"),
    strategy_version: int | None = Query(default=None, description="Filter by strategy version"),
    timeframe: Timeframe | None = Query(default=None, description="Filter by signal timeframe"),
):
    """Monthly performance and cost summary with signal and trade metrics."""
    try:
        return get_monthly_summary(year=year, month=month,
                                   symbol=symbol.upper() if symbol else None,
                                   strategy_version=strategy_version, timeframe=timeframe)
    except FutureMonthError as e:
        raise _future(e) from e


@router.get("/coins")
def per_coin_comparison(
    year: int = Query(..., ge=2020, le=2100, description="Year"),
    month: int = Query(..., ge=1, le=12, description="Month (1-12)"),
    strategy_version: int | None = Query(default=None),
    timeframe: Timeframe | None = Query(default=None),
):
    """Per-coin closed-trade comparison for a given month."""
    try:
        return get_per_coin_comparison(year=year, month=month,
                                       strategy_version=strategy_version, timeframe=timeframe)
    except FutureMonthError as e:
        raise _future(e) from e


@router.get("/frequency")
def trading_frequency(
    months_back: int = Query(default=12, ge=1, le=60, description="Months to look back"),
):
    """Trading frequency over the months the system has been active."""
    return get_trading_frequency(months_back=months_back)


@router.get("/months-available")
def months_available():
    """Months with at least one signal or trade (UTC), plus strategy versions seen."""
    return {"months": get_months_available(), "strategy_versions": get_strategy_versions(),
            "timeframes": ["1h", "4h", "1d"], "timezone": "UTC"}
