"""Round 6 tests: scenario bootstrap is reproducible, uses nothing after the anchor, and does not touch any budget.
python research/tests/test_r6.py   (or pytest research/tests/test_r6.py)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np, pandas as pd
import registry
import r6_projection as P


def synth(seed=0, n=110):
    rng = np.random.default_rng(seed)
    idx = pd.period_range('2017-08', periods=n, freq='M')
    mc = pd.DataFrame({c: 100 * np.exp(np.cumsum(rng.normal(0.02, 0.2, n))) for c in P.COINS}, index=idx)
    mc.loc[:'2017-10', 'BNB'] = np.nan; mc.loc[:'2020-07', 'SOL'] = np.nan
    return mc


def test_month_end_closes_drops_forming_month():
    d = pd.date_range('2026-10-15', '2026-12-21', freq='D', tz='UTC')
    m = P.month_end_closes({'BTC': pd.Series(np.arange(len(d), dtype=float), index=d)})
    assert [str(x) for x in m.index] == ['2026-10', '2026-11']                      # 2026-12 is forming: dropped
    assert m.loc['2026-11', 'BTC'] == float(list(d).index(pd.Timestamp('2026-11-30', tz='UTC')))


def test_stationary_idx():
    idx = P.stationary_idx(50, 400, 300, 6, np.random.default_rng(1))
    assert idx.min() >= 0 and idx.max() < 50
    cont = ((idx[:, 1:] - idx[:, :-1]) % 50 == 1).mean()                             # block continues with p = 1 - 1/6 (+ chance 1/50 on a jump)
    assert abs(cont - (5 / 6 + 1 / 6 / 50)) < 0.01


def test_reproducible_with_seed():
    mc = synth()
    a, _ = P.project(mc, '2026-09', horizon=24, n_paths=500, seed=3)
    b, _ = P.project(mc, '2026-09', horizon=24, n_paths=500, seed=3)
    c, _ = P.project(mc, '2026-09', horizon=24, n_paths=500, seed=4)
    for v in P.VARIANTS:
        for k in P.COINS:
            assert np.array_equal(a[v][k], b[v][k]) and not np.array_equal(a[v][k], c[v][k])


def test_no_data_after_anchor_is_used():
    mc = synth(); fut = mc.copy()
    fut.loc['2023-01':] = fut.loc['2023-01':] * 7.0 + 123.0                          # rewrite everything after the anchor
    a, ia = P.project(mc, '2022-12', horizon=24, n_paths=400)
    b, ib = P.project(fut, '2022-12', horizon=24, n_paths=400)
    assert ia == ib and ia['pools']['BTC+ETH+BNB']['last_return_month'] == '2022-12'
    for v in P.VARIANTS:
        for k in P.COINS:
            assert np.array_equal(a[v][k], b[v][k])
    ca = P.calibrate(mc, ['2023-01'], n_paths=300); cb = P.calibrate(fut, ['2023-01'], n_paths=300)
    cols = ['p10', 'p25', 'p50', 'p75', 'p90', 'anchor_close', 'pool_months']
    assert len(ca) and ca[cols].equals(cb[cols]) and not ca['realised'].equals(cb['realised'])


def test_variants_and_start_price():
    mc = synth(2)
    s, info = P.project(mc, '2026-09', start={c: 10.0 for c in P.COINS}, horizon=36, n_paths=4000)
    lr = P.log_returns(mc, P.POOL3, '2026-09'); t = np.arange(1, 37)
    for c in P.POOL3:
        raw, shr, zero = (np.log(s[v][c] / 10.0) for v in P.VARIANTS)
        assert np.allclose(raw - zero, lr[c].mean() * t) and np.allclose(shr - zero, P.SHRINK * lr['BTC'].mean() * t)   # variants differ by drift only
        assert abs(zero[:, -1].mean()) < 0.15                                        # demeaned: no drift in log terms (sd of the mean ~ 0.02)
    assert info['pools']['BTC+ETH+SOL+BNB']['first_return_month'] == '2020-09'       # SOL comes from the 4-coin pool


def test_analog_is_relative_and_aligned():
    mc = synth(5); A, pos = P.analog_paths(mc, start_month='2026-09', start={c: 1.0 for c in P.COINS}, horizon=12, damp=0.5)
    assert pos == 29
    m0 = pd.Period('2020-05', 'M') + 29
    assert np.isclose(A['BTC']['cycle2020'].iloc[4], mc.loc[m0 + 5, 'BTC'] / mc.loc[m0, 'BTC'])
    assert np.allclose(A['BTC']['cycle2020_damped'], A['BTC']['cycle2020'] ** 0.5)
    assert 'cycle2016' not in A['SOL'] and str(A['BTC'].index[0]) == '2026-10'
    B, _ = P.analog_paths(mc * 3.0, start_month='2026-09', start={c: 1.0 for c in P.COINS}, horizon=12, damp=0.5)
    assert np.allclose(A['ETH'].values, B['ETH'].values)                              # absolute level of the past is irrelevant


def test_registry_untouched_by_projection():
    registry.verify_chain(); c = registry.counters()
    assert c['N_cumulative'] - c['r8']['configs'] - c['r8']['sensitivity'] == 403 and c['configs'] == 34 and c['validation_looks'] == 3
    assert c['r4']['configs'] == 37 and c['r5']['configs'] == 30 and c['r5']['validation_looks'] == 1
    if registry.is_registered(P.LOOK):
        assert registry.is_registered(P.LOOK, 'engine_check') and not registry.is_registered(P.LOOK, 'config')


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_') and callable(f):
            f(); print('ok', n)
