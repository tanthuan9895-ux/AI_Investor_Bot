"""Net P&L over a rolling range for the Overview chart (closed trades only, UTC).

Range 7d / 30d / 90d: daily buckets; 1y: weekly (Monday 00:00 UTC); all: weekly, or monthly
when the history spans more than ~2 years. A trade belongs to the bucket in which it CLOSED.
Each bucket carries its net P&L, trade/win/loss counts, the running cumulative net and
`complete` (false for the bucket still in progress). The previous period of the same length
is returned for comparison only when it lies entirely inside the selected scope (for scope
"current": after the active strategy's ledger start); otherwise it is null with a reason.
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.database.models import PaperTrade, StrategyConfig
from app.strategy.risk_manager import ledger_start

RANGES = {"7d": 7, "30d": 30, "90d": 90, "1y": 365, "all": None}
DAY = timedelta(days=1)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def _floor(t: datetime, bucket: str) -> datetime:
    d = _utc(t).replace(hour=0, minute=0, second=0, microsecond=0)
    if bucket == "week":
        return d - timedelta(days=d.weekday())
    if bucket == "month":
        return d.replace(day=1)
    return d


def _next(b: datetime, bucket: str) -> datetime:
    if bucket == "day":
        return b + DAY
    if bucket == "week":
        return b + timedelta(days=7)
    return (b.replace(day=28) + timedelta(days=4)).replace(day=1)


def _closed(db: Session, since: datetime | None, start: datetime | None, end: datetime,
            symbol: str | None):
    q = db.query(PaperTrade).filter(PaperTrade.status.like("CLOSED_%"),
                                    PaperTrade.exit_time.isnot(None), PaperTrade.exit_time < end)
    if start is not None:
        q = q.filter(PaperTrade.exit_time >= start)
    if since is not None:
        q = q.filter(PaperTrade.entry_time >= since)
    if symbol:
        q = q.filter(PaperTrade.symbol == symbol)
    return q.order_by(PaperTrade.exit_time, PaperTrade.id).all()


def _totals(trades) -> dict:
    nets = [t.net_pnl for t in trades if t.net_pnl is not None]
    return {"net": round(sum(nets), 2) if nets else (0.0 if not trades else None),
            "trades": len(trades), "wins": sum(1 for n in nets if n > 0),
            "losses": sum(1 for n in nets if n <= 0)}


def pnl_series(db: Session, range_: str = "30d", symbol: str | None = None,
               scope: str = "current", now: datetime | None = None) -> dict:
    if range_ not in RANGES:
        raise ValueError(f"range must be one of {list(RANGES)}")
    now = _utc(now or datetime.now(timezone.utc))
    active = (db.query(StrategyConfig).filter_by(is_active=True)
              .order_by(StrategyConfig.version.desc()).first())
    since = ledger_start(active) if scope == "current" else None
    days = RANGES[range_]
    today = _floor(now, "day")
    end = now

    if days is None:     # all: from the first closed trade in scope (or the ledger start)
        first = _closed(db, since, None, end, symbol)
        origin = since or (_utc(first[0].exit_time) if first else today)
        span = (today - _floor(origin, "day")).days
        bucket = "month" if span > 730 else "week" if span > 90 else "day"
        start = _floor(origin, bucket)
    else:
        bucket = "day" if days <= 90 else "week"
        start = today - DAY * (days - 1)
        if bucket == "week":
            start = _floor(start, "week")

    trades = _closed(db, since, start, end, symbol)
    buckets = []
    b = _floor(start, bucket)
    while b <= now:
        buckets.append(b)
        b = _next(b, bucket)
    rows = {k: [] for k in buckets}
    for t in trades:
        k = _floor(t.exit_time, bucket)
        if k in rows:
            rows[k].append(t)
    series, cum = [], 0.0
    for k in buckets:
        tot = _totals(rows[k])
        cum += tot["net"] or 0.0
        series.append({"bucket": k.isoformat(), "end": _next(k, bucket).isoformat(),
                       "complete": _next(k, bucket) <= now, **tot, "cumulative": round(cum, 2)})

    previous, prev_reason = None, None
    if days is None:
        prev_reason = "no previous period for 'all'"
    else:
        p_start, p_end = start - (now - start), start
        if since is not None and p_start < since:
            prev_reason = "previous period starts before the current strategy's ledger"
        else:
            previous = {"start": p_start.isoformat(), "end": p_end.isoformat(),
                        **_totals(_closed(db, since, p_start, p_end, symbol))}

    return {
        "range": range_, "bucket": bucket, "timezone": "UTC", "scope": scope, "symbol": symbol,
        "start": start.isoformat(), "end": end.isoformat(),
        "ledger_start": since.isoformat() if since else None,
        "totals": _totals(trades), "series": series,
        "previous": previous, "previous_unavailable_reason": prev_reason,
    }
