"""SMA trend strategy (daily, long-only spot): research spec F1b-01, owner decision 2026-12-21.

Rules, decided on CLOSED daily candles only (00:00 UTC close):
- Entry: flat on the symbol and daily close > SMA(close, sma_length) -> LONG at market.
- Exit:  in the position and a daily close <= SMA(close, sma_length) -> sell all at market.
- No stop-loss, no take-profit, no time stop.
- Size: min(max_position_pct, vol_target_pct / sigma) of equity, where sigma is the
  annualised standard deviation of the last 30 daily close-to-close returns.
  Units stay fixed after entry.

Not implemented: the research spec also trimmed a position back to 25% of equity when a
rally pushed it above that. Without the trim the selection-period Sharpe was 1.80 instead
of 1.90 (research variant F1-06). The paper trade model has no partial exits.

Paper trading only: this module writes Signal rows; execution is the unchanged
simulated executor behind the normal approval and risk checks.
"""

import hashlib
import math
from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy.orm import Session

from app.collector.validator import check_data_freshness
from app.database.models import OHLCVCandle, PaperTrade, PortfolioState, Signal, StrategyConfig

logger = structlog.get_logger()

STRATEGY_PULLBACK = "PULLBACK"
STRATEGY_SMA_TREND = "SMA_TREND"
VOL_LOOKBACK = 30          # daily returns in the volatility estimate
DEFAULT_SMA_LENGTH = 50
DEFAULT_VOL_TARGET_PCT = 10.0
DEFAULT_CAP_PCT = 25.0
SIGNAL_TTL = timedelta(hours=4)
EXIT_REASON = "SIGNAL"
DAY = timedelta(days=1)


def is_sma_trend(config) -> bool:
    return getattr(config, "strategy_type", None) == STRATEGY_SMA_TREND


def sma_length(config) -> int:
    return int(getattr(config, "sma_length", None) or DEFAULT_SMA_LENGTH)


# ── Pure rules (shared with tests) ───────────────────────


def sma(closes: list[float], n: int) -> float | None:
    if n <= 0 or len(closes) < n:
        return None
    return sum(closes[-n:]) / n


def realized_vol_ann(closes: list[float], n: int = VOL_LOOKBACK) -> float | None:
    """Sample std (ddof=1) of the last n close-to-close returns, x sqrt(365)."""
    if len(closes) < n + 1:
        return None
    window = closes[-(n + 1):]
    rets = [window[i] / window[i - 1] - 1 for i in range(1, len(window))]
    mean = sum(rets) / n
    var = sum((r - mean) ** 2 for r in rets) / (n - 1)
    return math.sqrt(var) * math.sqrt(365)


def wants_long(closes: list[float], n: int) -> bool | None:
    """True above the SMA, False at/below it, None while warming up."""
    m = sma(closes, n)
    if m is None:
        return None
    return closes[-1] > m


def entry_fraction(config, closes: list[float]) -> float | None:
    """Fraction of equity to buy: min(cap, vol_target / sigma); None if sigma is unknown."""
    vol = realized_vol_ann(closes)
    if vol is None or vol <= 0:
        return None
    cap = (getattr(config, "max_position_pct", None) or DEFAULT_CAP_PCT) / 100
    target = (getattr(config, "vol_target_pct", None) or DEFAULT_VOL_TARGET_PCT) / 100
    return min(cap, target / vol)


# ── Data access ──────────────────────────────────────────


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def daily_bars(db: Session, symbol: str, until: datetime, since: datetime | None = None,
               limit: int | None = None) -> list[OHLCVCandle]:
    """Closed 1d candles whose close (open_time + 1 day) is <= `until`, oldest first."""
    q = (db.query(OHLCVCandle)
         .filter(OHLCVCandle.symbol == symbol, OHLCVCandle.timeframe == "1d",
                 OHLCVCandle.is_closed.is_(True), OHLCVCandle.open_time <= until - DAY))
    if since is not None:
        q = q.filter(OHLCVCandle.open_time >= since)
    if limit is not None:
        return list(reversed(q.order_by(OHLCVCandle.open_time.desc()).limit(limit).all()))
    return q.order_by(OHLCVCandle.open_time).all()


def _latest_1h_close(db: Session, symbol: str) -> float | None:
    row = (db.query(OHLCVCandle.close)
           .filter(OHLCVCandle.symbol == symbol, OHLCVCandle.timeframe == "1h",
                   OHLCVCandle.is_closed.is_(True))
           .order_by(OHLCVCandle.open_time.desc()).first())
    return float(row[0]) if row else None


