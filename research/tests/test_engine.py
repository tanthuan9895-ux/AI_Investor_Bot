"""Engine tests that must pass before any research run.  Run:  python research/tests/test_engine.py
1. cost / funding / stop arithmetic against hand-computed examples (synthetic market)
2. truncation invariance (no look-ahead) of every registered builder: signals and closed trades up to t are
   identical when all data after t is removed
3. reconciliation of the frozen F1b-01 and RS-1 specifications with the round-2 registry on tier D
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np, pandas as pd
import engine, stats
from engine import Sleeve, simulate, Market
from data import Data, TS, SYMS


def fake_market(o, h, l, c, po=None, ph=None, pl=None, pc=None, fund=None, t0='2021-01-01'):
    m = object.__new__(Market); n = len(o); m.syms = ['X']
    m.H = pd.date_range(TS(t0), periods=n, freq='h'); A = lambda x: np.array(x, float).reshape(n, 1)
    m.O, m.Hi, m.Lo, m.C = A(o), A(h), A(l), A(c)
    m.PO, m.PH, m.PL, m.PC = [A(x) if x is not None else A(y) for x, y in ((po, o), (ph, h), (pl, l), (pc, c))]
    m.Cff, m.PCff = m.C.copy(), m.PC.copy()
    m.sig_s = m.sig_p = np.full((n, 1), np.nan); m.qv_s = m.qv_p = np.full((n, 1), np.nan)
    m.FU = np.zeros((n, 1))
    for i, v in (fund or {}).items(): m.FU[i, 0] = v
    m.short_ok = np.ones((n, 1), bool); m.day_end = np.zeros(n, bool); m.day_end[-1] = True
    m.hidx = pd.Series(np.arange(n), index=m.H); m.fund_start = [m.H[0]]
    return m


def test_costs_long():
    n = 6; o = [100, 100, 104, 108, 110, 110]; m = fake_market(o, [x + 1 for x in o], [x - 1 for x in o], o)
    K = np.zeros((n, 1), bool); el = K.copy(); xl = K.copy(); el[0] = True; xl[3] = True
    # decision row 0 at H[1] -> buy at open of hour 1 (100); row 3 decided at H[4] -> sell at open of hour 4 (110)
    sl = Sleeve('t', dec_times=m.H[1:].append(m.H[-1:] + pd.Timedelta(hours=1)), el=el, xl=xl, wl=np.full((n, 1), 0.25), rearm=False)
    r = simulate(m, [sl], scen='cons')
    c = 0.00205; u = 0.25 / 100; exp = 1 - u * 100 * (1 + c) + u * 110 * (1 - c)
    assert abs(r['daily']['eq'].iloc[-1] - exp) < 1e-12, (r['daily']['eq'].iloc[-1], exp)
    assert len(r['trades']) == 1 and abs(r['trades'].pnl.iloc[0] - (exp - 1)) < 1e-12
    r2 = simulate(m, [sl], scen='cons', delay_hours=1)      # one hour later: buy 104, sell 110
    u2 = 0.25 / 104; exp2 = 1 - u2 * 104 * (1 + c) + u2 * 110 * (1 - c)
    assert abs(r2['daily']['eq'].iloc[-1] - exp2) < 1e-12


def test_short_funding_stop_target():
    n = 8; o = [100, 100, 98, 96, 94, 92, 90, 90]
    m = fake_market(o, [x + 0.5 for x in o], [x - 0.5 for x in o], o, fund={1: 0.001 * 100, 3: 0.001 * 95, 5: -0.002 * 92})
    K = np.zeros((n, 1), bool); es = K.copy(); xs = K.copy(); es[0] = True; xs[4] = True
    sl = Sleeve('t', dec_times=m.H[1:].append(m.H[-1:] + pd.Timedelta(hours=1)), es=es, xs=xs, ws=np.full((n, 1), 0.2), rearm=False)
    r = simulate(m, [sl], scen='cons')
    c = 0.00155; u = 0.2 / 100
    # entry at hour 1 (t = H[1]); funding at H[1] excluded (entry < t), H[3] included, exit at open of hour 5 -> H[5] included
    exp = 1 + u * (100 - 92) - u * 100 * c - u * 92 * c + u * (0.001 * 95 - 0.002 * 92)
    assert abs(r['daily']['eq'].iloc[-1] - exp) < 1e-12, (r['daily']['eq'].iloc[-1], exp)
    # stop before target inside one bar; gap through the stop fills at the open
    o = [100, 100, 100, 100, 108, 100]; h = [100, 100, 106, 100, 109, 100]; l = [100, 100, 80, 100, 107, 100]
    m = fake_market(o, h, l, o); n = 6; K = np.zeros((n, 1), bool); es = K.copy(); es[0] = True
    dt = m.H[1:].append(m.H[-1:] + pd.Timedelta(hours=1))
    sl = Sleeve('t', dec_times=dt, es=es, xs=K.copy(), ws=np.full((n, 1), 0.2), s_stop_frac=0.05, s_tgt_R=2.0)
    r = simulate(m, [sl], scen='zero'); t = r['trades'].iloc[0]
    assert t.reason == 'stop' and abs(t.xpx - 105) < 1e-9 and abs(t.pnl - (-0.2 * 0.05)) < 1e-12
    h2 = [100, 100, 100, 100, 109, 100]; l2 = [100, 100, 100, 100, 107, 100]
    r = simulate(fake_market(o, h2, l2, o), [sl], scen='zero'); t = r['trades'].iloc[0]
    assert t.reason == 'stop' and abs(t.xpx - 108) < 1e-9          # gap: filled at the open, not at the stop level
    l3 = [100, 100, 89, 100, 107, 100]; h3 = [100, 100, 101, 100, 109, 100]
    r = simulate(fake_market(o, h3, l3, o), [sl], scen='zero'); t = r['trades'].iloc[0]
    assert t.reason == 'tgt' and abs(t.xpx - 90) < 1e-9
    # liquidation at +95 %: whole margin lost
    o = [100, 100, 100, 100]; h = [100, 100, 196, 100]
    sl = Sleeve('t', dec_times=fake_market(o, h, o, o).H[1:].append(pd.DatetimeIndex([TS('2021-01-01 04:00')])), es=np.array([[True]] + [[False]] * 3),
                xs=np.zeros((4, 1), bool), ws=np.full((4, 1), 0.2))
    r = simulate(fake_market(o, h, o, o), [sl], scen='zero')
    assert r['info']['liquidations'] == 1 and abs(r['daily']['eq'].iloc[-1] - 0.8) < 1e-12


def test_shared_cash():
    n = 5; o = [100] * n; m = fake_market(o, o, o, o); K = np.zeros((n, 1), bool); el = K.copy(); el[0] = True
    dt = m.H[1:].append(m.H[-1:] + pd.Timedelta(hours=1))
    a = Sleeve('a', dec_times=dt, el=el, xl=K.copy(), wl=np.full((n, 1), 0.7), cap=1.0)
    b = Sleeve('b', dec_times=dt, el=el, xl=K.copy(), wl=np.full((n, 1), 0.7), cap=1.0)
    r = simulate(m, [a, b], scen='zero'); d = r['daily'].iloc[-1]
    assert abs(d.wl_a - 0.7) < 1e-9 and d.wl_b < 0.3001 and r['info']['cash_limited'] == 1      # no leverage


def check_truncation(builder, cuts=('2019-03-10', '2021-05-20', '2022-06-15'), **kw):
    full_d = Data('D'); full = builder(full_d, **kw); mk = Market(full_d)
    sl = full if isinstance(full, list) else [full]
    rf = simulate(mk, sl, scen='cons')
    for c in cuts:
        c = TS(c); td = Data('D', end=c); tr = builder(td, **kw); ts = tr if isinstance(tr, list) else [tr]
        for a, b in zip(sl, ts):
            k = len(b.dec_times); assert (a.dec_times[:k] == b.dec_times).all()
            for f in ('el', 'xl', 'es', 'xs', 'wl', 'ws', 'l_stop_px', 's_stop_px', 'trail_atr', 'close_dec'):
                x, y = getattr(a, f), getattr(b, f)
                if x is None: continue
                assert np.array_equal(np.asarray(x[:k], float), np.asarray(y, float), equal_nan=True), (a.name, f, str(c))
        rt = simulate(Market(td), ts, scen='cons')
        A = rf['trades'][rf['trades'].xt < c].reset_index(drop=True); B = rt['trades'].reset_index(drop=True)
        assert len(A) == len(B) and np.allclose(A.pnl.values.astype(float), B.pnl.values.astype(float), rtol=0, atol=1e-12), (sl[0].name, str(c), len(A), len(B))
        da = rf['daily']; db = rt['daily']; n = len(db) - 1
        assert np.allclose(da['eq'].values[:n], db['eq'].values[:n], atol=1e-12)
    return True


def test_truncation_all():
    import strategies
    for name, (fn, kw) in strategies.BUILDERS.items():
        check_truncation(fn, **kw); print('  truncation ok:', name)


def test_reconcile_v12():
    import strategies
    d = Data('D'); m = Market(d)
    r = simulate(m, [strategies.v12_sleeves(d, True, False)], scen='cons', impact=False); x = stats.metrics(r['daily'])
    assert abs(x['cagr_pct'] - 67.5) < 0.1 and abs(x['sharpe'] - 1.78) < 0.01 and abs(x['maxdd_pct'] + 34.2) < 0.1, x
    r = simulate(m, [strategies.v12_sleeves(d, True, True)], scen='cons', impact=False); x = stats.metrics(r['daily'])
    assert abs(x['cagr_pct'] - 73.5) < 0.1 and abs(x['sharpe'] - 1.90) < 0.01 and abs(x['maxdd_pct'] + 29.2) < 0.1, x


def test_stats():
    rng = np.random.default_rng(0); x = rng.normal(0, 0.01, (2000, 30))
    p = stats.pbo_cscv(x); assert 0.2 < p['pbo'] < 0.8
    assert stats.holm([0.01, 0.04, 0.03]) == [0.03, 0.06, 0.06]
    rej, adj = stats.bh([0.001, 0.5, 0.02, 0.9], 0.10); assert rej == [True, False, True, False]
    rc = stats.reality_check(x, reps=500); assert rc['p'] > 0.05


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_'):
            f(); print('PASS', n)
