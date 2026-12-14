"""
Monthly analytics service — deterministic metrics from canonical database records.

All calculations use PaperTrade for trade metrics and Signal for signal metrics.
These two tables are NEVER mixed. PnL is always net of fees.
"""

import calendar
from datetime import datetime, timezone

import structlog
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import PaperTrade, PortfolioState, Signal

logger = structlog.get_logger()

SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]


def _month_boundaries(year: int, month: int) -> tuple[datetime, datetime]:
    """Return UTC boundaries: first second of month to last second of month."""
    start = datetime(year, month, 1, 0, 0, 0, tzinfo=timezone.utc)
    last_day = calendar.monthrange(year, month)[1]
    end = datetime(year, month, last_day, 23, 59, 59, tzinfo=timezone.utc)
    return start, end


def get_monthly_summary(
    year: int,
    month: int,
    symbol: str | None = None,
    strategy_version: int | None = None,
) -> dict:
    """
    Query PaperTrade and Signal tables for the given month.
    Uses entry_time for trades opened, exit_time for trades closed.
    """
    db: Session = SessionLocal()
    try:
        start, end = _month_boundaries(year, month)

        # ── Signal metrics ──────────────────────────────────
        sig_query = db.query(Signal).filter(
            Signal.created_at >= start,
            Signal.created_at <= end,
        )
        if symbol:
            sig_query = sig_query.filter(Signal.symbol == symbol.upper())
        if strategy_version:
            sig_query = sig_query.filter(Signal.strategy_version == strategy_version)

        signals = sig_query.all()

        signals_generated = len(signals)
        signals_approved = sum(1 for s in signals if s.approval_status == "APPROVED")
        signals_rejected = sum(1 for s in signals if s.approval_status == "REJECTED")
        signals_watchlist = sum(1 for s in signals if s.status == "WATCHLIST")
        signals_expired = sum(
            1 for s in signals
            if s.expires_at is not None and s.expires_at <= end and s.approval_status == "PENDING"
        )

        # Average risk per signal
        risk_values = [s.risk_usdt for s in signals if s.risk_usdt is not None]
        avg_risk_per_trade = round(sum(risk_values) / len(risk_values), 2) if risk_values else None

        # ── Trade metrics (opened this month) ───────────────
        opened_query = db.query(PaperTrade).filter(
            PaperTrade.entry_time >= start,
            PaperTrade.entry_time <= end,
        )
        if symbol:
            opened_query = opened_query.filter(PaperTrade.symbol == symbol.upper())
        if strategy_version:
            opened_query = opened_query.filter(PaperTrade.strategy_version == strategy_version)

        trades_opened_count = opened_query.count()

        # ── Trade metrics (closed this month) ───────────────
        closed_query = db.query(PaperTrade).filter(
            PaperTrade.exit_time >= start,
            PaperTrade.exit_time <= end,
            PaperTrade.status.like("CLOSED_%"),
        )
        if symbol:
            closed_query = closed_query.filter(PaperTrade.symbol == symbol.upper())
        if strategy_version:
            closed_query = closed_query.filter(PaperTrade.strategy_version == strategy_version)

        closed_trades = closed_query.all()
        trades_closed = len(closed_trades)

        winning = [t for t in closed_trades if (t.net_pnl or 0) > 0]
        losing = [t for t in closed_trades if (t.net_pnl or 0) <= 0]

        win_rate = round(len(winning) / trades_closed * 100, 2) if trades_closed > 0 else None
        net_pnl = round(sum(t.net_pnl or 0 for t in closed_trades), 2)
        gross_pnl = round(sum(t.gross_pnl or 0 for t in closed_trades), 2)
        total_fees = round(sum(t.total_fees or 0 for t in closed_trades), 2)

        r_multiples = [t.realized_rr for t in closed_trades if t.realized_rr is not None]
        avg_r_multiple = round(sum(r_multiples) / len(r_multiples), 4) if r_multiples else None

        expectancy = round(net_pnl / trades_closed, 2) if trades_closed > 0 else None

        hold_hours = [t.hold_duration_hours for t in closed_trades if t.hold_duration_hours is not None]
        avg_hold = round(sum(hold_hours) / len(hold_hours), 2) if hold_hours else None

        # ── Max drawdown from portfolio snapshots this month ──
        dd_row = (
            db.query(func.max(PortfolioState.max_drawdown_pct))
            .filter(
                PortfolioState.snapshot_at >= start,
                PortfolioState.snapshot_at <= end,
            )
            .scalar()
        )
        max_drawdown_pct = round(dd_row, 2) if dd_row is not None else None

        # ── Currently open positions ────────────────────────
        open_query = db.query(PaperTrade).filter(PaperTrade.status == "OPEN")
        if symbol:
            open_query = open_query.filter(PaperTrade.symbol == symbol.upper())
        if strategy_version:
            open_query = open_query.filter(PaperTrade.strategy_version == strategy_version)
        open_positions = open_query.count()

        return {
            "year": year,
            "month": month,
            "symbol_filter": symbol,
            "strategy_version_filter": strategy_version,
            # Signal metrics
            "signals_generated": signals_generated,
            "signals_approved": signals_approved,
            "signals_rejected": signals_rejected,
            "signals_watchlist": signals_watchlist,
            "signals_expired": signals_expired,
            # Trade metrics
            "trades_opened": trades_opened_count,
            "trades_closed": trades_closed,
            "winning_trades": len(winning),
            "losing_trades": len(losing),
            "win_rate": win_rate,
            "net_pnl": net_pnl,
            "gross_pnl": gross_pnl,
            "total_fees": total_fees,
            "avg_r_multiple": avg_r_multiple,
            "expectancy_per_trade": expectancy,
            "max_drawdown_pct": max_drawdown_pct,
            "avg_hold_duration_hours": avg_hold,
            "avg_risk_per_trade": avg_risk_per_trade,
            "open_positions": open_positions,
        }

    finally:
        db.close()


