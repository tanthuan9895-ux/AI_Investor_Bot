"""Monthly analytics API endpoints — monthly summary, per-coin comparison, frequency."""

from fastapi import APIRouter, Query

from app.analytics.monthly_analytics import (
    get_monthly_summary,
    get_months_available,
    get_per_coin_comparison,
    get_trading_frequency,
)

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/monthly")
def monthly_summary(
    year: int = Query(..., ge=2020, le=2100, description="Year"),
    month: int = Query(..., ge=1, le=12, description="Month (1-12)"),
    symbol: str | None = Query(default=None, description="Filter by symbol (e.g. BTCUSDT)"),
    strategy_version: int | None = Query(default=None, description="Filter by strategy version"),
):
    """Get monthly performance summary with signal and trade metrics."""
    return get_monthly_summary(
        year=year,
        month=month,
        symbol=symbol.upper() if symbol else None,
        strategy_version=strategy_version,
    )


@router.get("/coins")
def per_coin_comparison(
    year: int = Query(..., ge=2020, le=2100, description="Year"),
    month: int = Query(..., ge=1, le=12, description="Month (1-12)"),
):
    """Get per-coin performance comparison for a given month."""
    return get_per_coin_comparison(year=year, month=month)


@router.get("/frequency")
def trading_frequency(
    months_back: int = Query(default=12, ge=1, le=60, description="Months to look back"),
):
    """Get trading frequency analysis over the specified period."""
    return get_trading_frequency(months_back=months_back)


@router.get("/months-available")
def months_available():
    """List all months that have at least one signal or trade recorded."""
    return {"months": get_months_available()}
