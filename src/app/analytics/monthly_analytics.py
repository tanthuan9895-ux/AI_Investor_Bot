"""
Monthly analytics service — deterministic metrics from canonical database records.

PaperTrade drives trade metrics and Signal drives signal metrics; the two are never mixed.
Shared conventions (UTC, half-open periods, zero vs unavailable, closed trades only,
cost breakdown) live in app.analytics.trade_metrics.
"""

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.analytics.trade_metrics import (
    SYMBOLS,
    TIMEZONE,
    apply_filters,
    closed_metrics,
    closed_trades,
    equity_at,
    month_bounds,
    period_status,
)
from app.database.database import SessionLocal
from app.database.models import PaperTrade, Signal

logger = structlog.get_logger()

MIN_COIN_SAMPLE = 10


class FutureMonthError(ValueError):
    """Analytics for a month that has not started yet are not zero — they do not exist."""


def _month_or_raise(year: int, month: int, now: datetime | None = None):
    start, end = month_bounds(year, month)
    status = period_status(start, end, now)
    if status == "FUTURE":
        raise FutureMonthError(f"{year}-{month:02d} has not started yet (UTC)")
    return start, end, status


def _elapsed_weeks(start: datetime, end: datetime, now: datetime) -> float:
    return (min(end, now) - start) / timedelta(weeks=1)


def get_monthly_summary(
    year: int,
    month: int,
    symbol: str | None = None,
    strategy_version: int | None = None,
    timeframe: str | None = None,
    now: datetime | None = None,
) -> dict:
    """Signals created and trades opened/closed in the month (UTC, half-open)."""
    now = now or datetime.now(timezone.utc)
    start, end, status = _month_or_raise(year, month, now)
    db: Session = SessionLocal()
    try:
        # ── Signal metrics ──────────────────────────────────
        sig_query = db.query(Signal).filter(Signal.created_at >= start, Signal.created_at < end)
        if symbol:
            sig_query = sig_query.filter(Signal.symbol == symbol.upper())
        if strategy_version is not None:
            sig_query = sig_query.filter(Signal.strategy_version == strategy_version)
        if timeframe:
            sig_query = sig_query.filter(Signal.trigger_timeframe == timeframe)
        signals = sig_query.all()

        risk_values = [s.risk_usdt for s in signals if s.risk_usdt is not None]
        avg_risk_per_trade = round(sum(risk_values) / len(risk_values), 2) if risk_values else None

        filters = {"symbol": symbol, "strategy_version": strategy_version, "timeframe": timeframe}

        # ── Trades opened this month ────────────────────────
        trades_opened = apply_filters(
            db.query(PaperTrade).filter(PaperTrade.entry_time >= start, PaperTrade.entry_time < end),
            **filters).count()

        # ── Trades closed this month (open positions excluded) ─
        closed = closed_trades(db, start, end, **filters)
        m = closed_metrics(closed, equity_at(db, start))
        c = m["costs"]

        hold = [t.hold_duration_hours for t in closed if t.hold_duration_hours is not None]
        r_mult = [t.realized_rr for t in closed if t.realized_rr is not None]
        weeks = _elapsed_weeks(start, end, now)

        open_positions = apply_filters(
            db.query(PaperTrade).filter(PaperTrade.status == "OPEN"), **filters).count()

        return {
            "year": year,
            "month": month,
            "symbol_filter": symbol,
            "strategy_version_filter": strategy_version,
            "timeframe_filter": timeframe,
            "timezone": TIMEZONE,
            "period_start": start.isoformat(),
            "period_end": end.isoformat(),
            "period_status": status,
            # Signal metrics
            "signals_generated": len(signals),
            "signals_approved": sum(1 for s in signals if s.approval_status == "APPROVED"),
            "signals_rejected": sum(1 for s in signals if s.approval_status == "REJECTED"),
            "signals_watchlist": sum(1 for s in signals if s.status == "WATCHLIST"),
            "signals_expired": sum(1 for s in signals if s.approval_status == "EXPIRED"),
            # Trade metrics
            "trades_opened": trades_opened,
            "trades_closed": m["closed_trades"],
            "winning_trades": m["wins"],
            "losing_trades": m["losses"],
            "win_rate": m["win_rate_pct"],
            "net_pnl": m["net_pnl"],
            "gross_pnl": m["gross_pnl"],
            "total_fees": c["total_fees"],
            "spread_cost": c["spread_cost"],
            "slippage_cost": c["slippage_cost"],
            "market_impact_estimate": c["market_impact_estimate"],
            "total_costs": c["total_costs"],
            "cost_per_trade": c["avg_cost_per_trade"],
            "avg_slippage_bps": c["avg_slippage_bps"],
            "cost_breakdown_trades": c["cost_breakdown_trades"],
            "profit_factor": m["profit_factor"],
            "net_return_pct": m["net_return_pct"],
            "avg_r_multiple": round(sum(r_mult) / len(r_mult), 4) if r_mult else None,
            "expectancy_per_trade": m["expectancy_quote"],
            "expectancy_r": m["expectancy_r"],
            "max_drawdown_pct": m["max_drawdown_pct"],
            "max_drawdown_basis": m["max_drawdown_basis"],
            "avg_hold_duration_hours": round(sum(hold) / len(hold), 2) if hold else None,
            "avg_risk_per_trade": avg_risk_per_trade,
            "trades_opened_per_week": round(trades_opened / weeks, 2) if weeks > 0 else None,
            "open_positions": open_positions,
        }
    finally:
        db.close()