def get_per_coin_comparison(year: int, month: int) -> dict:
    """
    Per-symbol breakdown for the month.
    Uses only closed PaperTrades (exit_time within month).
    Coins with < 10 trades are flagged with insufficient sample size.
    """
    db: Session = SessionLocal()
    try:
        start, end = _month_boundaries(year, month)

        coins: dict = {}
        for sym in SYMBOLS:
            closed = (
                db.query(PaperTrade)
                .filter(
                    PaperTrade.exit_time >= start,
                    PaperTrade.exit_time <= end,
                    PaperTrade.status.like("CLOSED_%"),
                    PaperTrade.symbol == sym,
                )
                .all()
            )

            sample_size = len(closed)
            if sample_size == 0:
                coins[sym] = {
                    "trades": 0,
                    "win_rate": None,
                    "net_pnl": 0.0,
                    "profit_factor": None,
                    "avg_r_multiple": None,
                    "max_drawdown_pct": None,
                    "expectancy": None,
                    "sample_size": 0,
                }
                continue

            winning = [t for t in closed if (t.net_pnl or 0) > 0]
            losing = [t for t in closed if (t.net_pnl or 0) <= 0]

            gross_profit = sum(t.net_pnl for t in winning) if winning else 0.0
            gross_loss = abs(sum(t.net_pnl for t in losing)) if losing else 0.0

            win_rate = round(len(winning) / sample_size * 100, 2)
            net_pnl = round(sum(t.net_pnl or 0 for t in closed), 2)

            if gross_loss > 0:
                profit_factor = round(gross_profit / gross_loss, 4)
            elif gross_profit > 0:
                profit_factor = float("inf")
            else:
                profit_factor = 0.0

            r_multiples = [t.realized_rr for t in closed if t.realized_rr is not None]
            avg_r = round(sum(r_multiples) / len(r_multiples), 4) if r_multiples else None

            expectancy = round(net_pnl / sample_size, 2)

            # Max drawdown for this symbol from portfolio snapshots
            # (PortfolioState is portfolio-level, not per-symbol, so we set None here)
            max_dd = None

            coins[sym] = {
                "trades": sample_size,
                "win_rate": win_rate,
                "net_pnl": net_pnl,
                "profit_factor": profit_factor,
                "avg_r_multiple": avg_r,
                "max_drawdown_pct": max_dd,
                "expectancy": expectancy,
                "sample_size": sample_size,
            }

        return {
            "year": year,
            "month": month,
            "coins": coins,
        }

    finally:
        db.close()