def _equity(db: Session, config: StrategyConfig) -> float:
    snap = db.query(PortfolioState).order_by(PortfolioState.id.desc()).first()
    return float(snap.equity) if snap else float(config.paper_equity)


def signal_uid(symbol: str, daily_open_time: datetime, version: int) -> str:
    raw = f"{symbol}:1d:{_utc(daily_open_time).isoformat()}:v{version}"
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


# ── Entry scan ───────────────────────────────────────────


def scan_sma_trend(db: Session, symbol: str, config: StrategyConfig,
                   now: datetime | None = None) -> dict:
    """One decision per symbol per closed daily candle. Returns a summary dict."""
    from app.learning.outcome_collector import capture_feature_snapshot

    now = _utc(now or datetime.now(timezone.utc))
    n = sma_length(config)
    bars = daily_bars(db, symbol, now, limit=max(n, VOL_LOOKBACK + 1) + 5)
    if not bars:
        return {"symbol": symbol, "status": "BLOCKED", "reason": "no closed daily candles"}
    last = bars[-1]
    fresh = check_data_freshness(_utc(last.open_time), "1d", now)
    if not fresh["is_fresh"]:
        return {"symbol": symbol, "status": "BLOCKED", "reason": "stale daily candles"}
    closes = [float(b.close) for b in bars]
    above = wants_long(closes, n)
    if above is None:
        return {"symbol": symbol, "status": "BLOCKED", "reason": f"fewer than {n} daily closes"}
    level = sma(closes, n)
    if not above:
        return {"symbol": symbol, "status": "NO_SIGNAL",
                "reason": f"daily close {closes[-1]:.4f} <= SMA{n} {level:.4f}"}
    if db.query(PaperTrade.id).filter_by(symbol=symbol, direction="LONG", status="OPEN").first():
        return {"symbol": symbol, "status": "NO_SIGNAL", "reason": "LONG position already open"}

    uid = signal_uid(symbol, last.open_time, config.version)
    if db.query(Signal.id).filter_by(signal_uid=uid).first():
        return {"symbol": symbol, "status": "DUPLICATE", "signal_uid": uid}

    frac = entry_fraction(config, closes)
    price = _latest_1h_close(db, symbol)
    if frac is None or price is None or price <= 0:
        return {"symbol": symbol, "status": "BLOCKED", "reason": "no volatility estimate or price"}
    equity = _equity(db, config)
    notional = frac * equity
    qty = notional / price

    created_at = now
    signal = Signal(
        signal_uid=uid, strategy_version=config.version, symbol=symbol, direction="LONG",
        status="STRONG_PROPOSAL",
        score_total=100.0, score_trend=0.0, score_pullback=0.0, score_momentum=0.0,
        score_volume=0.0, score_rr=0.0,
        entry_price=round(price, 8), stop_loss=None, take_profit=None,
        position_size_usdt=round(notional, 2), position_size_qty=round(qty, 6),
        planned_rr=0.0,
        risk_usdt=round(notional, 2),   # no stop: the whole position is at risk
        trend_1d="UP", trend_4h=None,
        setup_description=(f"SMA{n} trend: daily close {closes[-1]:.4f} > SMA{n} {level:.4f}; "
                           f"size {frac * 100:.1f}% of equity "
                           f"(vol {realized_vol_ann(closes) * 100:.0f}%/yr). "
                           f"No stop/target: exits on a daily close <= SMA{n}."),
        trigger_timeframe="1d", trigger_open_time=last.open_time,
        approval_status="PENDING", created_at=created_at, expires_at=created_at + SIGNAL_TTL,
    )
    db.add(signal)
    db.flush()
    capture_feature_snapshot(signal, db)
    db.commit()
    summary = {"symbol": symbol, "signal_uid": uid, "direction": "LONG",
               "status": "STRONG_PROPOSAL", "approval_status": "PENDING",
               "entry": signal.entry_price, "size_pct": round(frac * 100, 2),
               "notional": signal.position_size_usdt}
    logger.info("SMA trend signal generated", **summary)
    return summary


# ── Exit rule ────────────────────────────────────────────


def find_sma_exit(db: Session, trade: PaperTrade, config, now: datetime):
    """First closed daily candle ending after entry whose close <= SMA:
    (reference=close, "SIGNAL", exit_time=candle close) or None."""
    n = sma_length(config)
    entry = _utc(trade.entry_time)
    since = entry - DAY * (n + 2)
    bars = daily_bars(db, trade.symbol, _utc(now), since=since)
    closes: list[float] = []
    for b in bars:
        closes.append(float(b.close))
        close_time = _utc(b.open_time) + DAY
        if close_time <= entry:
            continue
        if wants_long(closes, n) is False:
            return float(b.close), EXIT_REASON, close_time
    return None