def get_per_coin_comparison(year: int, month: int, strategy_version: int | None = None,
                            timeframe: str | None = None, now: datetime | None = None) -> dict:
    """Per-symbol closed-trade breakdown for the month. < 10 trades are flagged."""
    start, end, status = _month_or_raise(year, month, now)
    db: Session = SessionLocal()
    try:
        start_eq = equity_at(db, start)
        coins: dict = {}
        for sym in SYMBOLS:
            closed = closed_trades(db, start, end, symbol=sym, strategy_version=strategy_version,
                                   timeframe=timeframe)
            m = closed_metrics(closed, start_eq)
            r_mult = [t.realized_rr for t in closed if t.realized_rr is not None]
            coins[sym] = {
                "trades": m["closed_trades"],
                "closed_trades": m["closed_trades"],
                "win_rate": m["win_rate_pct"],
                "gross_pnl": m["gross_pnl"],
                "net_pnl": m["net_pnl"],
                "total_costs": m["costs"]["total_costs"],
                "avg_slippage_bps": m["costs"]["avg_slippage_bps"],
                "profit_factor": m["profit_factor"],
                "avg_r_multiple": round(sum(r_mult) / len(r_mult), 4) if r_mult else None,
                # PortfolioState is portfolio-level; a per-symbol drawdown is not available.
                "max_drawdown_pct": None,
                "expectancy": m["expectancy_quote"],
                "sample_size": m["closed_trades"],
                "insufficient_sample": m["closed_trades"] < MIN_COIN_SAMPLE,
            }
        return {"year": year, "month": month, "timezone": TIMEZONE, "period_status": status,
                "coins": coins}
    finally:
        db.close()


def first_activity(db: Session) -> datetime | None:
    firsts = [db.query(func.min(Signal.created_at)).scalar(),
              db.query(func.min(PaperTrade.entry_time)).scalar()]
    firsts = [f for f in firsts if f is not None]
    return min(firsts) if firsts else None