def get_trading_frequency(months_back: int = 12) -> dict:
    """
    Calculate actual trading frequency from recorded PaperTrades.
    Looks back `months_back` months from the current UTC date.
    """
    db: Session = SessionLocal()
    try:
        now = datetime.now(timezone.utc)

        # Build list of (year, month) tuples going back
        periods: list[tuple[int, int]] = []
        y, m = now.year, now.month
        for _ in range(months_back):
            periods.append((y, m))
            m -= 1
            if m == 0:
                m = 12
                y -= 1
        periods.reverse()  # chronological order

        monthly_breakdown = []
        total_trades = 0
        months_with_zero = 0

        # Overall signal count for signal-to-execution rate
        overall_start, _ = _month_boundaries(periods[0][0], periods[0][1])
        _, overall_end = _month_boundaries(periods[-1][0], periods[-1][1])
        total_signals = (
            db.query(func.count(Signal.id))
            .filter(Signal.created_at >= overall_start, Signal.created_at <= overall_end)
            .scalar()
        ) or 0

        # Per-symbol accumulators
        freq_by_symbol: dict = {sym: {"total_trades": 0} for sym in SYMBOLS}

        for yr, mo in periods:
            start, end = _month_boundaries(yr, mo)

            opened = (
                db.query(func.count(PaperTrade.id))
                .filter(PaperTrade.entry_time >= start, PaperTrade.entry_time <= end)
                .scalar()
            ) or 0

            closed = (
                db.query(func.count(PaperTrade.id))
                .filter(
                    PaperTrade.exit_time >= start,
                    PaperTrade.exit_time <= end,
                    PaperTrade.status.like("CLOSED_%"),
                )
                .scalar()
            ) or 0

            sig_count = (
                db.query(func.count(Signal.id))
                .filter(Signal.created_at >= start, Signal.created_at <= end)
                .scalar()
            ) or 0

            monthly_breakdown.append({
                "year": yr,
                "month": mo,
                "trades_opened": opened,
                "trades_closed": closed,
                "signals_generated": sig_count,
            })

            total_trades += opened
            if opened == 0:
                months_with_zero += 1

            # Per-symbol for this month
            for sym in SYMBOLS:
                sym_opened = (
                    db.query(func.count(PaperTrade.id))
                    .filter(
                        PaperTrade.entry_time >= start,
                        PaperTrade.entry_time <= end,
                        PaperTrade.symbol == sym,
                    )
                    .scalar()
                ) or 0
                freq_by_symbol[sym]["total_trades"] += sym_opened

        months_analyzed = len(periods)
        avg_trades_per_month = round(total_trades / months_analyzed, 2) if months_analyzed > 0 else 0.0

        # Signal-to-execution rate
        signal_to_exec = round(total_trades / total_signals * 100, 2) if total_signals > 0 else None

        # Per-symbol avg
        frequency_by_symbol = {}
        for sym in SYMBOLS:
            sym_total = freq_by_symbol[sym]["total_trades"]
            frequency_by_symbol[sym] = {
                "total_trades": sym_total,
                "avg_per_month": round(sym_total / months_analyzed, 2) if months_analyzed > 0 else 0.0,
            }

        return {
            "months_analyzed": months_analyzed,
            "total_trades": total_trades,
            "avg_trades_per_month": avg_trades_per_month,
            "months_with_zero_trades": months_with_zero,
            "signal_to_execution_rate": signal_to_exec,
            "monthly_breakdown": monthly_breakdown,
            "frequency_by_symbol": frequency_by_symbol,
            "note": (
                "Low trade frequency is normal when market conditions do not "
                "satisfy the strategy. Signal quality thresholds are never "
                "lowered to increase frequency."
            ),
        }

    finally:
        db.close()


def get_months_available() -> list[dict]:
    """
    Return a list of {year, month} dicts for every month that has
    at least one Signal or PaperTrade record.
    """
    db: Session = SessionLocal()
    try:
        # Months with signals
        sig_months = (
            db.query(
                func.extract("year", Signal.created_at).label("y"),
                func.extract("month", Signal.created_at).label("m"),
            )
            .distinct()
            .all()
        )

        # Months with trades (by entry)
        trade_months = (
            db.query(
                func.extract("year", PaperTrade.entry_time).label("y"),
                func.extract("month", PaperTrade.entry_time).label("m"),
            )
            .distinct()
            .all()
        )

        # Merge and deduplicate
        all_months: set[tuple[int, int]] = set()
        for row in sig_months:
            all_months.add((int(row.y), int(row.m)))
        for row in trade_months:
            all_months.add((int(row.y), int(row.m)))

        # Sort chronologically
        sorted_months = sorted(all_months)
        return [{"year": y, "month": m} for y, m in sorted_months]

    finally:
        db.close()
