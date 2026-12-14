"""
Feature/indicator engine — computes technical indicators from stored OHLCV candles.
All calculations are deterministic (no LLM involvement).

Indicators: EMA20/50/200, RSI-14, MACD(12,26,9), ATR-14, ATR%, Volume Ratio.
"""

from datetime import datetime, timezone

import numpy as np
import pandas as pd
import structlog
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import Indicator, OHLCVCandle

logger = structlog.get_logger()


def _compute_ema(series: pd.Series, period: int) -> pd.Series:
    return series.ewm(span=period, adjust=False).mean()


def _compute_rsi(close: pd.Series, period: int = 14) -> pd.Series:
    delta = close.diff()
    gain = delta.where(delta > 0, 0.0)
    loss = (-delta).where(delta < 0, 0.0)
    avg_gain = gain.ewm(com=period - 1, min_periods=period).mean()
    avg_loss = loss.ewm(com=period - 1, min_periods=period).mean()
    rs = avg_gain / avg_loss
    return 100 - (100 / (1 + rs))


def _compute_macd(
    close: pd.Series,
    fast: int = 12,
    slow: int = 26,
    signal: int = 9,
) -> tuple[pd.Series, pd.Series, pd.Series]:
    ema_fast = _compute_ema(close, fast)
    ema_slow = _compute_ema(close, slow)
    macd_line = ema_fast - ema_slow
    macd_signal = _compute_ema(macd_line, signal)
    macd_hist = macd_line - macd_signal
    return macd_line, macd_signal, macd_hist


def _compute_atr(
    high: pd.Series,
    low: pd.Series,
    close: pd.Series,
    period: int = 14,
) -> pd.Series:
    prev_close = close.shift(1)
    tr = pd.concat([
        high - low,
        (high - prev_close).abs(),
        (low - prev_close).abs(),
    ], axis=1).max(axis=1)
    return tr.ewm(span=period, adjust=False).mean()


def compute_indicators(symbol: str, timeframe: str) -> dict:
    """
    Compute all indicators for a symbol/timeframe and store in the database.
    Returns summary of what was computed.
    """
    db = SessionLocal()
    try:
        # Load candles ordered by time
        candles = (
            db.query(OHLCVCandle)
            .filter_by(symbol=symbol, timeframe=timeframe)
            .order_by(OHLCVCandle.open_time.asc())
            .all()
        )

        if len(candles) < 200:
            logger.warning(
                "Insufficient candles for full indicator computation",
                symbol=symbol,
                timeframe=timeframe,
                count=len(candles),
            )
            if len(candles) < 30:
                return {"symbol": symbol, "timeframe": timeframe, "computed": 0, "reason": "too few candles"}

        # Build DataFrame
        df = pd.DataFrame([{
            "open_time": c.open_time,
            "open": c.open,
            "high": c.high,
            "low": c.low,
            "close": c.close,
            "volume": c.volume,
        } for c in candles])

        df.set_index("open_time", inplace=True)
        df.sort_index(inplace=True)

        # Compute indicators
        df["ema_20"] = _compute_ema(df["close"], 20)
        df["ema_50"] = _compute_ema(df["close"], 50)
        df["ema_200"] = _compute_ema(df["close"], 200)
        df["rsi_14"] = _compute_rsi(df["close"], 14)

        macd_line, macd_signal, macd_hist = _compute_macd(df["close"])
        df["macd_line"] = macd_line
        df["macd_signal"] = macd_signal
        df["macd_histogram"] = macd_hist

        df["atr_14"] = _compute_atr(df["high"], df["low"], df["close"], 14)
        df["atr_percent"] = (df["atr_14"] / df["close"]) * 100

        # Volume ratio: current volume / 20-period SMA of volume
        vol_sma = df["volume"].rolling(window=20).mean()
        df["volume_ratio"] = df["volume"] / vol_sma

        # Replace NaN/inf with None for DB storage
        df = df.replace([np.inf, -np.inf], np.nan)

        # Build rows for upsert
        rows = []
        for open_time, row in df.iterrows():
            rows.append({
                "symbol": symbol,
                "timeframe": timeframe,
                "open_time": open_time,
                "ema_20": None if pd.isna(row["ema_20"]) else round(row["ema_20"], 8),
                "ema_50": None if pd.isna(row["ema_50"]) else round(row["ema_50"], 8),
                "ema_200": None if pd.isna(row["ema_200"]) else round(row["ema_200"], 8),
                "rsi_14": None if pd.isna(row["rsi_14"]) else round(row["rsi_14"], 4),
                "macd_line": None if pd.isna(row["macd_line"]) else round(row["macd_line"], 8),
                "macd_signal": None if pd.isna(row["macd_signal"]) else round(row["macd_signal"], 8),
                "macd_histogram": None if pd.isna(row["macd_histogram"]) else round(row["macd_histogram"], 8),
                "atr_14": None if pd.isna(row["atr_14"]) else round(row["atr_14"], 8),
                "atr_percent": None if pd.isna(row["atr_percent"]) else round(row["atr_percent"], 4),
                "volume_ratio": None if pd.isna(row["volume_ratio"]) else round(row["volume_ratio"], 4),
            })

        # Batch upsert
        if rows:
            # Process in chunks to avoid oversized queries
            chunk_size = 500
            for i in range(0, len(rows), chunk_size):
                chunk = rows[i : i + chunk_size]
                stmt = pg_insert(Indicator).values(chunk)
                stmt = stmt.on_conflict_do_update(
                    constraint="uq_indicator",
                    set_={
                        "ema_20": stmt.excluded.ema_20,
                        "ema_50": stmt.excluded.ema_50,
                        "ema_200": stmt.excluded.ema_200,
                        "rsi_14": stmt.excluded.rsi_14,
                        "macd_line": stmt.excluded.macd_line,
                        "macd_signal": stmt.excluded.macd_signal,
                        "macd_histogram": stmt.excluded.macd_histogram,
                        "atr_14": stmt.excluded.atr_14,
                        "atr_percent": stmt.excluded.atr_percent,
                        "volume_ratio": stmt.excluded.volume_ratio,
                    },
                )
                db.execute(stmt)

            db.commit()

        summary = {
            "symbol": symbol,
            "timeframe": timeframe,
            "candles": len(candles),
            "computed": len(rows),
        }
        logger.info("Indicators computed", **summary)
        return summary

    except Exception as e:
        db.rollback()
        logger.error("Indicator computation failed", symbol=symbol, timeframe=timeframe, error=str(e))
        raise
    finally:
        db.close()


def compute_all_indicators() -> list[dict]:
    """Compute indicators for all symbol/timeframe combinations."""
    from app.collector.collector_service import SYMBOLS, TIMEFRAMES

    results = []
    for symbol in SYMBOLS:
        for timeframe in TIMEFRAMES:
            result = compute_indicators(symbol, timeframe)
            results.append(result)
    return results
