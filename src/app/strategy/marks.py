"""Mark-price convention for open paper positions (documented in TRADING_COST_ENGINE.md §9).

1. Mid of the newest order book snapshot observed at or before `now`, if it is no older
   than MAX_MARK_AGE_SECONDS  -> source ORDER_BOOK_MID (OBSERVED).
2. Otherwise the close of the newest 1h candle (closed or forming) -> source
   LAST_1H_CANDLE_CLOSE, with its time, so the UI can show how old the mark is.
3. Otherwise no mark (None): unrealized PnL is reported as unavailable, never as 0.

Perp (SHORT) positions are marked on the same spot reference; funding settled since entry
(app.costs.funding) is reported separately by accrued_funding and added by the callers.
"""

from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.costs.funding import MAX_FUNDING_INTERVAL, FundingResult, settle
from app.costs.service import latest_snapshot, load_funding_series, spot_close_fallback
from app.database.models import MARKET_PERP, OHLCVCandle

MAX_MARK_AGE_SECONDS = 600


@dataclass(frozen=True)
class Mark:
    price: float
    source: str
    as_of: datetime


def _utc(dt):
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def mark_price(db: Session, symbol: str, now: datetime | None = None) -> Mark | None:
    now = now or datetime.now(timezone.utc)
    snap = latest_snapshot(db, symbol, now)
    if snap and (now - _utc(snap.observed_at)).total_seconds() <= MAX_MARK_AGE_SECONDS:
        return Mark(float(snap.mid), "ORDER_BOOK_MID", _utc(snap.observed_at))
    candle = (db.query(OHLCVCandle)
              .filter(OHLCVCandle.symbol == symbol, OHLCVCandle.timeframe == "1h",
                      OHLCVCandle.open_time <= now)
              .order_by(OHLCVCandle.open_time.desc()).first())
    if candle:
        as_of = min(_utc(candle.close_time), now)
        return Mark(float(candle.close), "LAST_1H_CANDLE_CLOSE", as_of)
    return None


def unrealized_pnl(trade, mark: Mark | None) -> float | None:
    """(mark - entry fill) * qty * side - entry fee. Exit costs are NOT deducted."""
    if mark is None:
        return None
    s = 1 if trade.direction == "LONG" else -1
    return s * (mark.price - trade.actual_entry) * trade.quantity - (trade.entry_fee or 0.0)


def settle_funding(db: Session, trade, until: datetime) -> FundingResult:
    """Funding of a perp trade over (entry, until] from stored public funding rates."""
    entry = _utc(trade.entry_time)
    series = load_funding_series(db, trade.symbol, entry - 2 * MAX_FUNDING_INTERVAL, until)
    return settle(series, direction=trade.direction, quantity=trade.quantity, entry_time=entry,
                  exit_time=until, mark_fallback=spot_close_fallback(db, trade.symbol))


def accrued_funding(db: Session, trade, now: datetime | None = None) -> float:
    """Funding received (+) / paid (-) since entry by an open perp position; 0 for spot."""
    if getattr(trade, "market", None) != MARKET_PERP:
        return 0.0
    return float(settle_funding(db, trade, _utc(now or datetime.now(timezone.utc))).amount)
