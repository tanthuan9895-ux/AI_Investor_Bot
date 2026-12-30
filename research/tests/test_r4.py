"""Round 4 tests.  Run:  python research/tests/test_r4.py
1. RSF with no filter and a 2R target is exactly the frozen RS-1 short book of v12
2. truncation invariance (no look-ahead) of every round-4 builder and of every sensitivity perturbation family
3. measurement helpers (Wilson interval, losing streak, profile rules)
4. round-4 registry budget is enforced and separate from the round-3 counters
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np, pandas as pd
import registry, strategies, r4_strategies as S, r4_common as C
from engine import Market, simulate
from data import Data, TS
from test_engine import check_truncation


def test_rsf_ref_equals_rs1():
    d = Data('D'); m = Market(d)
    a = simulate(m, [strategies.v12_sleeves(d, long_book=False)], scen='cons')['trades']
    b = simulate(m, [S.rsf_sleeve(d)], scen='cons')['trades']
    assert len(a) == len(b) and len(a) > 0
    assert np.allclose(a.pnl.values.astype(float), b.pnl.values.astype(float), atol=1e-14) and (a.et.values == b.et.values).all()


def test_truncation_r4():
    for name, (fn, kw) in S.BUILDERS.items():
        check_truncation(fn, **kw); print('  truncation ok:', name)
    for cid in ('RSF-01', 'EXH-01', 'TRL-04', 'M4H-01'):          # one perturbation set per family (covers every perturbed parameter)
        for pid, (fam, kw) in S.perturbations(cid).items():
            check_truncation(S.FAMILIES[fam], cuts=('2021-05-20', '2022-06-15'), **kw); print('  truncation ok:', pid)


def test_entries_only_in_state():
    d = Data('D')
    for cid in S.CONFIGS:
        sl = S.build(cid, d)
        assert not (sl.es & ~sl.meta['state']).any(), cid         # every trigger lies inside the mask used by the random baseline
        assert sl.s_stop_px is not None and sl.ws is not None


def test_helpers():
    lo, hi = C.wilson(30, 50); assert abs(lo - 0.4618) < 2e-3 and abs(hi - 0.7239) < 2e-3
    assert C.wilson(0, 0) == (0.0, 1.0)
    t = pd.DataFrame({'xt': pd.to_datetime(['2021-01-05', '2021-01-02', '2021-01-03', '2021-01-04', '2021-01-06'], utc=True),
                      'et': pd.to_datetime(['2021-01-01'] * 5, utc=True), 'pnl': [0.01, -0.01, -0.02, -0.01, -0.01]})
    assert C.max_consec_losses(t) == 3
    p = {'trades': 40, 'win_pct': 70.0, 'win_ci95': [54.6, 81.9], 'pf': 2.0, 'expectancy_pct_eq': 0.3, 'loss_to_win': 1.2, 'worst_trade_pct_eq': -2.0,
         'liquidations': 0, 'max_consec_losses': 2, 'maxdd_pct': -4.0, 'trades_per_bear_month': 2.0, 'pnl_sum_pct': 12.0,
         'episodes': {'a': {'trades': 3, 'pnl_pct': 1.0}, 'b': {'trades': 0, 'pnl_pct': 0.0}, 'c': {'trades': 9, 'pnl_pct': 2.0}}}
    assert all(C.profile_rules(p).values()) and not C.is_fail_D(p)
    p2 = dict(p, worst_trade_pct_eq=-3.1); assert C.profile_rules(p2)['P4'] is False
    p3 = dict(p, win_pct=62.0, win_ci95=[46.0, 75.0]); assert C.profile_rules(p3)['P2'] is False


def test_registry_r4_budget():
    registry.verify_chain(); c = registry.counters()
    assert c['configs'] == 34 and c['validation_looks'] == 3                       # round-3 counters untouched
    assert c['r4']['configs'] == len(S.CONFIGS) <= registry.BUDGET_R4['config'] and len(c['r4']['families']) <= 4
    assert c['N_cumulative'] == 274 + 34 + c['r4']['configs'] + c['r4']['sensitivity'] + c['r5']['configs'] + c['r5']['sensitivity'] + c['r8']['configs'] + c['r8']['sensitivity']
    assert registry.is_registered('FREEZE-R4') and all(registry.is_registered(x, 'config') for x in S.CONFIGS)
    try:
        registry.prereg('config', 'R4-BUDGET-PROBE', round=4, family='A-FIFTH-FAMILY'); raise AssertionError('family budget not enforced')
    except registry.BudgetExceeded:
        pass
    assert registry.counters()['entries'] == c['entries']                          # the refused entry was not written


if __name__ == '__main__':
    for n, f in list(globals().items()):
        if n.startswith('test_'):
            f(); print('PASS', n)
