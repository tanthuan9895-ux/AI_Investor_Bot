"""One-off historical backfill: candles (1d/4h/1h), USD-M funding, then indicators.

Used to extend backtests and experiments beyond the ~1 year collected live, so they cover
several market regimes (2021 bull, 2022 bear, 2023 range, 2024-25 bull, 2026).
Public market data only. Idempotent: candles are upserted, stored funding events and
complete (frozen) indicator rows are left unchanged.

    docker exec investor_bot_api python -m app.collector.history_backfill 2021-01-01
"""

import asyncio
import sys
from datetime import datetime, timezone

import structlog

from app.collector.collector_service import SYMBOLS, TIMEFRAMES, CollectorService
from app.collector.indicator_engine import compute_all_indicators
from app.costs.service import sync_funding_rates
from app.database.database import SessionLocal
from app.database.models import SystemEvent

logger = structlog.get_logger()

DEFAULT_START = datetime(2021, 1, 1, tzinfo=timezone.utc)


async def backfill_history(start: datetime = DEFAULT_START, service: CollectorService | None = None,
                           indicators=compute_all_indicators) -> dict:
    own = service is None
    service = service or CollectorService()
    days = (datetime.now(timezone.utc) - start).days + 1
    out = {"start": start.isoformat(), "candles": [], "funding": {}, "indicators": []}
    try:
        for sym in SYMBOLS:
            for tf in TIMEFRAMES:
                res = await service.backfill(sym, tf, days=days)
                out["candles"].append({k: res.get(k) for k in ("symbol", "timeframe", "fetched",
                                                               "stored", "error")})
        db = SessionLocal()
        try:
            for sym in SYMBOLS:
                out["funding"][sym] = await sync_funding_rates(db, service.client, sym,
                                                               max_pages=500, start=start)
            db.add(SystemEvent(event_type="history_backfill", source="history_backfill",
                               message=f"from {start.date()}: funding {out['funding']}"))
            db.commit()
        finally:
            db.close()
        out["indicators"] = indicators()
    finally:
        if own:
            await service.close()
    return out


if __name__ == "__main__":
    s = (datetime.fromisoformat(sys.argv[1]).replace(tzinfo=timezone.utc)
         if len(sys.argv) > 1 else DEFAULT_START)
    result = asyncio.run(backfill_history(s))
    for c in result["candles"]:
        print(c)
    print("funding", result["funding"])
    print("indicators", [(r["symbol"], r["timeframe"], r.get("computed")) for r in result["indicators"]])
