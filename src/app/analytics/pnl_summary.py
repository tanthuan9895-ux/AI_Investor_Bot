"""Owner dashboard: trades, profit, loss, costs and net P&L per day / month / year,
per coin and for all coins (closed paper trades, realized at exit time, UTC).

profit = sum of net P&L of winning trades, loss = sum of net P&L of losing trades (<= 0),
net = profit + loss = gross - costs + funding. Costs = fees + spread + slippage + market
impact (trades without a cost breakdown count their fees only). Funding is shown apart:
it is a carry cash flow of SHORT perps, not a cost (it may be positive).
"""

from calendar import monthrange
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.collector.collector_service import SYMBOLS
from app.database.models import PaperTrade, StrategyConfig
from app.strategy.risk_manager import ledger_start

UTC = timezone.utc
PERIODS = ("day", "month", "year")


def period_range(period: str, day: date) -> tuple[datetime, datetime, str]:
    """[start, end) of the period containing `day`, and the bucket granularity."""
    if period == "day":
        s = datetime(day.year, day.month, day.day, tzinfo=UTC)
        return s, s + timedelta(days=1), "hour"
    if period == "month":
        s = datetime(day.year, day.month, 1, tzinfo=UTC)
        return s, s + timedelta(days=monthrange(day.year, day.month)[1]), "day"
    if period == "year":
        return datetime(day.year, 1, 1, tzinfo=UTC), datetime(day.year + 1, 1, 1, tzinfo=UTC), "month"
    raise ValueError(f"period must be one of {PERIODS}")


def _buckets(start: datetime, end: datetime, granularity: str) -> list[datetime]:
    out, t = [], start
    while t < end:
        out.append(t)
        if granularity == "hour":
            t += timedelta(hours=1)
        elif granularity == "day":
            t += timedelta(days=1)
        else:
            t = datetime(t.year + (t.month == 12), t.month % 12 + 1, 1, tzinfo=UTC)
    return out


def _bucket_of(t: datetime, granularity: str) -> datetime:
    if granularity == "hour":
        return t.replace(minute=0, second=0, microsecond=0)
    if granularity == "day":
        return t.replace(hour=0, minute=0, second=0, microsecond=0)
    return datetime(t.year, t.month, 1, tzinfo=UTC)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=UTC)


def _costs(t: PaperTrade) -> dict:
    detailed = t.total_costs is not None and t.entry_spread_cost is not None
    fees = t.total_fees or 0.0
    if not detailed:
        return {"fees": fees, "spread": 0.0, "slippage": 0.0, "impact": 0.0, "total": fees}
    spread = (t.entry_spread_cost or 0) + (t.exit_spread_cost or 0)
    slip = (t.entry_slippage_cost or 0) + (t.exit_slippage_cost or 0)
    impact = (t.entry_impact_cost or 0) + (t.exit_impact_cost or 0)
    return {"fees": fees, "spread": spread, "slippage": slip, "impact": impact,
            "total": t.total_costs}


def _empty() -> dict:
    return {"trades": 0, "wins": 0, "losses": 0, "profit": 0.0, "loss": 0.0, "net": 0.0,
            "gross": 0.0, "funding": 0.0,
            "costs": {"fees": 0.0, "spread": 0.0, "slippage": 0.0, "impact": 0.0, "total": 0.0}}


def _add(m: dict, t: PaperTrade) -> None:
    net = t.net_pnl or 0.0
    m["trades"] += 1
    if net > 0:
        m["wins"] += 1
        m["profit"] += net
    else:
        m["losses"] += 1
        m["loss"] += net
    m["net"] += net
    m["gross"] += t.gross_pnl or 0.0
    m["funding"] += t.funding_pnl or 0.0
    for k, v in _costs(t).items():
        m["costs"][k] += v


def _round(m: dict) -> dict:
    out = {k: (round(v, 2) if isinstance(v, float) else v) for k, v in m.items() if k != "costs"}
    out["costs"] = {k: round(v, 2) for k, v in m["costs"].items()}
    out["win_rate_pct"] = round(m["wins"] / m["trades"] * 100, 1) if m["trades"] else None
    out["avg_cost_per_trade"] = round(m["costs"]["total"] / m["trades"], 2) if m["trades"] else None
    return out