def get_trading_frequency(months_back: int = 12, now: datetime | None = None) -> dict:
    """Trading frequency over the last `months_back` months that the system was active.

    Months before the first recorded signal/trade are not "zero-activity" months — the
    system was not running — so they are excluded and counted separately. The current
    month is included but marked IN_PROGRESS.
    """
    now = now or datetime.now(timezone.utc)
    db: Session = SessionLocal()
    try:
        periods: list[tuple[int, int]] = []
        y, m = now.year, now.month
        for _ in range(months_back):
            periods.append((y, m))
            y, m = (y - 1, 12) if m == 1 else (y, m - 1)
        periods.reverse()

        first = first_activity(db)
        if first is None:
            active = []
        else:
            first_month = (first.year, first.month)
            active = [p for p in periods if p >= first_month]
        excluded = len(periods) - len(active)

        monthly_breakdown = []
        total_trades = total_signals = months_with_zero = 0
        by_symbol = {sym: 0 for sym in SYMBOLS}
        for yr, mo in active:
            start, end = month_bounds(yr, mo)
            opened = db.query(PaperTrade.symbol, func.count(PaperTrade.id)).filter(
                PaperTrade.entry_time >= start, PaperTrade.entry_time < end
            ).group_by(PaperTrade.symbol).all()
            opened_n = sum(n for _, n in opened)
            for sym, n in opened:
                if sym in by_symbol:
                    by_symbol[sym] += n
            closed_n = db.query(func.count(PaperTrade.id)).filter(
                PaperTrade.exit_time >= start, PaperTrade.exit_time < end,
                PaperTrade.status.like("CLOSED_%")).scalar() or 0
            sig_n = db.query(func.count(Signal.id)).filter(
                Signal.created_at >= start, Signal.created_at < end).scalar() or 0
            monthly_breakdown.append({
                "year": yr, "month": mo, "trades_opened": opened_n, "trades_closed": closed_n,
                "signals_generated": sig_n, "period_status": period_status(start, end, now),
                "signal_to_execution_rate": round(opened_n / sig_n * 100, 2) if sig_n else None,
            })
            total_trades += opened_n
            total_signals += sig_n
            months_with_zero += opened_n == 0

        n_months = len(active)
        return {
            "months_analyzed": n_months,
            "months_excluded_before_first_activity": excluded,
            "first_activity_at": first.isoformat() if first else None,
            "timezone": TIMEZONE,
            "total_trades": total_trades,
            "avg_trades_per_month": round(total_trades / n_months, 2) if n_months else None,
            "months_with_zero_trades": months_with_zero,
            "signal_to_execution_rate": (round(total_trades / total_signals * 100, 2)
                                         if total_signals else None),
            "monthly_breakdown": monthly_breakdown,
            "frequency_by_symbol": {
                sym: {"total_trades": n,
                      "avg_per_month": round(n / n_months, 2) if n_months else None}
                for sym, n in by_symbol.items()},
            "note_code": "LOW_FREQUENCY_BY_DESIGN",
            "note": (
                "Low trade frequency is normal when market conditions do not "
                "satisfy the strategy. Signal quality thresholds are never "
                "lowered to increase frequency."
            ),
        }
    finally:
        db.close()


def get_months_available() -> list[dict]:
    """{year, month} for every month with at least one Signal or PaperTrade (UTC)."""
    db: Session = SessionLocal()
    try:
        all_months: set[tuple[int, int]] = set()
        for col in (Signal.created_at, PaperTrade.entry_time, PaperTrade.exit_time):
            rows = (db.query(func.extract("year", func.timezone("UTC", col)).label("y"),
                             func.extract("month", func.timezone("UTC", col)).label("m"))
                    .filter(col.isnot(None)).distinct().all())
            all_months.update((int(r.y), int(r.m)) for r in rows)
        return [{"year": y, "month": m} for y, m in sorted(all_months)]
    finally:
        db.close()


def get_strategy_versions() -> list[int]:
    """Strategy versions that produced at least one signal or paper trade."""
    db: Session = SessionLocal()
    try:
        versions = {v for (v,) in db.query(Signal.strategy_version).distinct()}
        versions |= {v for (v,) in db.query(PaperTrade.strategy_version).distinct()}
        return sorted(v for v in versions if v is not None)
    finally:
        db.close()
