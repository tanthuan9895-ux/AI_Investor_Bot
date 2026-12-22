"""SMA trend strategy (daily, long-only spot): research spec F1b-01, owner decision 2026-12-21.

Rules, decided on CLOSED daily candles only (00:00 UTC close):
- Entry: flat on the symbol and daily close > SMA(close, sma_length) -> LONG at market.
- Exit:  in the position and a daily close <= SMA(close, sma_length) -> sell all at market.
- No stop-loss, no take-profit, no time stop.
- Size: min(max_position_pct, vol_target_pct / sigma) of equity, where sigma is the
  annualised standard deviation of the last 30 daily close-to-close returns.
  Units stay fixed after entry.

RS-1 short book (research2 spec, owner decision 2026-12-22; versions with allow_short and
short_module FAILED_RALLY), on a coin that is flat:
- Entry at a daily close: BTC close <= SMA(BTC, regime_sma_length) (bear), the coin's SMA50
  below its value 5 days ago, a high of the last 3 days reached the SMA50, close < SMA50 and
  close < previous low -> SHORT 1x USD-M perp at market.
- Stop: highest high of the last 5 days (>= 0.5% above entry); target: entry - 2R.
- Daily-close exits: BTC back above its SMA ("REGIME"), or after 15 daily bars ("TIME").
- Re-arm: after a stop/target/time exit the entry condition must be false at one close first.
- One position per coin: a LONG and a SHORT never coexist on the same symbol.
Difference from the research simulator: stops/targets are monitored on spot prices (the
executor's convention for all SHORT trades), not on perp prices.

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
from app.database.models import OHLCVCandle, PaperTrade, Signal, StrategyConfig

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
    from app.strategy.risk_manager import get_current_portfolio

    snap = get_current_portfolio(db, config)     # the active ledger's latest snapshot
    return float(snap.equity) if snap else float(config.paper_equity)


def signal_uid(symbol: str, daily_open_time: datetime, version: int) -> str:
    raw = f"{symbol}:1d:{_utc(daily_open_time).isoformat()}:v{version}"
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


# ── RS-1 short book (bear-regime failed rally) ───────────

SHORT_MODULE_FAILED_RALLY = "FAILED_RALLY"
SLOPE_LAG = 5            # SMA50 must be below its value 5 days earlier
TOUCH_WINDOW = 3         # the rally reached the SMA within the last 3 daily highs
STOP_WINDOW = 5          # stop = highest spot high of the last 5 days ...
MIN_STOP_FRAC = 0.005    # ... but at least 0.5% above the entry
DEFAULT_REGIME_SMA = 100
DEFAULT_TARGET_R = 2.0
DEFAULT_MAX_DAYS = 15
REGIME_SYMBOL = "BTCUSDT"
REARM_REASONS = ("SL", "SL_GAP", "TP", "TP_GAP", "TIME")


def short_enabled(config) -> bool:
    return (is_sma_trend(config) and bool(getattr(config, "allow_short", False))
            and getattr(config, "short_module", None) == SHORT_MODULE_FAILED_RALLY)


def regime_length(config) -> int:
    return int(getattr(config, "regime_sma_length", None) or DEFAULT_REGIME_SMA)


def btc_bear(btc_closes: list[float], m: int) -> bool | None:
    """BEAR when the BTC daily close is at/below its SMA(m); None while warming up."""
    level = sma(btc_closes, m)
    if level is None:
        return None
    return btc_closes[-1] <= level


def failed_rally(closes: list[float], highs: list[float], lows: list[float], n: int = 50) -> bool | None:
    """Falling SMA(n), a recent high reached it, and the close fell back below it and below
    the previous day's low. Evaluated at the last element; None while warming up."""
    if len(closes) < n + SLOPE_LAG or len(lows) < 2:
        return None
    now_sma, prev_sma = sma(closes, n), sma(closes[:-SLOPE_LAG], n)
    return (now_sma < prev_sma and max(highs[-TOUCH_WINDOW:]) >= now_sma
            and closes[-1] < now_sma and closes[-1] < lows[-2])


def short_levels(highs: list[float], price: float, target_r: float) -> tuple[float, float] | None:
    stop = max(max(highs[-STOP_WINDOW:]), price * (1 + MIN_STOP_FRAC))
    target = price - target_r * (stop - price)
    return (stop, target) if target > 0 else None