def _with_cumulative(series: dict) -> list[dict]:
    """Series points plus the period's running net (null for buckets not started yet)."""
    now, running, out = datetime.now(UTC), 0.0, []
    for b, v in series.items():
        running += v["all"]["net"]
        out.append({"bucket": b.isoformat(), "all": _round(v["all"]),
                    "by_symbol": {s: _round(m) for s, m in v["by_symbol"].items()},
                    "cumulative_net": round(running, 2) if b <= now else None})
    return out


def pnl_summary(db: Session, period: str, day: date, symbol: str | None = None,
                scope: str = "all") -> dict:
    """scope "current": only trades of the active strategy's ledger (entered at/after its
    ledger_start); "all": every paper trade."""
    start, end, gran = period_range(period, day)
    symbols = [symbol] if symbol else list(SYMBOLS)
    active = (db.query(StrategyConfig).filter_by(is_active=True)
              .order_by(StrategyConfig.version.desc()).first())
    since = ledger_start(active) if scope == "current" else None

    def scoped(query):
        return query.filter(PaperTrade.entry_time >= since) if since is not None else query

    q = scoped(db.query(PaperTrade).filter(PaperTrade.exit_time.isnot(None),
                                     PaperTrade.exit_time >= start, PaperTrade.exit_time < end,
                                     PaperTrade.status != "OPEN"))
    if symbol:
        q = q.filter(PaperTrade.symbol == symbol)
    closed = q.order_by(PaperTrade.exit_time).all()

    total, by_sym = _empty(), {s: _empty() for s in symbols}
    series = {b: {"all": _empty(), "by_symbol": {s: _empty() for s in symbols}}
              for b in _buckets(start, end, gran)}
    for t in closed:
        _add(total, t)
        by_sym.setdefault(t.symbol, _empty())
        _add(by_sym[t.symbol], t)
        b = series.get(_bucket_of(_utc(t.exit_time), gran))
        if b is not None:
            _add(b["all"], t)
            b["by_symbol"].setdefault(t.symbol, _empty())
            _add(b["by_symbol"][t.symbol], t)

    opened = scoped(db.query(PaperTrade).filter(PaperTrade.entry_time >= start,
                                                PaperTrade.entry_time < end))
    open_now = scoped(db.query(PaperTrade).filter(PaperTrade.status == "OPEN"))
    if symbol:
        opened = opened.filter(PaperTrade.symbol == symbol)
        open_now = open_now.filter(PaperTrade.symbol == symbol)

    return {
        "period": period, "granularity": gran, "symbol": symbol, "scope": scope,
        "strategy": ({"version": active.version, "name": active.name,
                      "ledger_start": since.isoformat() if since else None,
                      "initial_equity": active.paper_equity} if active else None),
        "start": start.isoformat(), "end": end.isoformat(), "timezone": "UTC",
        "totals": _round(total),
        "by_symbol": {s: _round(m) for s, m in by_sym.items()},
        "series": _with_cumulative(series),
        "opened_in_period": opened.count(),
        "open_positions": [{
            "trade_uid": t.trade_uid, "symbol": t.symbol, "direction": t.direction,
            "market": t.market, "entry_time": _utc(t.entry_time).isoformat(),
            "entry": t.actual_entry, "notional": t.notional_usdt,
            "stop_loss": t.stop_loss, "take_profit": t.take_profit,
        } for t in open_now.order_by(PaperTrade.entry_time).all()],
        "trades": [{
            "trade_uid": t.trade_uid, "symbol": t.symbol, "direction": t.direction,
            "entry_time": _utc(t.entry_time).isoformat(), "exit_time": _utc(t.exit_time).isoformat(),
            "exit_reason": t.exit_reason or t.status, "notional": t.notional_usdt,
            "net": round(t.net_pnl or 0.0, 2), "gross": round(t.gross_pnl or 0.0, 2),
            "costs": round(_costs(t)["total"], 2), "funding": round(t.funding_pnl or 0.0, 2),
        } for t in reversed(closed)],
    }
