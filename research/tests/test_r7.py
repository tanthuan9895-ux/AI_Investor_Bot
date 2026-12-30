"""Round 7 tests: leveraged-perp accounting of r7_leverage.simulate_lev.
python research/tests/test_r7.py   (or pytest research/tests/test_r7.py)"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np, pandas as pd
import registry, strategies
import r7_leverage as R
from engine import Sleeve, Market, simulate
from data import Data, TS, H_END

MM = {'X': 0.005}


def fake_market(o, h=None, l=None, po=None, ph=None, pl=None, fund=None, t0='2021-01-01'):
    """one symbol 'X'; perp = spot unless given; mark low / high = perp low / high"""
    m = object.__new__(Market); n = len(o); m.syms = ['X']
    A = lambda x: np.array(x, float).reshape(n, 1)
    h = h or o; l = l or o; po = po or o; ph = ph or (h if po is o else po); pl = pl or (l if po is o else po)
    m.H = pd.date_range(TS(t0), periods=n, freq='h')
    m.O, m.Hi, m.Lo, m.C = A(o), A(h), A(l), A(o)
    m.PO, m.PH, m.PL, m.PC = A(po), A(ph), A(pl), A(po)
    m.Cff, m.PCff = m.C.copy(), m.PC.copy()
    m.sig_s = m.sig_p = np.full((n, 1), np.nan); m.qv_s = m.qv_p = np.full((n, 1), np.nan)
    m.FU = np.zeros((n, 1))
    for i, v in (fund or {}).items(): m.FU[i, 0] = v
    m.short_ok = np.ones((n, 1), bool); m.day_end = np.zeros(n, bool); m.day_end[-1] = True
    m.hidx = pd.Series(np.arange(n), index=m.H); m.fund_start = [m.H[0]]
    return m


def sleeve(m, n, w=0.2, long=True, exit_row=None, **kw):
    K = np.zeros((n, 1), bool); e = K.copy(); x = K.copy(); e[0] = True
    if exit_row is not None: x[exit_row] = True
    dt = m.H[1:].append(m.H[-1:] + pd.Timedelta(hours=1))        # row k is executed at the open of hour k + 1
    W = np.full((n, 1), w)
    return Sleeve('t', dec_times=dt, el=e, xl=x, wl=W, rearm=False, **kw) if long else Sleeve('t', dec_times=dt, es=e, xs=x, ws=W, rearm=False, **kw)


def run(m, sl, **kw):
    kw.setdefault('scen', 'zero'); kw.setdefault('mmr', MM)
    return R.simulate_lev(m, sl, m.PL, m.PH, **kw)


def test_liq_price_formula():
    assert abs(R.liq_price(1, 1.0, 100.0, 100.0 / 3, 0.005) - (100 * (2 / 3) / 0.995)) < 1e-12        # 3x long: 67.00
    assert abs(R.liq_price(1, 1.0, 100.0, 50.0, 0.005) - 50 / 0.995) < 1e-12                           # 2x long: 50.25
    assert abs(R.liq_price(-1, 1.0, 100.0, 100.0 / 3, 0.005) - (100 * (4 / 3) / 1.005)) < 1e-12        # 3x short: 132.67
    # at the liquidation price the position equity equals the maintenance margin
    for sgn, mg in ((1, 20.0), (-1, 35.0)):
        lp = R.liq_price(sgn, 2.0, 100.0, mg, 0.01)
        assert abs(mg + sgn * 2.0 * (lp - 100.0) - 0.01 * 2.0 * lp) < 1e-9


def test_long_liquidation_on_synthetic_path():
    o = [100, 100, 90, 80, 70, 70, 70, 70]; n = len(o)
    # 3x long, weight 0.2 -> notional 0.6, margin 0.2, liquidation at 67.0017. Lows of 68 do not liquidate, 66.9 does.
    l_ok = [100, 100, 90, 80, 68, 68, 68, 68]; l_liq = [100, 100, 90, 80, 68, 66.9, 68, 68]
    m = fake_market(o, l=l_ok); r = run(m, sleeve(m, n), lev_long=3)
    assert len(r['liqs']) == 0 and abs(r['daily']['eq'].iloc[-1] - (1 + 0.6 * (70 / 100 - 1))) < 1e-12       # -18 % of equity, still open
    m = fake_market(o, l=l_liq); r = run(m, sleeve(m, n), lev_long=3)
    assert len(r['liqs']) == 1 and r['info']['liquidations'] == 1
    q = r['liqs'].iloc[0]; t = r['trades'].iloc[0]
    assert q.time == m.H[5] and abs(q.liq_price - 100 * (2 / 3) / 0.995) < 1e-9 and abs(q.margin_lost_pct_eq - 20.0 / 0.82 ) < 1e-6
    assert t.reason == 'liq' and abs(t.pnl + 0.2) < 1e-12                                # exactly the margin, nothing more
    assert abs(r['daily']['eq'].iloc[-1] - 0.8) < 1e-12
    # the same path at 2x (liquidation 50.25) and at 1x survives; losses scale with the notional
    for L in (1, 2):
        r = run(m, sleeve(m, n), lev_long=L)
        assert len(r['liqs']) == 0 and abs(r['daily']['eq'].iloc[-1] - (1 + 0.2 * L * (70 / 100 - 1))) < 1e-12
    # a short squeezed through its liquidation price loses its margin too (3x short: 132.67)
    o2 = [100, 100, 110, 120, 130, 130, 130, 130]; h2 = [100, 100, 110, 120, 130, 133, 130, 130]
    m = fake_market(o2, h=h2); r = run(m, sleeve(m, n, long=False), lev_short=3)
    assert len(r['liqs']) == 1 and abs(r['daily']['eq'].iloc[-1] - 0.8) < 1e-12


def test_gap_through_liquidation_is_floored_at_margin():
    o = [100, 100, 100, 60, 60, 60]; n = len(o)                    # opens 40 % lower: a 3x long is wiped out, loss = margin
    m = fake_market(o); r = run(m, sleeve(m, n), lev_long=3)
    assert r['info']['liquidations'] == 1 and abs(r['daily']['eq'].iloc[-1] - 0.8) < 1e-12


def test_funding_sign_and_margin_for_longs():
    o = [100, 100, 100, 100, 100, 100, 100, 100]; n = len(o)
    fund = {1: 0.01 * 100, 3: 0.01 * 100, 5: -0.004 * 100}        # hour 1 = entry hour: excluded (entry < t)
    m = fake_market(o, fund=fund); u = 0.2 * 2 / 100
    rl = run(m, sleeve(m, n, exit_row=5), lev_long=2)               # exit at the open of hour 6
    assert abs(rl['daily']['eq'].iloc[-1] - (1 - u * 1.0 + u * 0.4)) < 1e-12             # long pays +rate, receives -rate
    assert abs(rl['daily']['fundL'].sum() - (-u * 1.0 + u * 0.4)) < 1e-12 and rl['daily']['fundS'].sum() == 0
    assert abs(rl['trades'].fund.iloc[0] - (-u * 0.6)) < 1e-12
    rs = run(m, sleeve(m, n, long=False, exit_row=5), lev_short=2)
    assert abs(rs['daily']['eq'].iloc[-1] - (1 + u * 1.0 - u * 0.4)) < 1e-12             # the short is the mirror image
    # funding paid comes out of the isolated margin: the liquidation price of the long moves up
    lp0 = R.liq_price(1, u, 100.0, 0.2, 0.005); lp1 = R.liq_price(1, u, 100.0, 0.2 - u * 1.0, 0.005)
    assert lp1 > lp0
    lo = [100, 100, 100, 100, (lp0 + lp1) / 2, 100, 100, 100]      # between the two: liquidated only because funding was paid
    m2 = fake_market(o, l=lo, fund=fund); assert run(m2, sleeve(m2, n), lev_long=2)['info']['liquidations'] == 1
    m3 = fake_market(o, l=lo); assert run(m3, sleeve(m3, n), lev_long=2)['info']['liquidations'] == 0


def test_costs_and_margin_availability():
    o = [100, 100, 104, 108, 110, 110]; n = len(o); m = fake_market(o)
    r = run(m, sleeve(m, n, w=0.25, exit_row=3), lev_long=3, scen='cons')              # perp taker 0.05 % + 0.105 % per side on the notional
    c = 0.00155; u = 0.75 / 100; exp = 1 + u * (110 - 100) - u * 100 * c - u * 110 * c
    assert abs(r['daily']['eq'].iloc[-1] - exp) < 1e-12
    assert abs(r['daily']['wl'].iloc[-1]) < 1e-12 and abs(r['trades'].margin_eq.iloc[0] - 0.25) < 1e-12
    # margin must be available: weight 1.0 at 3x needs margin 1.0 + fees > wallet -> scaled down to the free balance
    r = R.simulate_lev(m, sleeve(m, n, w=1.0, cap=1.0), m.PL, m.PH, lev_long=3, scen='cons', mmr=MM)
    assert r['info']['cash_limited'] == 1 and r['trades'].shape[0] == 0 and r['daily']['margin'].iloc[-1] < 1.0
    assert 2.5 < r['daily']['wl'].iloc[-1] < 3.0


def test_1x_perp_equals_spot_when_prices_and_costs_agree():
    rng = np.random.default_rng(3); n = 400; o = list(100 * np.exp(np.cumsum(rng.normal(0, 0.01, n))))
    m = fake_market(o); K = rng.random((n, 1)) < 0.05; X = rng.random((n, 1)) < 0.05
    dt = m.H[1:].append(m.H[-1:] + pd.Timedelta(hours=1))
    sl = Sleeve('t', dec_times=dt, el=K, xl=X, wl=np.full((n, 1), 0.2), trim_cap=0.25)
    a = run(m, sl, lev_long=1, long_perp=False); b = run(m, sl, lev_long=1, long_perp=True)
    e = simulate(m, [sl], scen='zero')
    assert len(a['trades']) > 3 and np.abs(a['daily']['eq'].values - b['daily']['eq'].values).max() < 1e-12
    assert np.abs(a['daily']['eq'].values - e['daily']['eq'].values).max() < 1e-12
    c = run(m, sl, lev_long=2, long_perp=True)                     # 2x: every trade pnl doubles (no costs, same entry equity path aside)
    assert abs(c['trades'].pnl.iloc[0] - 2 * b['trades'].pnl.iloc[0]) < 1e-12


_D = {}
def tier_d():
    if not _D:
        d = Data('D'); m = Market(d); _D.update(d=d, m=m, mk=R.mark_arrays(d, m))
    return _D['d'], _D['m'], _D['mk']


def test_baseline_reproduces_engine_and_1x_perp_is_close_on_tier_d():
    d, m, (ML, MH) = tier_d(); t0, t1 = R.common_start(m)
    assert str(t0.date()) == '2020-09-15' and str(t1.date()) == '2019-09-11'
    eb = simulate(m, [strategies.v12_sleeves(d)], scen='cons', start=t0)
    b = R.run_variant(m, strategies.v12_sleeves(d), ML, MH, 'BASE', scen='cons', start=t0)
    assert np.abs(b['daily']['ret'].values - eb['daily']['ret'].values).max() < 1e-12 and len(b['trades']) == len(eb['trades'])
    p = R.run_variant(m, strategies.v12_sleeves(d), ML, MH, 'P1', scen='cons', start=t0)
    assert len(p['trades']) == len(b['trades']) and (p['trades'].inst[p['trades'].dir > 0] == 'perp').all()
    assert np.corrcoef(p['daily']['ret'], b['daily']['ret'])[0, 1] > 0.99
    # the gap between the 1x perp long and the spot baseline is explained by funding paid minus the lower perp fee (+ basis)
    yrs = len(b['daily']) / 365.0
    gap = (np.log1p(p['daily']['ret']).sum() - np.log1p(b['daily']['ret']).sum()) / yrs
    explained = (p['daily']['fundL'].sum() - (p['daily']['cost'].sum() - b['daily']['cost'].sum())) / yrs
    assert p['daily']['fundL'].sum() < 0 and gap < 0 and abs(gap - explained) < 0.03, (gap, explained)
    for v in ('L2', 'L3', 'L3B'):
        r = R.run_variant(m, strategies.v12_sleeves(d), ML, MH, v, scen='cons', start=t0)
        L = R.VARIANTS[v]['ll'][0]; t = r['trades']
        assert (t.lev[t.dir > 0] == L).all() and t.margin_eq.max() <= 0.25 + 1e-9 and r['daily']['wl'].max() > b['daily']['wl'].max()
        assert (t.pnl[t.reason == 'liq'] >= -0.25 - 1e-9).all()                       # a liquidation costs at most the 25 % margin cap


def test_no_lookahead_and_nothing_after_the_anchor():
    d, m, (ML, MH) = tier_d(); t0, _ = R.common_start(m); cut = TS('2021-11-20')
    full = R.run_variant(m, strategies.v12_sleeves(d), ML, MH, 'L3B', scen='cons', start=t0)
    d2 = Data('D', end=cut); m2 = Market(d2); mk2 = R.mark_arrays(d2, m2)
    part = R.run_variant(m2, strategies.v12_sleeves(d2), *mk2, 'L3B', scen='cons', start=t0)
    a = part['daily']['ret'].iloc[:-1]; b = full['daily']['ret'].reindex(a.index)       # the last day of the cut is marked early
    assert len(a) > 400 and np.abs(a.values - b.values).max() < 1e-12
    assert d.end <= H_END and R.ANCHOR_LAST_DAY == TS('2026-12-21') and H_END == TS('2026-12-22')
    f = os.path.join(R.OUT, 'summary.json')
    if os.path.exists(f):
        s = json.load(open(f)); assert s['last_day'] <= '2026-12-21' and s['window_start'] == '2020-09-15'
        days = pd.read_csv(os.path.join(R.OUT, 'daily_returns_cons.csv'))['day']
        assert days.max()[:10] <= '2026-12-21'
        assert s['engine_reconciliation_max_abs_daily_ret_diff'] < 1e-12


def test_registry_untouched_by_round7():
    registry.verify_chain(); c = registry.counters()
    assert c['N_cumulative'] - c['r8']['configs'] - c['r8']['sensitivity'] == 403 and c['configs'] == 34 and c['validation_looks'] == 3
    assert c['r4']['configs'] == 37 and c['r5']['configs'] == 30 and c['r5']['validation_looks'] == 1
    if registry.is_registered(R.LOOK):
        assert registry.is_registered(R.LOOK, 'engine_check') and not registry.is_registered(R.LOOK, 'config')


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_') and callable(f):
            f(); print('ok', n)