def _btc_closes_by_open(db: Session, until: datetime, since: datetime | None = None) -> list:
    return [(_utc(b.open_time), float(b.close)) for b in daily_bars(db, REGIME_SYMBOL, until, since=since)]


def _btc_upto(btc: list, open_time: datetime, m: int) -> list[float]:
    return [c for t, c in btc if t <= _utc(open_time)][-(m + 1):]


def short_condition_series(bars, btc: list, config) -> list[bool | None]:
    """Entry condition at every bar of `bars` (None while warming up)."""
    n, m = sma_length(config), regime_length(config)
    closes = [float(b.close) for b in bars]
    highs = [float(b.high) for b in bars]
    lows = [float(b.low) for b in bars]
    out = []
    for k, b in enumerate(bars):
        bear = btc_bear(_btc_upto(btc, b.open_time, m), m)
        rally = failed_rally(closes[:k + 1], highs[:k + 1], lows[:k + 1], n)
        vol = realized_vol_ann(closes[:k + 1])
        out.append(None if bear is None or rally is None or vol is None else bool(bear and rally))
    return out


def short_armed(db: Session, symbol: str, config, bars, conditions) -> bool:
    """After a stop/target/time exit the entry condition must have been false at >= 1 daily
    close before a new short (no re-arm needed after a regime or manual exit)."""
    last = (db.query(PaperTrade)
            .filter(PaperTrade.symbol == symbol, PaperTrade.direction == "SHORT",
                    PaperTrade.strategy_version == config.version,
                    PaperTrade.exit_time.isnot(None))
            .order_by(PaperTrade.exit_time.desc()).first())
    if last is None or last.exit_reason not in REARM_REASONS:
        return True
    exit_time = _utc(last.exit_time)
    return any(c is False for b, c in zip(bars, conditions) if _utc(b.open_time) + DAY > exit_time)


# ── Entry scan ───────────────────────────────────────────


def _store_signal(db: Session, signal: Signal, summary: dict) -> dict:
    from app.learning.outcome_collector import capture_feature_snapshot

    db.add(signal)
    db.flush()
    capture_feature_snapshot(signal, db)
    db.commit()
    logger.info("SMA trend signal generated", **summary)
    return summary


def scan_sma_trend(db: Session, symbol: str, config: StrategyConfig,
                   now: datetime | None = None) -> dict:
    """One decision per symbol per closed daily candle. Returns a summary dict."""
    now = _utc(now or datetime.now(timezone.utc))
    n = sma_length(config)
    bars = daily_bars(db, symbol, now, limit=max(n, VOL_LOOKBACK + 1) + 120)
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
    open_dirs = {d for (d,) in db.query(PaperTrade.direction)
                 .filter_by(symbol=symbol, status="OPEN").all()}
    if open_dirs:   # one position per coin: LONG spot or SHORT perp, never both
        return {"symbol": symbol, "status": "NO_SIGNAL",
                "reason": f"{'/'.join(sorted(open_dirs))} position already open"}
    if not above:
        if short_enabled(config):
            return _scan_short(db, symbol, config, bars, now)
        return {"symbol": symbol, "status": "NO_SIGNAL",
                "reason": f"daily close {closes[-1]:.4f} <= SMA{n} {level:.4f}"}

    uid = signal_uid(symbol, last.open_time, config.version)
    if db.query(Signal.id).filter_by(signal_uid=uid).first():
        return {"symbol": symbol, "status": "DUPLICATE", "signal_uid": uid}

    frac = entry_fraction(config, closes)
    price = _latest_1h_close(db, symbol)
    if frac is None or price is None or price <= 0:
        return {"symbol": symbol, "status": "BLOCKED", "reason": "no volatility estimate or price"}
    notional = frac * _equity(db, config)
    qty = notional / price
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
        approval_status="PENDING", created_at=now, expires_at=now + SIGNAL_TTL,
    )
    return _store_signal(db, signal, {
        "symbol": symbol, "signal_uid": uid, "direction": "LONG", "status": "STRONG_PROPOSAL",
        "approval_status": "PENDING", "entry": signal.entry_price,
        "size_pct": round(frac * 100, 2), "notional": signal.position_size_usdt})


