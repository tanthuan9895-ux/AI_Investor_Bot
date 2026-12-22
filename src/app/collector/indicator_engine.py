"""
Feature/indicator engine — computes technical indicators from stored OHLCV candles.
All calculations are deterministic (no LLM involvement).

Indicators: EMA20/50/200, RSI-14, MACD(12,26,9), ATR-14, ATR%, Volume Ratio.

Conventions (standard TA-Lib / Wilder definitions):
- Only CLOSED candles are used. The forming candle never gets indicator values.
- EMA(n) is seeded with the SMA of the first n values. Earlier rows are NULL.
- ATR(n) and RSI(n) use Wilder smoothing (alpha = 1/n), seeded with an SMA.
- MACD line is valid from bar 26. The signal line (EMA9 of MACD) is valid from bar 34.
- A row whose indicators are all populated is IMMUTABLE: later recomputations never
  overwrite it, so the inputs of past signals stay reproducible. Rows that still
  contain warm-up NULLs may be filled in when more history becomes available.
"""

import numpy as np
import pandas as pd
import structlog
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.database.database import SessionLocal
from app.database.models import Indicator, OHLCVCandle

logger = structlog.get_logger()

INDICATOR_COLUMNS = [
    "ema_20", "ema_50", "ema_200", "rsi_14", "macd_line", "macd_signal",
    "macd_histogram", "atr_14", "atr_percent", "volume_ratio",
]


def _seeded_recursive(values: np.ndarray, period: int, alpha: float) -> np.ndarray:
    """Recursive smoothing seeded with the SMA of the first `period` valid values.

    Leading NaNs in `values` are skipped (needed for the MACD signal line).
    """
    out = np.full(len(values), np.nan)
    valid = np.flatnonzero(~np.isnan(values))
    if len(valid) < period:
        return out
    first = valid[0]
    if np.isnan(values[first:first + period]).any():
        return out
    seed_idx = first + period - 1
    prev = float(np.mean(values[first:first + period]))
    out[seed_idx] = prev
    for i in range(seed_idx + 1, len(values)):
        prev = alpha * values[i] + (1 - alpha) * prev
        out[i] = prev
    return out


def _compute_ema(series: pd.Series, period: int) -> pd.Series:
    vals = _seeded_recursive(series.to_numpy(dtype=float), period, 2.0 / (period + 1))
    return pd.Series(vals, index=series.index)


def _wilder(series: pd.Series, period: int) -> pd.Series:
    vals = _seeded_recursive(series.to_numpy(dtype=float), period, 1.0 / period)
    return pd.Series(vals, index=series.index)


def _compute_rsi(close: pd.Series, period: int = 14) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = (-delta).clip(lower=0)
    avg_gain = _wilder(gain, period)
    avg_loss = _wilder(loss, period)
    rsi = 100 - (100 / (1 + avg_gain / avg_loss))
    # No losses at all in the window -> RSI 100 (avoid inf/NaN from division by zero)
    rsi = rsi.where(~((avg_loss == 0) & avg_gain.notna()), 100.0)
    return rsi


def _compute_macd(
    close: pd.Series,
    fast: int = 12,
    slow: int = 26,
    signal: int = 9,
) -> tuple[pd.Series, pd.Series, pd.Series]:
    macd_line = _compute_ema(close, fast) - _compute_ema(close, slow)
    macd_signal = _compute_ema(macd_line, signal)
    return macd_line, macd_signal, macd_line - macd_signal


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
    tr.iloc[0] = np.nan  # first bar has no previous close
    return _wilder(tr, period)


def compute_indicator_frame(df: pd.DataFrame) -> pd.DataFrame:
    """Pure function: OHLCV frame (sorted by time) -> frame of indicator columns."""
    out = pd.DataFrame(index=df.index)
    out["ema_20"] = _compute_ema(df["close"], 20)
    out["ema_50"] = _compute_ema(df["close"], 50)
    out["ema_200"] = _compute_ema(df["close"], 200)
    out["rsi_14"] = _compute_rsi(df["close"], 14)
    macd_line, macd_signal, macd_hist = _compute_macd(df["close"])
    out["macd_line"] = macd_line
    out["macd_signal"] = macd_signal
    out["macd_histogram"] = macd_hist
    out["atr_14"] = _compute_atr(df["high"], df["low"], df["close"], 14)
    out["atr_percent"] = (out["atr_14"] / df["close"]) * 100
    vol_sma = df["volume"].rolling(window=20, min_periods=20).mean()
    out["volume_ratio"] = df["volume"] / vol_sma
    return out.replace([np.inf, -np.inf], np.nan)


