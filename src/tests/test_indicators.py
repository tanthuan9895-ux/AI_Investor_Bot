"""Indicator warm-up, correctness against naive reference loops, closed-only and freezing."""

import math

import numpy as np
import pandas as pd
import pytest

from app.collector.indicator_engine import (
    _compute_atr,
    _compute_ema,
    _compute_macd,
    _compute_rsi,
    compute_indicators,
)
from app.database.models import Indicator, OHLCVCandle
from tests.conftest import make_candles


def ref_ema(values, period):
    out = [math.nan] * len(values)
    if len(values) < period:
        return out
    prev = sum(values[:period]) / period
    out[period - 1] = prev
    k = 2 / (period + 1)
    for i in range(period, len(values)):
        prev = k * values[i] + (1 - k) * prev
        out[i] = prev
    return out


def series(n=300, seed=1):
    rng = np.random.default_rng(seed)
    return pd.Series(100 + np.cumsum(rng.normal(0, 1, n)))


@pytest.mark.parametrize("period", [20, 50, 200])
def test_ema_is_sma_seeded_and_null_during_warmup(period):
    s = series()
    got = _compute_ema(s, period).to_numpy()
    ref = ref_ema(list(s), period)
    assert np.isnan(got[: period - 1]).all(), "EMA must be NULL before it is defined"
    np.testing.assert_allclose(got[period - 1:], ref[period - 1:], rtol=1e-12)


def test_ema200_undefined_with_short_history():
    assert _compute_ema(series(150), 200).isna().all()


def test_rsi_wilder_reference_and_bounds():
    s = series()
    got = _compute_rsi(s, 14).to_numpy()
    d = np.diff(s.to_numpy())
    gains, losses = np.clip(d, 0, None), np.clip(-d, 0, None)
    ag, al = gains[:14].mean(), losses[:14].mean()
    ref = [100 - 100 / (1 + ag / al)]
    for g, lo in zip(gains[14:], losses[14:]):
        ag = (ag * 13 + g) / 14
        al = (al * 13 + lo) / 14
        ref.append(100 - 100 / (1 + ag / al))
    assert np.isnan(got[:14]).all()
    np.testing.assert_allclose(got[14:], ref, rtol=1e-10)
    assert ((got[14:] >= 0) & (got[14:] <= 100)).all()


def test_rsi_only_gains_is_100_not_nan():
    s = pd.Series(np.arange(1.0, 60.0))
    assert (_compute_rsi(s, 14).dropna() == 100.0).all()


def test_atr_wilder_constant_range():
    n = 50
    close = pd.Series(np.full(n, 100.0))
    high, low = close + 1, close - 1
    atr = _compute_atr(high, low, close, 14)
    # first TR undefined (no previous close) -> ATR defined from bar 14
    assert atr.iloc[:14].isna().all()
    assert np.allclose(atr.iloc[14:], 2.0)


def test_macd_signal_warmup():
    line, signal, hist = _compute_macd(series())
    assert line.iloc[:25].isna().all() and not math.isnan(line.iloc[25])
    assert signal.iloc[:33].isna().all() and not math.isnan(signal.iloc[33])
    np.testing.assert_allclose(hist.dropna(), (line - signal).dropna())


# ── DB behaviour ─────────────────────────────────────────


def test_forming_candle_gets_no_indicator_row(db):
    make_candles(db, "BTCUSDT", "1h", list(range(100, 360)), forming=True)
    compute_indicators("BTCUSDT", "1h")
    rows = db.query(Indicator).filter_by(symbol="BTCUSDT", timeframe="1h").count()
    assert rows == 260, "one row per CLOSED candle only"


def test_incremental_update_keeps_complete_rows_frozen(db):
    make_candles(db, "ETHUSDT", "1h", [100 + i * 0.5 for i in range(260)])
    compute_indicators("ETHUSDT", "1h")
    rows = (db.query(Indicator).filter_by(symbol="ETHUSDT", timeframe="1h")
            .order_by(Indicator.open_time).all())
    complete, warm = rows[-1], rows[0]
    assert complete.ema_200 is not None and warm.ema_200 is None

    complete.ema_20 = -1.0  # sentinel: an incremental window must not overwrite it
    db.commit()
    compute_indicators("ETHUSDT", "1h", lookback=250)
    db.expire_all()
    assert db.get(Indicator, complete.id).ema_20 == -1.0


def test_full_recompute_repairs_rows_that_differ_from_full_history(db):
    make_candles(db, "ETHUSDT", "1h", [100 + i * 0.5 for i in range(260)])
    compute_indicators("ETHUSDT", "1h")
    rows = (db.query(Indicator).filter_by(symbol="ETHUSDT", timeframe="1h")
            .order_by(Indicator.open_time).all())
    complete, warm = rows[-1], rows[0]
    good = complete.ema_20
    complete.ema_20 = -1.0
    warm.ema_20 = -1.0
    db.commit()

    out = compute_indicators("ETHUSDT", "1h")
    db.expire_all()
    assert db.get(Indicator, complete.id).ema_20 == good
    assert db.get(Indicator, warm.id).ema_20 != -1.0
    assert out["repaired"] == 1
    assert compute_indicators("ETHUSDT", "1h")["computed"] == 0   # nothing left to change


def test_backfilling_older_history_reseeds_frozen_rows(db):
    """Rows computed before older candles arrived were seeded later; a full recompute fixes them."""
    closes = [100 + 20 * math.sin(i / 9) for i in range(600)]
    make_candles(db, "SOLUSDT", "1d", closes[300:])           # recent half first
    compute_indicators("SOLUSDT", "1d")
    db.query(OHLCVCandle).filter_by(symbol="SOLUSDT", timeframe="1d").delete()
    db.commit()
    make_candles(db, "SOLUSDT", "1d", closes)                 # then the full history
    compute_indicators("SOLUSDT", "1d")

    stored = pd.Series({r.open_time: r.ema_200 for r in
                        db.query(Indicator).filter_by(symbol="SOLUSDT", timeframe="1d")}).sort_index()
    expected = _compute_ema(pd.Series(closes), 200).round(8).to_numpy()
    np.testing.assert_allclose(stored.to_numpy(dtype=float)[199:], expected[199:], rtol=1e-9)