def _scan_short(db: Session, symbol: str, config, bars, now: datetime) -> dict:
    """RS-1 short book: BTC bear regime + failed rally at a falling SMA -> SHORT 1x perp."""
    m = regime_length(config)
    btc = _btc_closes_by_open(db, now, since=_utc(bars[0].open_time) - DAY * (m + 2))
    conditions = short_condition_series(bars, btc, config)
    last = bars[-1]
    if conditions[-1] is None:
        return {"symbol": symbol, "status": "BLOCKED", "reason": "short rule warming up"}
    if not conditions[-1]:
        bear = btc_bear(_btc_upto(btc, last.open_time, m), m)
        return {"symbol": symbol, "status": "NO_SIGNAL",
                "reason": ("below SMA, no failed rally" if bear else
                           f"below SMA; BTC above its SMA{m} (no shorts in bull regime)")}
    if not short_armed(db, symbol, config, bars, conditions):
        return {"symbol": symbol, "status": "NO_SIGNAL",
                "reason": "short not re-armed since the last stop/target/time exit"}
    uid = signal_uid(symbol, last.open_time, config.version)
    if db.query(Signal.id).filter_by(signal_uid=uid).first():
        return {"symbol": symbol, "status": "DUPLICATE", "signal_uid": uid}

    closes = [float(b.close) for b in bars]
    highs = [float(b.high) for b in bars]
    frac = entry_fraction(config, closes)
    price = _latest_1h_close(db, symbol)
    target_r = float(getattr(config, "short_target_r", None) or DEFAULT_TARGET_R)
    levels = short_levels(highs, price, target_r) if price and price > 0 else None
    if frac is None or levels is None:
        return {"symbol": symbol, "status": "BLOCKED", "reason": "no volatility estimate, price or levels"}
    stop, target = levels
    notional = frac * _equity(db, config)
    qty = notional / price
    n = sma_length(config)
    signal = Signal(
        signal_uid=uid, strategy_version=config.version, symbol=symbol, direction="SHORT",
        status="STRONG_PROPOSAL",
        score_total=100.0, score_trend=0.0, score_pullback=0.0, score_momentum=0.0,
        score_volume=0.0, score_rr=0.0,
        entry_price=round(price, 8), stop_loss=round(stop, 8), take_profit=round(target, 8),
        position_size_usdt=round(notional, 2), position_size_qty=round(qty, 6),
        planned_rr=target_r, risk_usdt=round(qty * (stop - price), 2),
        trend_1d="DOWN", trend_4h=None,
        setup_description=(f"RS-1 short: BTC <= SMA{m} (bear), SMA{n} falling, rally to SMA{n} failed "
                           f"(close {closes[-1]:.4f} < SMA{n} {sma(closes, n):.4f} and < prior low). "
                           f"Stop {stop:.4f} (5-day high), target {target:.4f} ({target_r}R), "
                           f"max {getattr(config, 'short_max_days', None) or DEFAULT_MAX_DAYS} days, "
                           f"cover if BTC closes above SMA{m}. Size {frac * 100:.1f}% of equity, 1x perp."),
        trigger_timeframe="1d", trigger_open_time=last.open_time,
        approval_status="PENDING", created_at=now, expires_at=now + SIGNAL_TTL,
    )
    return _store_signal(db, signal, {
        "symbol": symbol, "signal_uid": uid, "direction": "SHORT", "status": "STRONG_PROPOSAL",
        "approval_status": "PENDING", "entry": signal.entry_price, "stop": signal.stop_loss,
        "target": signal.take_profit, "size_pct": round(frac * 100, 2),
        "notional": signal.position_size_usdt})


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


def find_short_signal_exit(db: Session, trade: PaperTrade, config, now: datetime):
    """Daily-close exits of an RS-1 short: the regime turned bull ("REGIME") or the 15th
    daily bar since entry closed ("TIME"). Returns (reference=close, reason, close_time)."""
    m = regime_length(config)
    max_days = int(getattr(config, "short_max_days", None) or DEFAULT_MAX_DAYS)
    entry = _utc(trade.entry_time)
    day0 = entry.replace(hour=0, minute=0, second=0, microsecond=0)
    bars = daily_bars(db, trade.symbol, _utc(now), since=day0)
    btc = _btc_closes_by_open(db, _utc(now), since=day0 - DAY * (m + 2))
    held = 0
    for b in bars:
        close_time = _utc(b.open_time) + DAY
        if close_time <= entry:
            continue
        held += 1
        if btc_bear(_btc_upto(btc, b.open_time, m), m) is False:
            return float(b.close), "REGIME", close_time
        if held >= max_days:
            return float(b.close), "TIME", close_time
    return None
