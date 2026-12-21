"""
Collector service — fetches, validates, and stores OHLCV candles.
Supports historical backfill and periodic incremental collection.
All upserts are idempotent (ON CONFLICT DO UPDATE).
"""

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.collector.binance_client import BinanceClient
from app.collector.validator import INTERVAL_MINUTES, ValidationResult, validate_candles
from app.database.database import SessionLocal
from app.database.models import DataFreshness, OHLCVCandle, SystemEvent

logger = structlog.get_logger()

# Symbols and timeframes to collect
SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]
TIMEFRAMES = ["1d", "4h", "1h"]

# Closed bars required before indicators are fully warmed up (EMA200 + margin)
MIN_CLOSED_HISTORY = 260

# Default backfill: 1 year for 1d, 6 months for 4h, 3 months for 1h
BACKFILL_DAYS = {
    "1d": 365,
    "4h": 180,
    "1h": 90,
}


class CollectorService:
    def __init__(self):
        self.client = BinanceClient()

    async def close(self):
        await self.client.close()

    # ── Backfill ─────────────────────────────────────────

    async def backfill(
        self,
        symbol: str,
        timeframe: str,
        days: int | None = None,
    ) -> dict:
        """
        Historical backfill for a symbol/timeframe pair.
        Idempotent — existing candles are updated, not duplicated.
        """
        if days is None:
            days = BACKFILL_DAYS.get(timeframe, 90)

        now = datetime.now(timezone.utc)
        start_time = int((now - timedelta(days=days)).timestamp() * 1000)
        end_time = int(now.timestamp() * 1000)

        logger.info(
            "Starting backfill",
            symbol=symbol,
            timeframe=timeframe,
            days=days,
        )

        try:
            raw_candles = await self.client.fetch_all_klines(
                symbol=symbol,
                interval=timeframe,
                start_time=start_time,
                end_time=end_time,
            )
        except Exception as e:
            logger.error("Backfill fetch failed", symbol=symbol, timeframe=timeframe, error=str(e))
            self._log_event("backfill_error", "collector", f"{symbol}/{timeframe}: {e}")
            return {"error": str(e)}

        # Validate
        validation = validate_candles(raw_candles, timeframe)

        # Store valid candles
        stored = self._upsert_candles(symbol, timeframe, validation)

        summary = {
            "symbol": symbol,
            "timeframe": timeframe,
            "fetched": len(raw_candles),
            "stored": stored,
            **validation.summary(),
        }

        logger.info("Backfill complete", **summary)
        self._log_event(
            "backfill_complete",
            "collector",
            f"{symbol}/{timeframe}: {stored} candles stored",
        )

        return summary

    async def backfill_all(self) -> list[dict]:
        """Backfill all symbols and timeframes."""
        results = []
        for symbol in SYMBOLS:
            for timeframe in TIMEFRAMES:
                result = await self.backfill(symbol, timeframe)
                results.append(result)
        return results

    async def ensure_history(self, min_closed: int = MIN_CLOSED_HISTORY) -> list[dict]:
        """Backfill any symbol/timeframe whose closed history is too short for warm-up.

        EMA200 needs 200 closed bars before it is defined; a fresh install only has
        a few days from the incremental collector, so it is backfilled once here.
        """
        results = []
        for symbol in SYMBOLS:
            for timeframe in TIMEFRAMES:
                db = SessionLocal()
                try:
                    closed = (
                        db.query(OHLCVCandle)
                        .filter_by(symbol=symbol, timeframe=timeframe, is_closed=True)
                        .count()
                    )
                finally:
                    db.close()
                if closed < min_closed:
                    logger.info("History too short; backfilling", symbol=symbol,
                                timeframe=timeframe, closed=closed, required=min_closed)
                    results.append(await self.backfill(symbol, timeframe))
        return results

    # ── Incremental collection ───────────────────────────

    async def collect_latest(self, symbol: str, timeframe: str) -> dict:
        """
        Fetch the latest candles since the last stored candle.
        Designed for periodic scheduler calls.
        """
        db = SessionLocal()
        try:
            # Find the latest stored candle
            freshness = (
                db.query(DataFreshness)
                .filter_by(symbol=symbol, timeframe=timeframe)
                .first()
            )

            resume_from = None
            if freshness:
                # Re-fetch from the newest *closed* candle so any candle that was still
                # forming last time is fetched again and stored in its final state.
                resume_from = freshness.latest_closed_open_time or freshness.latest_open_time
            if resume_from:
                start_time = int(resume_from.timestamp() * 1000)
            else:
                # No data yet — do a mini backfill (last 7 days)
                start_time = int(
                    (datetime.now(timezone.utc) - timedelta(days=7)).timestamp() * 1000
                )
        finally:
            db.close()

        end_time = int(datetime.now(timezone.utc).timestamp() * 1000)

        try:
            raw_candles = await self.client.fetch_klines(
                symbol=symbol,
                interval=timeframe,
                start_time=start_time,
                end_time=end_time,
            )
        except Exception as e:
            logger.error("Collection failed", symbol=symbol, timeframe=timeframe, error=str(e))
            return {"error": str(e)}

        if not raw_candles:
            return {"symbol": symbol, "timeframe": timeframe, "fetched": 0, "stored": 0}

        validation = validate_candles(raw_candles, timeframe)
        stored = self._upsert_candles(symbol, timeframe, validation)

        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "fetched": len(raw_candles),
            "stored": stored,
            **validation.summary(),
        }

    async def collect_all_latest(self) -> list[dict]:
        """Collect latest candles for all symbols and timeframes."""
        results = []
        for symbol in SYMBOLS:
            for timeframe in TIMEFRAMES:
                result = await self.collect_latest(symbol, timeframe)
                results.append(result)
        return results

    # ── Storage (idempotent upsert) ──────────────────────

    def _upsert_candles(
        self,
        symbol: str,
        timeframe: str,
        validation: ValidationResult,
    ) -> int:
        """Upsert valid candles into the database. Returns count stored."""
        if not validation.valid_candles:
            return 0

        db = SessionLocal()
        try:
            now = datetime.now(timezone.utc)
            rows = []
            for c in validation.valid_candles:
                rows.append({
                    "symbol": symbol,
                    "timeframe": timeframe,
                    "open_time": c["open_time"],
                    "close_time": c["close_time"],
                    "open": c["open"],
                    "high": c["high"],
                    "low": c["low"],
                    "close": c["close"],
                    "volume": c["volume"],
                    "quote_volume": c["quote_volume"],
                    "trades_count": c["trades_count"],
                    # Binance close_time is open_time + interval - 1ms
                    "is_closed": c["close_time"] < now,
                })

            # Batch upsert using PostgreSQL ON CONFLICT
            stmt = pg_insert(OHLCVCandle).values(rows)
            stmt = stmt.on_conflict_do_update(
                constraint="uq_candle",
                set_={
                    "close_time": stmt.excluded.close_time,
                    "open": stmt.excluded.open,
                    "high": stmt.excluded.high,
                    "low": stmt.excluded.low,
                    "close": stmt.excluded.close,
                    "volume": stmt.excluded.volume,
                    "quote_volume": stmt.excluded.quote_volume,
                    "trades_count": stmt.excluded.trades_count,
                    "is_closed": stmt.excluded.is_closed,
                },
            )
            db.execute(stmt)

            # Update freshness tracker from what is actually stored (not batch deltas)
            stats = self._series_stats(db, symbol, timeframe)
            freshness_stmt = pg_insert(DataFreshness).values(
                symbol=symbol,
                timeframe=timeframe,
                latest_open_time=stats["latest_open_time"],
                latest_closed_open_time=stats["latest_closed_open_time"],
                candle_count=stats["candle_count"],
                gap_count=stats["gap_count"],
                duplicate_count=validation.duplicates,
            )
            freshness_stmt = freshness_stmt.on_conflict_do_update(
                constraint="uq_freshness",
                set_={
                    "latest_open_time": freshness_stmt.excluded.latest_open_time,
                    "latest_closed_open_time": freshness_stmt.excluded.latest_closed_open_time,
                    "candle_count": freshness_stmt.excluded.candle_count,
                    "last_collected_at": now,
                    "gap_count": freshness_stmt.excluded.gap_count,
                    "duplicate_count": freshness_stmt.excluded.duplicate_count,
                },
            )
            db.execute(freshness_stmt)

            db.commit()
            return len(rows)

        except Exception as e:
            db.rollback()
            logger.error("Upsert failed", symbol=symbol, timeframe=timeframe, error=str(e))
            raise
        finally:
            db.close()

    # ── Helpers ──────────────────────────────────────────

    @staticmethod
    def _series_stats(db, symbol: str, timeframe: str) -> dict:
        """Counts, latest times and number of gaps in the stored candle series."""
        interval_ms = INTERVAL_MINUTES[timeframe] * 60 * 1000
        row = db.execute(
            text(
                """
                WITH s AS (
                    SELECT open_time, is_closed,
                           lead(open_time) OVER (ORDER BY open_time) AS next_open
                    FROM ohlcv_candles WHERE symbol = :symbol AND timeframe = :tf
                )
                SELECT count(*),
                       max(open_time),
                       max(open_time) FILTER (WHERE is_closed),
                       count(*) FILTER (
                           WHERE next_open IS NOT NULL
                             AND next_open - open_time > make_interval(secs => :interval_ms / 1000.0)
                       )
                FROM s
                """
            ),
            {"symbol": symbol, "tf": timeframe, "interval_ms": interval_ms},
        ).one()
        return {
            "candle_count": row[0],
            "latest_open_time": row[1],
            "latest_closed_open_time": row[2],
            "gap_count": row[3],
        }

    def _log_event(self, event_type: str, source: str, message: str):
        db = SessionLocal()
        try:
            db.add(SystemEvent(event_type=event_type, source=source, message=message))
            db.commit()
        except Exception:
            db.rollback()
        finally:
            db.close()
