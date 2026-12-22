"""Data API endpoints — candles, indicators, freshness, backfill triggers."""

import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.collector.collector_service import SYMBOLS, TIMEFRAMES, CollectorService
from app.collector.indicator_engine import compute_all_indicators, compute_indicators
from app.collector.validator import check_data_freshness
from app.database.database import get_db
from app.database.models import DataFreshness, Indicator, OHLCVCandle

router = APIRouter(prefix="/api/data", tags=["data"])


# ── Candles ──────────────────────────────────────────────


@router.get("/candles/{symbol}/{timeframe}")
def get_candles(
    symbol: str,
    timeframe: str,
    limit: int = Query(default=100, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """Get stored OHLCV candles for a symbol/timeframe."""
    symbol = symbol.upper()
    if symbol not in SYMBOLS:
        raise HTTPException(400, f"Symbol must be one of {SYMBOLS}")
    if timeframe not in TIMEFRAMES:
        raise HTTPException(400, f"Timeframe must be one of {TIMEFRAMES}")

    candles = (
        db.query(OHLCVCandle)
        .filter_by(symbol=symbol, timeframe=timeframe)
        .order_by(OHLCVCandle.open_time.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "count": len(candles),
        "candles": [
            {
                "open_time": c.open_time.isoformat(),
                "close_time": c.close_time.isoformat(),
                "open": c.open,
                "high": c.high,
                "low": c.low,
                "close": c.close,
                "volume": c.volume,
                "quote_volume": c.quote_volume,
                "trades_count": c.trades_count,
                "is_closed": c.is_closed,
            }
            for c in candles
        ],
    }


# ── Indicators ───────────────────────────────────────────


@router.get("/indicators/{symbol}/{timeframe}")
def get_indicators(
    symbol: str,
    timeframe: str,
    limit: int = Query(default=100, le=1000),
    db: Session = Depends(get_db),
):
    """Get computed indicators for a symbol/timeframe."""
    symbol = symbol.upper()

    indicators = (
        db.query(Indicator)
        .filter_by(symbol=symbol, timeframe=timeframe)
        .order_by(Indicator.open_time.desc())
        .limit(limit)
        .all()
    )

    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "count": len(indicators),
        "indicators": [
            {
                "open_time": ind.open_time.isoformat(),
                "ema_20": ind.ema_20,
                "ema_50": ind.ema_50,
                "ema_200": ind.ema_200,
                "rsi_14": ind.rsi_14,
                "macd_line": ind.macd_line,
                "macd_signal": ind.macd_signal,
                "macd_histogram": ind.macd_histogram,
                "atr_14": ind.atr_14,
                "atr_percent": ind.atr_percent,
                "volume_ratio": ind.volume_ratio,
            }
            for ind in indicators
        ],
    }


@router.get("/sma/{symbol}/{timeframe}")
def get_sma(
    symbol: str,
    timeframe: str,
    length: int = Query(default=50, ge=2, le=400),
    limit: int = Query(default=200, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    """Simple moving average of closed-candle closes (the same formula the SMA trend strategy uses).

    Read-only: computed from stored candles on request; points are newest last and start once
    `length` closed candles exist (no warm-up values are invented).
    """
    from app.strategy.sma_trend import sma

    symbol = symbol.upper()
    if timeframe not in TIMEFRAMES:
        raise HTTPException(400, f"Timeframe must be one of {TIMEFRAMES}")
    rows = (
        db.query(OHLCVCandle.open_time, OHLCVCandle.close)
        .filter_by(symbol=symbol, timeframe=timeframe, is_closed=True)
        .order_by(OHLCVCandle.open_time.desc())
        .limit(limit + length - 1)
        .all()
    )[::-1]
    closes = [float(c) for _, c in rows]
    points = []
    for i in range(length - 1, len(rows)):
        value = sma(closes[: i + 1], length)
        points.append({"open_time": rows[i][0].isoformat(), "sma": round(value, 8)})
    return {"symbol": symbol, "timeframe": timeframe, "length": length,
            "count": len(points), "points": points[-limit:]}


# ── Freshness ────────────────────────────────────────────


@router.get("/freshness")
def get_all_freshness(db: Session = Depends(get_db)):
    """Check data freshness for all symbol/timeframe pairs."""
    results = []
    for symbol in SYMBOLS:
        for timeframe in TIMEFRAMES:
            freshness = (
                db.query(DataFreshness)
                .filter_by(symbol=symbol, timeframe=timeframe)
                .first()
            )
            latest = freshness.latest_closed_open_time if freshness else None
            check = check_data_freshness(latest, timeframe)
            check["symbol"] = symbol
            check["timeframe"] = timeframe
            if freshness:
                check["candle_count"] = freshness.candle_count
                check["gap_count"] = freshness.gap_count
            results.append(check)

    all_fresh = all(r["is_fresh"] for r in results)
    return {
        "all_fresh": all_fresh,
        "signal_generation_allowed": all_fresh,
        "details": results,
    }


@router.get("/freshness/{symbol}/{timeframe}")
def get_freshness(
    symbol: str,
    timeframe: str,
    db: Session = Depends(get_db),
):
    """Check data freshness for a specific symbol/timeframe."""
    symbol = symbol.upper()
    if symbol not in SYMBOLS:
        raise HTTPException(400, f"Symbol must be one of {SYMBOLS}")
    if timeframe not in TIMEFRAMES:
        raise HTTPException(400, f"Timeframe must be one of {TIMEFRAMES}")
    freshness = (
        db.query(DataFreshness)
        .filter_by(symbol=symbol, timeframe=timeframe)
        .first()
    )
    latest = freshness.latest_closed_open_time if freshness else None
    return check_data_freshness(latest, timeframe)


# ── Stats ────────────────────────────────────────────────


@router.get("/stats")
def get_data_stats(db: Session = Depends(get_db)):
    """Get total candle/indicator counts per symbol/timeframe."""
    candle_counts = (
        db.query(
            OHLCVCandle.symbol,
            OHLCVCandle.timeframe,
            func.count(OHLCVCandle.id),
            func.min(OHLCVCandle.open_time),
            func.max(OHLCVCandle.open_time),
        )
        .group_by(OHLCVCandle.symbol, OHLCVCandle.timeframe)
        .all()
    )

    indicator_counts = (
        db.query(
            Indicator.symbol,
            Indicator.timeframe,
            func.count(Indicator.id),
        )
        .group_by(Indicator.symbol, Indicator.timeframe)
        .all()
    )

    ind_map = {(r[0], r[1]): r[2] for r in indicator_counts}

    return {
        "pairs": [
            {
                "symbol": r[0],
                "timeframe": r[1],
                "candles": r[2],
                "indicators": ind_map.get((r[0], r[1]), 0),
                "earliest": r[3].isoformat() if r[3] else None,
                "latest": r[4].isoformat() if r[4] else None,
            }
            for r in candle_counts
        ]
    }


# ── Triggers ─────────────────────────────────────────────


# State of the one background backfill this process may run (reset on restart).
BACKFILL_STATE: dict = {"status": "idle", "started_at": None, "finished_at": None,
                        "results": None, "error": None}
_backfill_task: asyncio.Task | None = None


async def _run_backfill() -> None:
    service = CollectorService()
    try:
        BACKFILL_STATE["results"] = await service.backfill_all()
        BACKFILL_STATE["status"] = "complete"
    except Exception as e:  # reported through /backfill/status, never swallowed silently
        BACKFILL_STATE["status"] = "failed"
        BACKFILL_STATE["error"] = str(e)
    finally:
        BACKFILL_STATE["finished_at"] = datetime.now(timezone.utc).isoformat()
        await service.close()


@router.post("/backfill", status_code=202)
async def trigger_backfill():
    """Start a full historical backfill for all symbols/timeframes in the background.

    Returns at once; poll GET /api/data/backfill/status. A second start while one runs is refused.
    """
    global _backfill_task
    if BACKFILL_STATE["status"] == "running":
        raise HTTPException(409, "A backfill is already running")
    BACKFILL_STATE.update(status="running", started_at=datetime.now(timezone.utc).isoformat(),
                          finished_at=None, results=None, error=None)
    _backfill_task = asyncio.create_task(_run_backfill())
    return {"status": "started", "started_at": BACKFILL_STATE["started_at"]}


@router.get("/backfill/status")
def backfill_status():
    """Progress of the background backfill: idle / running / complete / failed."""
    return dict(BACKFILL_STATE)


@router.post("/backfill/{symbol}/{timeframe}")
async def trigger_backfill_single(symbol: str, timeframe: str, days: int = Query(default=None)):
    """Trigger backfill for a specific symbol/timeframe."""
    symbol = symbol.upper()
    if symbol not in SYMBOLS:
        raise HTTPException(400, f"Symbol must be one of {SYMBOLS}")
    if timeframe not in TIMEFRAMES:
        raise HTTPException(400, f"Timeframe must be one of {TIMEFRAMES}")

    service = CollectorService()
    try:
        result = await service.backfill(symbol, timeframe, days=days)
        return result
    finally:
        await service.close()


@router.post("/collect")
async def trigger_collect():
    """Trigger incremental collection for all symbols/timeframes."""
    service = CollectorService()
    try:
        results = await service.collect_all_latest()
        return {"status": "complete", "results": results}
    finally:
        await service.close()


@router.post("/compute-indicators")
def trigger_compute_indicators():
    """Recompute all indicators from stored candles."""
    results = compute_all_indicators()
    return {"status": "complete", "results": results}


@router.post("/compute-indicators/{symbol}/{timeframe}")
def trigger_compute_indicators_single(symbol: str, timeframe: str):
    """Recompute indicators for a specific symbol/timeframe."""
    symbol = symbol.upper()
    result = compute_indicators(symbol, timeframe)
    return result
