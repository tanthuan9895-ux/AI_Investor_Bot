"""Round 8 tests.  Run:  python research/tests/test_r8.py   (or pytest research/tests/test_r8.py)
1. carry accounting on synthetic paths: cost arithmetic of both legs, funding sign (negative funding = the carry pays),
   funding at the entry instant excluded, delta neutrality, spot-perp basis divergence, resize band
2. no look-ahead: trailing funding uses events strictly before the decision; carry signal and carry account are
   truncation invariant on tier D; every intraday builder is truncation invariant (engine check)
3. intraday rule semantics: one entry per coin per day at the registered hour, flat by 23:00 UTC, re-entry next day
4. day-level measurement helpers and the frozen rule evaluation
5. round-8 registry budget is enforced and separate from the earlier rounds
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, pandas as pd
import registry, r8_core as C
from engine import Market, simulate, Sleeve, COSTS
from data import Data, TS, SYMS, D_END
from test_engine import check_truncation, fake_market

RS, RP = COSTS['cons']['fs'] + COSTS['cons']['ss'], COSTS['cons']['fp'] + COSTS['cons']['ss']


def _mk(spot, perp=None, fund=None, t0='2021-01-01'):
    perp = spot if perp is None else perp
    m = fake_market(spot, spot, spot, spot, perp, perp, perp, perp, fund=fund, t0=t0)
    m.day_end[:-1] = (m.H[1:].hour == 0)
    return m


def _on(m, rows):
    """rows: {hour index: bool} decisions for the single synthetic coin."""
    return pd.DataFrame({'X': list(rows.values())}, index=m.H[list(rows.keys())])


def test_carry_cost_arithmetic():
    assert abs(RS - 0.00205) < 1e-15 and abs(RP - 0.00155) < 1e-15
    m = _mk([100.0] * 12)
    r = C.carry_sim(m, _on(m, {1: True, 6: False}), ['X'], scen='cons')
    w = C.W_SIDE; exp = 1 - 2 * w * (RS + RP)                       # entry + exit, both legs, flat prices
    assert abs(r['daily']['eq'].iloc[-1] - exp) < 1e-12, (r['daily']['eq'].iloc[-1], exp)
    t = r['trades']; assert len(t) == 1 and abs(t.pnl.iloc[0] - (exp - 1)) < 1e-12 and abs(t.fees.iloc[0] - 2 * w * (RS + RP)) < 1e-12
    assert abs(r['daily']['cost'].sum() - w * (RS + RP) * (1 + 1 / (1 - w * (RS + RP)))) < 1e-12   # cost column is relative to the equity before the fill
    z = C.carry_sim(m, _on(m, {1: True, 6: False}), ['X'], scen='zero')
    assert abs(z['daily']['eq'].iloc[-1] - 1.0) < 1e-12
    s = C.carry_sim(m, _on(m, {1: True, 6: False}), ['X'], scen='stress')
    assert abs((1 - s['daily']['eq'].iloc[-1]) - 1.5 * (1 - exp)) < 1e-12


def test_carry_funding_sign():
    u = C.W_SIDE / 100.0
    for rate, sign in ((0.001, 1), (-0.001, -1)):
        # funding at hour 1 (= entry instant) must be excluded, hours 3 and 5 count, hour 8 is after the exit at hour 6
        m = _mk([100.0] * 12, fund={1: 0.5 * 100, 3: rate * 100, 5: rate * 100, 8: 0.5 * 100})
        r = C.carry_sim(m, _on(m, {1: True, 6: False}), ['X'], scen='zero')
        pnl = r['daily']['eq'].iloc[-1] - 1
        assert abs(pnl - 2 * u * rate * 100) < 1e-12 and np.sign(pnl) == sign, (rate, pnl)
        assert abs(r['trades'].fund.iloc[0] - 2 * u * rate * 100) < 1e-12
        assert np.sign(r['daily']['fund'].sum()) == sign              # negative funding: the carry PAYS


def test_carry_neutral_and_basis():
    path = [100, 100, 120, 80, 150, 60, 110, 110, 110]
    m = _mk(path)                                                      # perp == spot: price moves cancel exactly
    r = C.carry_sim(m, _on(m, {1: True, 6: False}), ['X'], scen='zero', band=9.0)
    assert abs(r['daily']['eq'].iloc[-1] - 1.0) < 1e-12
    perp = [100, 100, 120, 80, 150, 60, 111, 111, 111]                 # perp 1 richer than spot at the exit: basis loss on the short
    m = _mk(path, perp)
    r = C.carry_sim(m, _on(m, {1: True, 6: False}), ['X'], scen='zero', band=9.0)
    assert abs(r['daily']['eq'].iloc[-1] - (1 - C.W_SIDE / 100.0 * 1.0)) < 1e-12
    perp = [100, 101, 120, 80, 150, 60, 110, 110, 110]                 # perp 1 richer at the entry: the basis is earned
    m = _mk(path, perp)
    r = C.carry_sim(m, _on(m, {1: True, 6: False}), ['X'], scen='zero', band=9.0)
    assert abs(r['daily']['eq'].iloc[-1] - (1 + C.W_SIDE / 100.0 * 1.0)) < 1e-12
    assert r['info']['max_mark_rise_since_sizing'] > 0.45              # 101 -> 150 seen by the margin monitor


def test_carry_resize_band():
    m = _mk([100.0, 100.0, 100.0, 200.0, 200.0, 200.0, 200.0, 200.0])
    on = _on(m, {1: True, 2: True, 4: True, 6: False})
    r = C.carry_sim(m, on, ['X'], scen='cons', band=0.25)
    assert r['info']['rebalances'] == 1                                # weight doubled -> one resize at hour 4, none at hour 2
    w = C.W_SIDE; u0 = w / 100.0; e1 = 1 - w * (RS + RP)               # equity after entry (hedged: the doubling changes nothing)
    u1 = w * e1 / 200.0; fee2 = (u0 - u1) * 200.0 * (RS + RP); fee3 = u1 * 200.0 * (RS + RP)
    assert abs(r['daily']['eq'].iloc[-1] - (e1 - fee2 - fee3)) < 1e-12
    r2 = C.carry_sim(m, on, ['X'], scen='cons', band=1.5)
    assert r2['info']['rebalances'] == 0


class _FakeFunding:
    def __init__(self, f): self.f = f
    def funding(self, sym): return self.f


def test_trailing_funding_strictly_before():
    ft = pd.date_range(TS('2021-01-01 00:00'), periods=30, freq='8h')
    f = pd.DataFrame({'funding_time': ft, 'funding_rate': np.arange(30) * 1e-4, 'mark_price': np.nan})
    days = pd.DatetimeIndex([TS('2021-01-03'), TS('2021-01-04'), TS('2021-01-01')])
    x = C.trailing_funding_ann(_FakeFunding(f), 'X', days, 1)
    # events in [2021-01-02 00:00, 2021-01-03 00:00): indices 3, 4, 5; the event AT 2021-01-03 00:00 (index 6) is not used
    assert abs(x.iloc[0] - (3 + 4 + 5) * 1e-4 * 365) < 1e-12 and abs(x.iloc[1] - (6 + 7 + 8) * 1e-4 * 365) < 1e-12
    assert np.isnan(x.iloc[2])                                         # no full window yet
    f2 = f.copy(); f2.loc[f2.funding_time >= TS('2021-01-03'), 'funding_rate'] = 9.9
    y = C.trailing_funding_ann(_FakeFunding(f2), 'X', days, 1)
    assert abs(y.iloc[0] - x.iloc[0]) < 1e-12                          # changing the future does not change the signal


def test_carry_truncation_invariance():
    full = Data('D'); mk = Market(full)
    for cid in ('CAR-02', 'CAR-04', 'CAR-08'):
        kw = C.CONFIGS[cid][1]; on = C.carry_signal(full, **kw)
        rf = C.carry_sim(mk, on, kw['coins'], start=C.EVAL_START)
        assert len(rf['trades']) > 0 or cid == 'CAR-02'
        for c in ('2021-05-20', '2022-06-15'):
            c = TS(c); td = Data('D', end=c); ont = C.carry_signal(td, **kw)
            assert ont.equals(on.loc[ont.index]), (cid, str(c))
            rt = C.carry_sim(Market(td), ont, kw['coins'], start=C.EVAL_START)
            n = len(rt['daily']) - 1
            assert np.allclose(rf['daily']['eq'].values[:n], rt['daily']['eq'].values[:n], atol=1e-12), (cid, str(c))
            A = rf['trades'][rf['trades'].xt < c]; assert len(A) == len(rt['trades']) and np.allclose(A.pnl.values, rt['trades'].pnl.values, atol=1e-12)
        print('  truncation ok:', cid)


def test_truncation_r8_builders():
    for name, (fn, kw) in C.BUILDERS.items():
        check_truncation(fn, cuts=('2021-05-20', '2022-06-15'), **kw); print('  truncation ok:', name)


def test_daily_round_trip_semantics():
    # engine semantics relied upon: entry row at 23:00 -> fill at the 00:00 open, s_maxbars = 23 -> exit at the 23:00 open,
    # rearm=False -> a new entry the next day
    n = 24 * 4; px = [100.0] * n; m = _mk(px)
    dec = m.H[1:].append(m.H[-1:] + pd.Timedelta(hours=1)); es = np.asarray(dec.hour == 0)[:, None]
    sl = Sleeve('t', dec_times=dec, es=es, ws=np.full((n, 1), 0.2), s_stop_frac=0.05, s_maxbars=23, rearm=False)
    t = simulate(m, [sl], scen='cons')['trades']
    assert len(t) == 3 and (t.et.dt.hour == 0).all() and (t.xt.dt.hour == 23).all() and (t.reason == 'time').all()
    assert np.allclose(t.pnl.values, -0.2 * 2 * RP, atol=1e-6)           # a flat day costs the round trip: 31 bps of the notional
    d = Data('D')
    for cid, hour in (('IDS-02', 0), ('IDS-07', 8), ('IDS-09', 13)):
        sl = C.ids_sleeve(d, name=cid, **C.CONFIGS[cid][1]); bear = C.bear_by_day(d)
        rows = np.nonzero(sl.es.any(axis=1))[0]; assert len(rows) > 50
        assert (sl.dec_times[rows].hour == hour).all()
        assert bear.reindex(sl.dec_times[rows].floor('D')).values.all()  # entries only on bear days
        t = simulate(Market(d), [sl], scen='cons', start=TS('2022-01-01'), end=TS('2022-07-01'))['trades']
        assert len(t) > 20 and (t.et.dt.hour == hour).all()
        assert ((t.xt.dt.floor('D') == t.et.dt.floor('D')) & (t.xt.dt.hour <= 23)).all()       # flat the same day
        assert t.groupby(['sym', t.et.dt.floor('D')]).size().max() == 1                       # one entry per coin per day
    sl = C.scp_sleeve(d, name='SCP-04', **C.CONFIGS['SCP-04'][1])
    assert sl.s_maxbars == 119 and abs(sl.s_tgt_R - 0.1) < 1e-12 and sl.s_stop_frac == 0.05


def test_helpers():
    idx = pd.date_range(TS('2022-01-01'), periods=8, freq='D')
    D = pd.DataFrame({'ret': [0.01, -0.02, 0.0, -0.01, -0.01, 0.02, 0.0, 0.01], 'to': 0.0, 'cost': 0.0, 'fund': [0.001, -0.001, 0, 0, 0, 0, 0, 0],
                      'wl': 0.0, 'ws': 0.0}, index=idx)
    D = C.with_active(D); assert D.active.sum() == 6
    assert C.losing_streak(D.ret.values, D.active.values) == 3          # the flat day inside the run does not break it
    p = C.day_profile(D, idx[0], idx[-1] + C.DAY, scope_days=pd.Series(True, index=idx))
    assert p['days'] == 8 and p['active_days'] == 6 and p['pos_days'] == 3 and p['pos_share_pct'] == 50.0 and p['active_share_of_scope_pct'] == 75.0
    assert p['worst_day_pct'] == -2.0 and abs(p['day_pf'] - 1.0) < 1e-9 and p['losing_streak_days'] == 3
    assert abs(p['worst_day_in_avg_win_days'] - 1.5) < 1e-9 and p['fund_neg_day_share_pct'] == round(100 / 6, 1)
    pm = C.day_profile(D, idx[0], idx[-1] + C.DAY, mask=pd.Series([True] * 2 + [False] * 6, index=idx)); assert pm['days'] == 2
    good = {'active_days': 300, 'active_share_of_scope_pct': 90.0, 'pos_share_pct': 70.0, 'pos_share_ci95': [64.6, 74.9], 'net_pct': 5.0, 'day_pf': 2.0,
            'boot_p_sharpe_le_0': 0.001, 'worst_day_pct': -0.4, 'worst_month_pct': -0.5, 'maxdd_pct': -1.0, 'worst_day_in_avg_win_days': 8.0,
            'losing_streak_days': 4}
    R, s = C.eval_rules(good, good, {'stress': good, 'delay1h': good}, good, good)
    assert s == 'PASS' and not R['E0_every_day'] and all(v for k, v in R.items() if k != 'E0_every_day')
    R, s = C.eval_rules(dict(good, worst_day_pct=-4.0), good, {'stress': good, 'delay1h': good}, good, good)
    assert s == 'INCONCLUSIVE' and not R['D4_tail']                    # high hit rate with a large bad day is not a pass
    R, s = C.eval_rules(dict(good, net_pct=-1.0), good, {'stress': good, 'delay1h': good}, good, good); assert s == 'FAIL'
    R, s = C.eval_rules(good, good, {'stress': good, 'delay1h': good}, dict(good, net_pct=-0.1), good); assert s == 'FAIL'
    R, s = C.eval_rules(dict(good, pos_share_pct=100.0), good, {'stress': good, 'delay1h': good}, good, good); assert R['E0_every_day']


def test_registry_r8_budget():
    registry.verify_chain(); c = registry.counters()
    assert c['configs'] == 34 and c['validation_looks'] == 3 and c['r4']['configs'] == 37 and c['r4']['sensitivity'] == 12   # earlier rounds untouched
    assert c['r5']['configs'] == 30 and c['r5']['sensitivity'] == 16 and c['r5']['validation_looks'] == 1
    assert len(C.CONFIGS) == 28 and len(C.PERTURB) == 12 and len({f for f, _ in C.CONFIGS.values()}) == 3
    assert len(C.CONFIGS) <= registry.BUDGET_R8['config'] and len(C.PERTURB) <= registry.BUDGET_R8['sensitivity']
    if registry.is_registered('FREEZE-R8'):
        assert c['r8']['configs'] == 28 and c['r8']['sensitivity'] == 12 and len(c['r8']['families']) == 3 and c['r8']['validation_looks'] == 1
        assert c['N_cumulative'] == 403 + 28 + 12
        assert all(registry.is_registered(x, 'config') for x in C.CONFIGS) and all(registry.is_registered(x, 'sensitivity') for x in C.PERTURB)
        for kind, id_, kw in (('sensitivity', 'R8-PROBE-S', {}), ('validation_look', 'R8-PROBE-V', {}), ('feature_test', 'R8-PROBE-F', {})):
            try:
                registry.prereg(kind, id_, round=8, **kw); raise AssertionError('round-8 budget not enforced')
            except registry.BudgetExceeded:
                pass
        assert registry.counters()['entries'] == c['entries']          # refused entries were not written


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_'):
            f(); print('PASS', n)
