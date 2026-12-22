"""
Closed paper-trade metrics shared by the dashboard and monthly analytics (Step 6).

Conventions (documented once, used everywhere):
- Time: UTC. Periods are half-open [start, end): a trade belongs to the period in which
  it CLOSED (exit_time). Open positions are never part of closed-trade metrics.
- Zero vs unavailable: counts are integers (0 means none). Money/ratio metrics are None
  when there is nothing to compute them from (no closed trade, no cost breakdown, no
  starting equity). A computed 0.0 is a real zero.
- Costs: total_costs = fees + spread + slippage + impact. Trades closed before the cost
  engine (Step 4) only know their fees: they count toward fees/total costs but not toward
  the spread/slippage/impact breakdown, and `cost_breakdown_trades` says how many did.
- Win/loss: net_pnl > 0 is a win; <= 0 a loss (see app.metrics).
- Max drawdown: peak-to-trough of realized equity, trade by trade in exit order, starting
  from the equity at the period start (basis CLOSED_TRADE_EQUITY).
"""

import calendar
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Query, Session

from app.database.models import PaperTrade, Signal, StrategyConfig
from app.metrics import profit_factor

SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]
TIMEFRAMES = ["1h", "4h", "1d"]
TIMEZONE = "UTC"
BPS = 10_000


def month_bounds(year: int, month: int) -> tuple[datetime, datetime]:
    """Half-open UTC month: [first instant, first instant of next month)."""
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), month % 12 + 1, 1, tzinfo=timezone.utc)
    return start, end


