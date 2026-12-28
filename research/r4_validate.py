"""Round 4, Phase D: the single validation run on tiers V (contaminated) and H (spent) for the frozen shortlist.
python research/r4_validate.py        # reads the shortlist written by r4_robust.py; at most 2 configurations (registry budget)
"""
import json, os
import numpy as np, pandas as pd
import registry, stats, strategies
import r4_strategies as S, r4_common as C, r4_run
from data import Data, D_END, V_END, H_END
from engine import Market, simulate

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results', 'r4')
WIN = {'D': (C.EVAL_START, D_END), 'V': (D_END, V_END), 'H': (V_END, H_END), 'V+H': (D_END, H_END), 'ALL': (C.EVAL_START, H_END)}


def v_rules(p):
    if p['trades'] == 0:
        return {'V_trades_ge_10': False, 'V_net_pos': False, 'V_win_ge_55': False, 'V_pf_ge_1.3': False, 'V_worst_ge_-2.5': True, 'V_streak_le_4': True}
    return {'V_trades_ge_10': p['trades'] >= 10, 'V_net_pos': p['pnl_sum_pct'] > 0 and p['net_pct'] > 0, 'V_win_ge_55': p['win_pct'] >= 55.0,
            'V_pf_ge_1.3': p['pf'] >= 1.3, 'V_worst_ge_-2.5': p['worst_trade_pct_eq'] >= -2.5, 'V_streak_le_4': p['max_consec_losses'] <= 4}


def h_rule(p):
    if p['trades'] < 3:
        return None                         # no information
    return bool(p['pnl_sum_pct'] >= 0)


def main():
    rob = json.load(open(os.path.join(RES, 'robust_results.json'))); cids = rob['shortlist']
    assert 1 <= len(cids) <= 2 and any(e['id'] == 'R4-SHORTLIST' for e in registry.entries(event='note'))
    for c in cids:
        registry.prereg('validation_look', f'VL-R4-{c}', round=4, phase='D',
                        spec={'config': c, 'params': S.CONFIGS[c][1], 'windows': {k: [str(a), str(b)] for k, (a, b) in WIN.items()},
                              'eligible_by_rule': c in rob['shortlist_eligible'],
                              'rule': 'FREEZE-R4 validation_rules_one_run; continuous simulation from the first bar; trades assigned by entry time'},
                        tier='V+H', cost_scenario='cons (+ stress, delays)')
    data = Data('H', look_id=f'VL-R4-{cids[0]}'); mkt = Market(data)
    nbd = {w: C.bear_days(data, a, b) for w, (a, b) in WIN.items()}
    base, base_long = r4_run.bases(mkt, data); out = {'bear_days': nbd, 'shortlist': cids}
    def seg(d, w):
        a, b = WIN[w]; return d[(d.index >= a) & (d.index < b)]
    out['v12'] = {w: {'sharpe': round(stats.sharpe(seg(base['daily']['ret'], w).values), 3), 'net_pct': round(100 * float(np.prod(1 + seg(base['daily']['ret'], w).values) - 1), 2),
                      'maxdd_pct': round(100 * stats.maxdd(seg(base['daily']['ret'], w).values), 2)} for w in WIN}
    def run(sl, fam, tag):
        r = {}
        x = simulate(mkt, [sl], scen='cons'); x['trades'].to_csv(os.path.join(RES, 'trades', f'{tag}_full.csv'), index=False)
        x['daily'][['eq', 'ret', 'ws']].to_csv(os.path.join(RES, f'val_daily_{tag}.csv'))
        r['cons'] = {w: C.profile(x['trades'], x['daily'], a, b, nbd[w], C.EPISODES if w == 'D' else None) for w, (a, b) in WIN.items()}
        for sc, kw in [('stress', dict(scen='stress'))] + [(f'delay{d}h', dict(scen='cons', delay_hours=d)) for d in r4_run.delays(fam)]:
            y = simulate(mkt, [sl], **kw)
            r[sc] = {w: {k: v for k, v in C.profile(y['trades'], y['daily'], a, b, nbd[w]).items() if k in r4_run.KEEP} for w, (a, b) in WIN.items()}
        for form, sleeves in (('addon', [base['sleeve'], sl]), ('repl', [base_long['sleeve'], sl])):
            a_ = simulate(mkt, sleeves, scen='cons'); r[form] = {}
            for w in WIN:
                ra = seg(a_['daily']['ret'], w).values; rb = seg(base['daily']['ret'], w).values
                r[form][w] = {'sharpe': round(stats.sharpe(ra), 3), 'maxdd_pct': round(100 * stats.maxdd(ra), 2), 'paired': stats.paired_boot(ra, rb)}
        return r
    out['RS1'] = run(S.rsf_sleeve(data, name='RS1'), 'RSF', 'RS1')
    for c in cids:
        fam = S.CONFIGS[c][0]; r = run(S.build(c, data), fam, c)
        V, Hh = r['cons']['V'], r['cons']['H']
        r['validation_rules'] = {**v_rules(V), 'H_net_ge_0_if_3_trades': h_rule(Hh)}
        r['validation_pass'] = all(v for v in r['validation_rules'].values() if v is not None)
        r['V_sign_fail'] = bool(V['trades'] > 0 and (V['pnl_sum_pct'] <= 0))
        ref = out['RS1']['cons']
        r['better_than_RS1'] = {w: bool(r['cons'][w]['trades'] > 0 and r['cons'][w]['win_pct'] >= ref[w]['win_pct'] + 10.0 and r['cons'][w]['pf'] >= ref[w]['pf']
                                        and r['repl'][w]['paired']['d_sharpe'] >= 0) for w in ('D', 'V')}
        out[c] = r
        registry.result(f'VL-R4-{c}', round=4, tier='V+H', cost_scenario='cons', data_manifest_hash=data.manifest_hash,
                        summary={'V': {k: V.get(k) for k in r4_run.KEEP + ('win_ci95',)}, 'H': {k: Hh.get(k) for k in r4_run.KEEP + ('win_ci95',)},
                                 'rules': r['validation_rules'], 'pass': r['validation_pass'], 'better_than_RS1': r['better_than_RS1']})
    for tag in ['RS1'] + cids:
        for w in WIN:
            p = out[tag]['cons'][w]
            print(f"{tag:>7} {w:>3} n {p['trades']:>3} win {p.get('win_pct', 0):>5.1f} {str(p.get('win_ci95')):>14} pf {p.get('pf', 0):>5.2f} sum {p.get('pnl_sum_pct', 0):>6.2f} "
                  f"exp {p.get('expectancy_pct_eq', 0):>6.3f} dd {p['maxdd_pct']:>6.2f} streak {p.get('max_consec_losses', 0)} worst {p.get('worst_trade_pct_eq', 0):>6.2f} "
                  f"/bm {p['trades_per_bear_month']} | add {out[tag]['addon'][w]['paired']['d_sharpe']:>6.3f} repl {out[tag]['repl'][w]['paired']['d_sharpe']:>6.3f}")
        if tag != 'RS1': print(tag, out[tag]['validation_rules'], 'PASS' if out[tag]['validation_pass'] else 'NOT PASSED', 'better than RS-1', out[tag]['better_than_RS1'])
    json.dump(out, open(os.path.join(RES, 'validation_results.json'), 'w'), indent=1, default=str)


if __name__ == '__main__':
    main()
