"""Phase 8: the single validation look (tiers V and H) for the frozen shortlist.

python research/validate.py CID [CID ...]     # at most 3 ids in total across the whole program (registry budget)
Each id is pre-registered as a validation_look before tier V/H files are opened. No change is allowed afterwards.
"""
import json, os, sys
import numpy as np, pandas as pd
import registry, stats, strategies
from data import Data, TS, D_END, V_END, H_END
from engine import Market, simulate
from run_dev import WINDOW

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results')
WIN = {'D': (None, D_END), 'V': (D_END, V_END), 'H': (V_END, H_END), 'V+H': (D_END, H_END)}


def main(cids):
    rob = json.load(open(os.path.join(RES, 'robust_results.json')))
    elig = {fo['config'] for fo in rob['families'].values() if fo['eligible_for_validation_look']}
    assert all(c in elig for c in cids), f'not on the shortlist: {set(cids) - elig}'
    for c in cids:
        registry.prereg('validation_look', f'VL-{c}', phase=8, spec={'config': c, 'params': strategies.CONFIGS[c][1], 'windows': {k: [str(a), str(b)] for k, (a, b) in WIN.items()},
                        'rule': 'net > 0 at cons on V and on H; Sharpe on V+H >= 0.5 x D Sharpe; short book positive on V+H; simulation runs continuously from the '
                                'first bar so positions and equity carry across tier boundaries; add-on comparison against v12 reported on each line'},
                        tier='V+H', cost_scenario='cons (+ stress)')
    data = Data('H', look_id=f'VL-{cids[0]}'); mkt = Market(data)
    v12 = strategies.v12_sleeves(data); out = {}
    base = {sc: simulate(mkt, [v12], scen=sc) for sc in ('cons', 'stress')}
    ew = strategies.buy_hold_ew(data, base['cons']['daily'].index[0], H_END).reindex(base['cons']['daily'].index).fillna(0.0)
    def sl_(d, w):
        a, b = WIN[w]; return d[(d.index >= (a if a is not None else d.index[0])) & (d.index < b)]
    out['v12'] = {w: stats.metrics(base['cons']['daily'], base['cons']['trades'], start=WIN[w][0], end=WIN[w][1]) for w in WIN}
    out['v12_short_book'] = {w: stats.trade_stats(base['cons']['trades'][(base['cons']['trades'].dir < 0) & (base['cons']['trades'].et >= (WIN[w][0] or TS('2000-01-01'))) & (base['cons']['trades'].et < WIN[w][1])]) for w in WIN}
    out['ew_bh'] = {w: {'net_pct': round(100 * float(np.prod(1 + sl_(ew, w)) - 1), 1), 'sharpe': round(stats.sharpe(sl_(ew, w)), 3), 'maxdd_pct': round(100 * stats.maxdd(sl_(ew, w)), 1)} for w in WIN}
    for c in cids:
        fam = strategies.CONFIGS[c][0]; sl = strategies.build(c, data); r = {}
        for sc in ('cons', 'stress', 'normal'):
            x = simulate(mkt, [sl], scen=sc)
            r[sc] = {w: stats.metrics(x['daily'], x['trades'], start=WIN[w][0] if w != 'D' else TS(WINDOW[fam]), end=WIN[w][1]) for w in WIN}
            if sc == 'cons':
                x['trades'].to_csv(os.path.join(RES, 'trades', f'{c}_full.csv'), index=False); x['daily'][['eq', 'ret']].to_csv(os.path.join(RES, f'val_daily_{c}.csv'))
                r['boot'] = {w: dict(zip(('ci95', 'p_le_0'), stats.boot_sharpe_ci(sl_(x['daily']['ret'], w).values))) for w in ('V', 'H', 'V+H')}
        a = simulate(mkt, [v12, sl], scen='cons'); r['addon'] = {}
        for w in WIN:
            ra = sl_(a['daily']['ret'], w).values; rb = sl_(base['cons']['daily']['ret'], w).values
            ma = stats.metrics(a['daily'], a['trades'], start=WIN[w][0], end=WIN[w][1])
            r['addon'][w] = {'combined': {k: ma[k] for k in ('net_pct', 'cagr_pct', 'sharpe', 'maxdd_pct')}, 'v12': {k: out['v12'][w][k] for k in ('net_pct', 'cagr_pct', 'sharpe', 'maxdd_pct')},
                             'paired': stats.paired_boot(ra, rb), 'cand_long_pct': round(100 * float(sl_(a['daily'][f'pl_{c}'], w).sum()), 2),
                             'cand_short_pct': round(100 * float(sl_(a['daily'][f'ps_{c}'], w).sum()), 2)}
        dS = r['cons']['D']['sharpe']; V, Hh, VH = r['cons']['V'], r['cons']['H'], r['cons']['V+H']
        r['validation_rules'] = {'net_pos_V': bool(V['net_pct'] > 0), 'net_pos_H': bool(Hh['net_pct'] > 0), 'sharpe_VH_ge_half_D': bool(VH['sharpe'] >= 0.5 * dS),
                                 'short_book_pos_VH': bool(VH['short_pct'] > 0) if VH.get('n_short', 0) or VH['short_pct'] != 0 else None}
        r['validation_pass'] = all(v for v in r['validation_rules'].values() if v is not None)
        out[c] = r
        registry.result(f'VL-{c}', tier='V+H', cost_scenario='cons', data_manifest_hash=data.manifest_hash,
                        summary={'V': {k: V.get(k) for k in ('net_pct', 'sharpe', 'maxdd_pct', 'trades', 'pf')}, 'H': {k: Hh.get(k) for k in ('net_pct', 'sharpe', 'maxdd_pct', 'trades', 'pf')},
                                 'rules': r['validation_rules'], 'pass': r['validation_pass'], 'addon_d_sharpe_V': r['addon']['V']['paired']['d_sharpe'], 'addon_d_sharpe_H': r['addon']['H']['paired']['d_sharpe']})
        for w in ('D', 'V', 'H', 'V+H'):
            m = r['cons'][w]; ad = r['addon'][w]
            print(f"{c} {w:>3} net {m['net_pct']:>8.1f} cagr {m['cagr_pct']:>6.1f} sh {m['sharpe']:>5.2f} dd {m['maxdd_pct']:>6.1f} n {m.get('trades', 0):>4} pf {m.get('pf', 0):>5.2f} exp {m.get('expectancy_pct_eq', 0):>7.4f} "
                  f"L {m['long_pct']:>7.1f} S {m['short_pct']:>7.1f} stress {r['stress'][w]['net_pct']:>7.1f} | addon dSh {ad['paired']['d_sharpe']:>6.3f} p {ad['paired']['p_no_gain_sharpe']:.3f} "
                  f"comb {ad['combined']['sharpe']:.2f}/{ad['combined']['cagr_pct']:.1f}/{ad['combined']['maxdd_pct']:.1f} v12 {ad['v12']['sharpe']:.2f}/{ad['v12']['cagr_pct']:.1f}/{ad['v12']['maxdd_pct']:.1f} years {m['years']}")
        print(c, r['validation_rules'], 'PASS' if r['validation_pass'] else 'FAIL', r['boot'])
    print('ew', out['ew_bh']); print('v12 short book', out['v12_short_book'])
    json.dump(out, open(os.path.join(RES, 'validation_results.json'), 'w'), indent=1, default=str)


if __name__ == '__main__':
    main(sys.argv[1:])