# Incremental updates use the most recent bars only. The seed's influence decays as
# (1 - alpha)^n: for EMA200 (alpha 2/201) over 3000 bars that is ~1e-13, far below the
# stored 8-decimal precision, so the values equal a full-history computation.
INCREMENTAL_LOOKBACK = 3000


def compute_indicators(symbol: str, timeframe: str, lookback: int | None = None) -> dict:
    """
    Compute all indicators for a symbol/timeframe and store in the database.
    With `lookback`, only the latest `lookback` closed candles are used (incremental
    update; complete rows are frozen, since a window's first values are only approximate).
    Without it, the whole history is the ground truth: any stored row that differs from it
    is rewritten. That repairs rows computed before older history was backfilled (a
    recursive EMA seeded later gives different values). Returns a summary.
    """
    db = SessionLocal()
    try:
        # Load CLOSED candles ordered by time
        q = (
            db.query(OHLCVCandle)
            .filter_by(symbol=symbol, timeframe=timeframe, is_closed=True)
        )
        if lookback:
            candles = q.order_by(OHLCVCandle.open_time.desc()).limit(lookback).all()[::-1]
        else:
            candles = q.order_by(OHLCVCandle.open_time.asc()).all()

        if len(candles) < 200:
            logger.warning(
                "Insufficient candles for full indicator warm-up (EMA200 stays NULL)",
                symbol=symbol,
                timeframe=timeframe,
                count=len(candles),
            )
        if not candles:
            return {"symbol": symbol, "timeframe": timeframe, "computed": 0, "reason": "no closed candles"}

        df = pd.DataFrame([{
            "open_time": c.open_time,
            "open": c.open,
            "high": c.high,
            "low": c.low,
            "close": c.close,
            "volume": c.volume,
        } for c in candles]).set_index("open_time").sort_index()

        ind = compute_indicator_frame(df)

        # Incremental: complete rows are frozen. Full history: keep only rows that already
        # hold the full-history values (compared after the same rounding as stored).
        stored = {
            r[0]: r[1:]
            for r in db.query(Indicator.open_time, *[getattr(Indicator, c) for c in INDICATOR_COLUMNS])
            .filter_by(symbol=symbol, timeframe=timeframe)
            .filter(Indicator.open_time >= candles[0].open_time)
            .all()
        }
        complete_rows = {t for t, vals in stored.items() if all(v is not None for v in vals)}
        if lookback:
            # warm-up rows of the window are not real NULLs: never write them
            ind = ind.dropna(subset=INDICATOR_COLUMNS)

        def to_float(val, decimals=8):
            """Convert numpy float to Python float for PostgreSQL compatibility."""
            if pd.isna(val):
                return None
            return float(round(float(val), decimals))

        decimals = {"rsi_14": 4, "atr_percent": 4, "volume_ratio": 4}
        def same(a, b) -> bool:
            if a is None or b is None:
                return a is b
            return abs(float(a) - b) <= 1e-9 * max(1.0, abs(b))

        rows, repaired = [], 0
        for open_time, row in ind.iterrows():
            values = {col: to_float(row[col], decimals.get(col, 8)) for col in INDICATOR_COLUMNS}
            if lookback:
                if open_time in complete_rows:
                    continue
            elif open_time in stored:
                if all(same(v, values[c]) for c, v in zip(INDICATOR_COLUMNS, stored[open_time])):
                    continue          # already holds the full-history values
                if open_time in complete_rows:
                    repaired += 1
            rows.append({"symbol": symbol, "timeframe": timeframe, "open_time": open_time, **values})

        if rows:
            chunk_size = 500
            for i in range(0, len(rows), chunk_size):
                chunk = rows[i : i + chunk_size]
                stmt = pg_insert(Indicator).values(chunk)
                set_ = {col: getattr(stmt.excluded, col) for col in INDICATOR_COLUMNS}
                if lookback:
                    incomplete = " OR ".join(f"indicators.{col} IS NULL" for col in INDICATOR_COLUMNS)
                    # incremental: never overwrite a complete (frozen) row
                    stmt = stmt.on_conflict_do_update(constraint="uq_indicator", set_=set_,
                                                      where=text(incomplete))
                else:
                    stmt = stmt.on_conflict_do_update(constraint="uq_indicator", set_=set_)
                db.execute(stmt)

            db.commit()

        summary = {
            "symbol": symbol,
            "timeframe": timeframe,
            "candles": len(candles),
            "computed": len(rows),
            "repaired": repaired,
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
