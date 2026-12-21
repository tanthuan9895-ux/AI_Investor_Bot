"""Incremental indicator updates over the last INCREMENTAL_LOOKBACK bars give the same
stored values as a full-history computation, and never write warm-up NULLs."""

import math

import pytest

from app.collector.indicator_engine import INCREMENTAL_LOOKBACK, INDICATOR_COLUMNS, compute_indicators
from app.database.models import Indicator
from tests.conftest import make_candles


def test_incremental_equals_full_history(db):
    n = INCREMENTAL_LOOKBACK + 600
    closes = [100 + 10 * math.sin(i / 37) + i * 0.01 for i in range(n)]
    make_candles(db, "BTCUSDT", "1h", closes)
    compute_indicators("BTCUSDT", "1h")
    rows = (db.query(Indicator).filter_by(symbol="BTCUSDT", timeframe="1h")
            .order_by(Indicator.open_time.desc()).limit(5).all())
    full = {r.open_time: {c: getattr(r, c) for c in INDICATOR_COLUMNS} for r in rows}
    for r in rows:
        db.delete(r)
    db.commit()
    before = db.query(Indicator).filter(Indicator.ema_200.is_(None)).count()
    out = compute_indicators("BTCUSDT", "1h", lookback=INCREMENTAL_LOOKBACK)
    assert out["computed"] == 5
    db.expire_all()
    for t, vals in full.items():
        r = db.query(Indicator).filter_by(symbol="BTCUSDT", timeframe="1h", open_time=t).one()
        for c in INDICATOR_COLUMNS:
            assert getattr(r, c) == pytest.approx(vals[c], abs=1e-6), c
    # the window's own warm-up bars did not overwrite anything with NULLs
    assert db.query(Indicator).filter(Indicator.ema_200.is_(None)).count() == before
