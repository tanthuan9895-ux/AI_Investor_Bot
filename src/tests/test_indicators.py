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
from app.database.models import Indicator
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


def test_complete_rows_are_frozen_incomplete_rows_refilled(db):
    make_candles(db, "ETHUSDT", "1h", [100 + i * 0.5 for i in range(260)])
    compute_indicators("ETHUSDT", "1h")

    rows = (
        db.query(Indicator).filter_by(symbol="ETHUSDT", timeframe="1h")
        .order_by(Indicator.open_time).all()
    )
    complete, warm = rows[-1], rows[0]
    assert complete.ema_200 is not None
    assert warm.ema_200 is None

    complete.ema_20 = -1.0  # sentinel: must survive a recompute
    warm.ema_20 = -1.0      # warm-up row: may be refilled
    db.commit()

    compute_indicators("ETHUSDT", "1h")
    db.expire_all()
    assert db.get(Indicator, complete.id).ema_20 == -1.0
    assert db.get(Indicator, warm.id).ema_20 != -1.0