def period_status(start: datetime, end: datetime, now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    if start > now:
        return "FUTURE"
    return "IN_PROGRESS" if end > now else "COMPLETE"


def apply_filters(q: Query, symbol: str | None = None, strategy_version: int | None = None,
                  timeframe: str | None = None) -> Query:
    if symbol:
        q = q.filter(PaperTrade.symbol == symbol.upper())
    if strategy_version is not None:
        q = q.filter(PaperTrade.strategy_version == strategy_version)
    if timeframe:
        q = q.filter(PaperTrade.signal_uid.in_(
            select(Signal.signal_uid).where(Signal.trigger_timeframe == timeframe)))
    return q


def closed_trades(db: Session, start: datetime | None = None, end: datetime | None = None,
                  **filters) -> list[PaperTrade]:
    q = db.query(PaperTrade).filter(PaperTrade.status.like("CLOSED_%"),
                                    PaperTrade.exit_time.isnot(None))
    if start is not None:
        q = q.filter(PaperTrade.exit_time >= start)
    if end is not None:
        q = q.filter(PaperTrade.exit_time < end)
    return apply_filters(q, **filters).order_by(PaperTrade.exit_time, PaperTrade.id).all()


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def initial_equity(db: Session) -> float | None:
    cfg = (db.query(StrategyConfig).filter_by(is_active=True)
           .order_by(StrategyConfig.version.desc()).first())
    return float(cfg.paper_equity) if cfg else None


def equity_at(db: Session, t: datetime | None) -> float | None:
    """Account equity (realized) at instant t: initial paper equity + net PnL closed before t."""
    base = initial_equity(db)
    if base is None:
        return None
    if t is None:
        return base
    before = closed_trades(db, None, t)
    return base + sum(x.net_pnl or 0 for x in before)


def _r(x, places=4):
    return None if x is None else round(x, places)


def _has_breakdown(t: PaperTrade) -> bool:
    return t.total_costs is not None and t.entry_spread_cost is not None


def _sum(values):
    return sum(values) if values else None


def trade_costs(t: PaperTrade) -> float:
    return t.total_costs if t.total_costs is not None else (t.total_fees or 0.0)


def closed_metrics(trades: list[PaperTrade], starting_equity: float | None) -> dict:
    """Performance + cost metrics of closed trades (ordered by exit time)."""
    n = len(trades)
    wins = [t for t in trades if (t.net_pnl or 0) > 0]
    losses = [t for t in trades if (t.net_pnl or 0) <= 0]
    detailed = [t for t in trades if _has_breakdown(t)]

    gross = _sum([t.gross_pnl or 0 for t in trades])
    net = _sum([t.net_pnl or 0 for t in trades])
    fees = _sum([t.total_fees or 0 for t in trades])
    costs = _sum([trade_costs(t) for t in trades])
    spread = _sum([t.entry_spread_cost + (t.exit_spread_cost or 0) for t in detailed])
    slippage = _sum([t.entry_slippage_cost + (t.exit_slippage_cost or 0) for t in detailed])
    impact = _sum([(t.entry_impact_cost or 0) + (t.exit_impact_cost or 0) for t in detailed])
    slip_bps = [(t.entry_slippage_cost + (t.exit_slippage_cost or 0)) / t.notional_usdt * BPS
                for t in detailed if t.notional_usdt]

    gp = sum(t.net_pnl for t in wins)
    gl = abs(sum(t.net_pnl or 0 for t in losses))
    pf = profit_factor(gp, gl) if n else None

    r_vals = []
    for t in trades:
        if t.planned_risk_usdt:
            r_vals.append((t.net_pnl or 0) / t.planned_risk_usdt)
        elif t.realized_rr is not None:
            r_vals.append(t.realized_rr)

    max_dd = None
    if n and starting_equity:
        eq = peak = starting_equity
        max_dd = 0.0
        for t in trades:
            eq += t.net_pnl or 0
            peak = max(peak, eq)
            max_dd = max(max_dd, (peak - eq) / peak * 100 if peak > 0 else 0.0)

    return {
        "closed_trades": n,
        "wins": len(wins),
        "losses": len(losses),
        "win_rate_pct": _r(len(wins) / n * 100, 2) if n else None,
        "gross_pnl": _r(gross),
        "net_pnl": _r(net),
        "net_return_pct": _r(net / starting_equity * 100) if (n and starting_equity) else None,
        "starting_equity": starting_equity,
        "profit_factor": pf,
        "profit_factor_undefined_reason": (
            None if pf is not None else "NO_TRADES" if not n else "NO_LOSING_TRADES"),
        "expectancy_quote": _r(net / n) if n else None,
        "expectancy_r": _r(sum(r_vals) / len(r_vals)) if r_vals else None,
        "max_drawdown_pct": _r(max_dd),
        "max_drawdown_basis": "CLOSED_TRADE_EQUITY",
        "costs": {
            "total_fees": _r(fees),
            "spread_cost": _r(spread),
            "slippage_cost": _r(slippage),
            "market_impact_estimate": _r(impact),
            "total_costs": _r(costs),
            "avg_cost_per_trade": _r(costs / n) if n else None,
            "avg_slippage_bps": _r(sum(slip_bps) / len(slip_bps)) if slip_bps else None,
            "costs_pct_of_gross": _r(costs / gross * 100, 2) if (gross and gross > 0) else None,
            "cost_breakdown_trades": len(detailed),
            "fees_only_trades": n - len(detailed),
        },
    }


def overview(db: Session, start: datetime | None = None, end: datetime | None = None,
             symbol: str | None = None, strategy_version: int | None = None,
             timeframe: str | None = None, ledger: datetime | None = None,
             ledger_equity: float | None = None) -> dict:
    """Dashboard: cost overview, performance overview and per-symbol comparison.

    With `ledger` (the active strategy's ledger start) only trades entered at/after it count,
    and equity (for return and drawdown) starts from `ledger_equity`."""
    filters = {"strategy_version": strategy_version, "timeframe": timeframe}
    if ledger is not None:
        before = [t for t in closed_trades(db, None, start) if _utc(t.entry_time) >= ledger] \
            if start is not None else []
        start_eq = (ledger_equity or 0.0) + sum(t.net_pnl or 0 for t in before)
        trades = [t for t in closed_trades(db, start, end, symbol=symbol, **filters)
                  if _utc(t.entry_time) >= ledger]
    else:
        start_eq = equity_at(db, start)
        trades = closed_trades(db, start, end, symbol=symbol, **filters)
    m = closed_metrics(trades, start_eq)
    by_symbol = {}
    for sym in ([symbol.upper()] if symbol else SYMBOLS):
        st = [t for t in trades if t.symbol == sym]
        sm = closed_metrics(st, start_eq)
        by_symbol[sym] = {
            "closed_trades": sm["closed_trades"], "gross_pnl": sm["gross_pnl"],
            "net_pnl": sm["net_pnl"], "total_costs": sm["costs"]["total_costs"],
            "avg_slippage_bps": sm["costs"]["avg_slippage_bps"],
            "win_rate_pct": sm["win_rate_pct"], "profit_factor": sm["profit_factor"],
        }
    open_q = apply_filters(db.query(PaperTrade).filter(PaperTrade.status == "OPEN"),
                           symbol=symbol, **filters)
    if ledger is not None:
        open_q = open_q.filter(PaperTrade.entry_time >= ledger)
    return {
        "timezone": TIMEZONE,
        "period": {"start": start.isoformat() if start else None,
                   "end": end.isoformat() if end else None},
        "filters": {"symbol": symbol, "strategy_version": strategy_version, "timeframe": timeframe},
        "ledger_start": ledger.isoformat() if ledger is not None else None,
        "costs": m.pop("costs"),
        "performance": m,
        "by_symbol": by_symbol,
        "open_positions_excluded": open_q.count(),
        "conventions": __doc__.split("Conventions (documented once, used everywhere):")[1].strip(),
    }


def days_in_month(year: int, month: int) -> int:
    return calendar.monthrange(year, month)[1]
