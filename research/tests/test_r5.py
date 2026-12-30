"""Round 5 tests: contribution accounting, closed budget, no look-ahead, metrics, registry budget.
python research/tests/test_r5.py   (or pytest research/tests/test_r5.py)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np, pandas as pd
import registry
import r5_core as C

DAYS = pd.date_range('2017-08-17', '2022-12-31', freq='D', tz='UTC')
END = C.TS('2023-01-01')


def synth(seed=0, flat=False):
    rng = np.random.default_rng(seed)
    c = pd.DataFrame({s: (np.full(len(DAYS), 100.0) if flat else 100 * np.exp(np.cumsum(rng.normal(0.0005, 0.04, len(DAYS))))) for s in C.SYMS}, index=DAYS)
    o = c.shift(1).bfill()                                   # open = previous close
    c.loc[c.index < C.TS('2020-08-11'), 'SOLUSDT'] = np.nan; o.loc[o.index < C.TS('2020-08-11'), 'SOLUSDT'] = np.nan
    return C.build_prices(o, c)


def test_flat_price_zero_cost_value_equals_contributions():
    P = synth(flat=True)
    for cid, cfg in C.CONFIGS.items():                       # buying, selling and the reserve never create or destroy money
        r = C.simulate(P, cfg, end=END, cost=0.0)
        assert np.allclose(r['V'], np.cumsum(r['CF']), atol=1e-9), cid


def test_cost_arithmetic_and_fill_at_open():
    P = synth(flat=True); cfg = C.plain(C.CONFIGS['MM-01'])
    r = C.simulate(P, cfg, end=END, cost=0.01); n = r['n_dec']
    assert n == 57 and abs(r['CF'].sum() - 57) < 1e-12                                  # 2018-04 .. 2022-12
    assert abs(r['V'][-1] - 57 / 1.01) < 1e-9                                           # every unit bought at open * 1.01
    i = int(np.searchsorted(P['days'], C.TS('2019-06-01'))); P['open'].iloc[i, 0] = 200.0   # only the fill day's open matters
    r2 = C.simulate(P, cfg, end=END, cost=0.0); r0 = C.simulate(synth(flat=True), cfg, end=END, cost=0.0)
    assert abs((r0['V'][-1] - r2['V'][-1]) - 0.5) < 1e-9                                # that month bought half the units


def test_closed_budget_same_contributions_and_reserve_never_negative():
    P = synth(3)
    for cid, cfg in C.CONFIGS.items():
        log = []; s = C.simulate(P, cfg, end=END, log=log); p = C.simulate(P, C.plain(cfg), end=END)
        assert np.allclose(s['CF'], p['CF']), cid                                       # identical external cash flows
        L = pd.DataFrame(log); assert (L.cash > -1e-12).all() and (s['cash'] > -1e-9).all(), cid
        assert (L.buy_usdt <= L.cash + L.buy_usdt + 1e-12).all()
        if cfg['freq'] == 'M':
            assert abs(s['CF'].sum() - 57) < 1e-9, cid                                  # unlisted coins hand their share to the listed ones
    w = C.simulate(P, C.CONFIGS['MM-07'], end=END)
    assert abs(w['CF'].sum() / 57 - 1) < 0.01                                           # weekly schedule contributes the same per year


def test_no_lookahead_signals_and_paths():
    P = synth(5); cut = C.TS('2021-03-01'); i = int(np.searchsorted(P['days'], cut))
    c2 = P['close'].copy(); o2 = P['open'].copy()
    c2.iloc[i:] = c2.iloc[i:] * 3.7; o2.iloc[i + 1:] = o2.iloc[i + 1:] * 3.7         # the future changes from the close of day i on
    P2 = C.build_prices(o2, c2)
    for s in C.SYMS:
        a = P['sig'][s].iloc[:i + 1]; b = P2['sig'][s].iloc[:i + 1]
        assert np.allclose(a.values, b.values, equal_nan=True)                          # the signal for the open of day i uses closes <= i-1
        t = C.signals(P['close'][s].iloc[:i + 1]); assert np.allclose(t.values, a.values, equal_nan=True)   # truncation invariance
    for cid, cfg in list(C.CONFIGS.items()) + list(C.PERTURB.items()):
        a = C.simulate(P, cfg, end=END); b = C.simulate(P2, cfg, end=END)
        assert np.allclose(a['V'][:i - int(np.searchsorted(P['days'], C.START))], b['V'][:i - int(np.searchsorted(P['days'], C.START))]), cid


def test_no_lookahead_real_tier_D():
    from data import Data
    d = Data('D'); o = d.panel('spot', '1d', 'open'); c = d.panel('spot', '1d', 'close'); P = C.build_prices(o, c)
    cut = C.TS('2021-06-01'); P2 = C.build_prices(o[o.index < cut], c[c.index < cut])
    for cid in ('MM-01', 'DD-01', 'HAL-05', 'CMB-01', 'MM-08', 'CMB-07', 'MM-07'):
        a = C.simulate(P, C.CONFIGS[cid], end=cut); b = C.simulate(P2, C.CONFIGS[cid], end=cut)
        assert np.allclose(a['V'], b['V']) and np.allclose(a['CF'], b['CF']), cid
    s = P['sig']['BTCUSDT']; assert s.loc[C.START, 'mm'] > 0 and np.isnan(s['mm'].iloc[199]) and s['mm'].iloc[200] > 0   # SMA200 warm before the start


def test_rules_zones():
    sig = pd.DataFrame({'mm': [np.nan, 0.7, 0.9, 1.2, 2.0, 2.5, 2.5], 'dd': [np.nan, 0.7, 0.45, 0.3, 0.1, 0.0, 0.0], 'k': [0, 30, 40, 5, 13, 17, 61.0]})
    m, q, s = C.rule_actions('mayer', C.CONFIGS['MM-01']['params'], sig); assert list(m) == [1, 3, 2, 1, 0.5, 0, 0]
    m, q, s = C.rule_actions('dd', C.CONFIGS['DD-01']['params'], sig); assert list(m) == [1, 3, 2, 1, 0.5, 0.5, 0.5]
    m, q, s = C.rule_actions('halving', C.CONFIGS['HAL-05']['params'], sig)
    assert list(m) == [1, 3, 2, 1, 0, 0, 0] and list(s) == [0, 0, 0, 0, 0.05, 0.05, 0.05] and q[1] > 0 and q[2] == 0   # k = 61 -> month 13 of the next epoch
    m, q, s = C.rule_actions('combo', C.CONFIGS['CMB-01']['params'], sig)
    assert list(m) == [1, 3, 2, 1, 0.5, 0, 0] and list(s) == [0, 0, 0, 0, 0, 0.1, 0.1] and abs(q[1] - 1 / 6) < 1e-12 and abs(q[2] - 1 / 12) < 1e-12
    m, q, s = C.rule_actions('combo', C.CONFIGS['CMB-05']['params'], sig); assert list(m) == [1, 1, 1, 1, 1, 0, 0] and q[1] > 0 and q[3] == 0 and s[5] == 0.1


def test_metrics():
    cf = np.zeros(731); cf[0] = 1.0; assert abs(C.xirr(cf, 1.1 ** (731 / 365.25)) - 0.10) < 1e-6
    cf = np.zeros(366); cf[0] = 1; cf[183] = 1; assert C.xirr(cf, 2.0) < 1e-9 and C.xirr(cf, 2.0) > -1e-6
    P = synth(1); cfg = C.plain(C.CONFIGS['MM-01']); r = C.simulate(P, cfg, end=END, cost=0.0)
    tw = C.twr(r['V'], r['CF']); px = P['close']['BTCUSDT'].values; a = int(np.searchsorted(P['days'], C.START))
    assert abs(np.prod(1 + tw) - px[len(px) - 1] / px[a - 1]) < 1e-9                   # open = previous close: pot return = coin return
    V = np.array([1.0, 2, 3, 1.5, 4]); CFv = np.array([1.0, 1, 1, 0, 0]); m = C.path_metrics(V, CFv)
    assert m['min_value_to_contrib'] == 0.5 and m['max_shortfall'] == 1.5 and m['underwater_longest_days'] == 1 and abs(m['maxdd_twr_pct'] + 50) < 1e-9
    L = C.lump_sum(synth(flat=True), cfg, end=END, cost=0.0); assert abs(L['V'][-1] - 57) < 1e-9 and L['CF'].sum() == 57


def test_registry_r5_budget():
    registry.verify_chain(); c = registry.counters()
    assert c['configs'] == 34 and c['r4']['configs'] == 37 and c['r4']['sensitivity'] == 12                 # earlier rounds untouched
    assert c['r5']['configs'] == len(C.CONFIGS) == 30 and len(c['r5']['families']) == 4 and c['r5']['sensitivity'] == len(C.PERTURB) == 16
    assert c['N_cumulative'] - c['r8']['configs'] - c['r8']['sensitivity'] == 357 + 30 + 16      # round 8 (2026-12-30) has its own counter
    assert registry.is_registered('FREEZE-R5') and all(registry.is_registered(x, 'config') for x in C.CONFIGS)
    for kind, id_, kw in (('config', 'R5-PROBE', {'family': 'MM'}), ('sensitivity', 'R5-PROBE-S', {}), ('validation_look', 'R5-PROBE-V', {})):
        try:
            registry.prereg(kind, id_, round=5, **kw); raise AssertionError('round-5 budget not enforced')
        except registry.BudgetExceeded:
            pass
    assert registry.counters()['entries'] == c['entries']


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_'):
            f(); print('PASS', n)
