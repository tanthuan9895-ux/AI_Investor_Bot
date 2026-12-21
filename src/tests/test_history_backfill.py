"""Historical backfill: funding backfill from an explicit start fills the gap before stored
events without duplicating them; the backfill job covers every symbol/timeframe."""

import asyncio
from datetime import datetime, timedelta, timezone

from app.collector import history_backfill as HB
from app.collector.collector_service import SYMBOLS, TIMEFRAMES
from app.costs import service as S
from app.database.models import FundingRate, SystemEvent
from tests.test_funding import FakeFundingClient

H = timedelta(hours=1)


def test_funding_backfill_fills_older_history_without_duplicates(db):
    end = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    old = end - timedelta(days=500)
    client = FakeFundingClient(old, end)
    # live sync only knows the last ~30 days
    recent = end - timedelta(days=30)
    assert asyncio.run(S.sync_funding_rates(db, client, "BTCUSDT", start=recent)) > 80
    before = db.query(FundingRate).count()
    n = asyncio.run(S.sync_funding_rates(db, client, "BTCUSDT", max_pages=50, start=old))
    rows = db.query(FundingRate).order_by(FundingRate.funding_time).all()
    assert n == len(rows) - before
    assert len(rows) == len(client.events)                      # complete, no duplicates
    assert rows[0].funding_time == old
    assert asyncio.run(S.sync_funding_rates(db, client, "BTCUSDT", start=old)) == 0


class FakeService:
    def __init__(self, client):
        self.client, self.calls = client, []

    async def backfill(self, symbol, timeframe, days=None):
        self.calls.append((symbol, timeframe, days))
        return {"symbol": symbol, "timeframe": timeframe, "fetched": 1, "stored": 1}

    async def close(self):
        pass


def test_backfill_history_covers_all_series(db):
    start = datetime.now(timezone.utc) - timedelta(days=40)
    client = FakeFundingClient(start, datetime.now(timezone.utc))
    svc = FakeService(client)
    out = asyncio.run(HB.backfill_history(start, service=svc, indicators=lambda: ["done"]))
    assert {(s, tf) for s, tf, _ in svc.calls} == {(s, tf) for s in SYMBOLS for tf in TIMEFRAMES}
    assert all(d >= 40 for _, _, d in svc.calls)
    assert set(out["funding"]) == set(SYMBOLS) and all(v > 100 for v in out["funding"].values())
    assert out["indicators"] == ["done"]
    assert db.query(SystemEvent).filter_by(event_type="history_backfill").count() == 1
