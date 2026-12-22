"""Phase 6: development experiments on tier D.   python research/run_dev.py prereg | run"""
import json, os, sys, time
import numpy as np, pandas as pd
import registry, stats, strategies
from data import Data, TS, D_END
from engine import Market, simulate

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results')
HYP = {
 'TOM': 'Turn-of-month flows (feature T37, t = 2.87 on D, BH-adjusted p 0.023): returns concentrate in the last 2 / first 3 days of a month. '
        'Long spot in that window only. Independent of the trend state, so it can deploy cash that v12 leaves idle.',
 'CSMN': 'Relative strength persists for about a week (features T23 t = 2.43 and T25 t = 2.26; both with the opposite sign to the reversal '
         'that was hypothesised). Long spot the strongest coin(s), short perp the weakest: market-neutral, so it should be uncorrelated with v12. '
         'Evaluated from 2020-02-10 (first date with three listed perps). Sample is short: expected status at best NEEDS MORE DATA / INCONCLUSIVE.',
 'SHK': 'Up-shock continuation (feature T10, t = 2.26): a day with return > 2 sigma is followed by above-average 3-day returns. '
        'Short holding period, can fire below SMA50 where v12 is flat.',
 'BRD': 'Breadth / trend quality (features T26 t = 3.46, T40 t = 3.19, T14 t = 2.93): returns are highest when all coins trend together. '
        'Extra long exposure only in broad uptrends, using the cash v12 leaves idle. Highly correlated with v12 by construction; the paired '
        'test decides whether it adds anything beyond more beta.',
}
WINDOW = {'TOM': '2017-08-17', 'CSMN': '2020-02-10', 'SHK': '2017-08-17', 'BRD': '2017-08-17'}


def prereg():
    assert registry.is_registered('FREEZE-1')
    for cid, (fam, kw) in strategies.CONFIGS.items():
        registry.prereg('config', cid, family=fam, phase=6, hypothesis=HYP[fam], spec={'family': fam, 'params': kw, 'timeframe': '1d',
                        'sizing': 'min(0.25, 0.10 / sigma30) of equity' if fam != 'CSMN' else '20 % of equity per leg, re-sized at each rebalance (band 2 %)',
                        'builder': f'strategies.{strategies.FAMILIES[fam].__name__}', 'eval_start': WINDOW[fam], 'eval_end_exclusive': '2023-01-01'},
                        tier='D', cost_scenario='cons (primary); zero, normal, stress; delay +1 h and +24 h')
    print(registry.counters())


def run():
    assert all(registry.is_registered(c, 'config') for c in strategies.CONFIGS)
    data = Data('D'); mkt = Market(data); t0 = time.time()
    v12 = strategies.v12_sleeves(data)
    base = simulate(mkt, [v12], scen='cons'); R = {'v12': base['daily']['ret']}
    base_s = simulate(mkt, [v12], scen='stress')
    out = {'v12': {'cons': stats.metrics(base['daily'], base['trades']), 'stress': stats.metrics(base_s['daily'], base_s['trades'])}}
    ew = strategies.buy_hold_ew(data, base['daily'].index[0], D_END); R['ew_bh'] = ew.reindex(base['daily'].index).fillna(0.0)
    out['ew_bh'] = {'sharpe': round(stats.sharpe(R['ew_bh']), 3), 'net_pct': round(100 * float(np.prod(1 + R['ew_bh']) - 1), 1), 'maxdd_pct': round(100 * stats.maxdd(R['ew_bh']), 1)}
    idx = stats.sb_indices(len(base['daily']), 10, 5000, 7)
    def paired(a, b):
        xa, xb = a[idx], b[idx]
        ds = (xa.mean(1) / xa.std(1, ddof=1) - xb.mean(1) / xb.std(1, ddof=1)) * np.sqrt(365)
        return {'d_sharpe': round(stats.sharpe(a) - stats.sharpe(b), 3), 'ci': [round(float(q), 3) for q in np.percentile(ds, [2.5, 97.5])],
                'p_no_gain': float((ds <= 0).mean())}
    for cid, (fam, kw) in strategies.CONFIGS.items():
        st = TS(WINDOW[fam]); sl = strategies.build(cid, data); r = {}
        for sc in ('cons', 'zero', 'normal', 'stress'):
            x = simulate(mkt, [sl], scen=sc); r[sc] = stats.metrics(x['daily'], x['trades'], start=st)
            if sc == 'cons':
                R[cid] = x['daily']['ret']; r['info'] = x['info']; r['cons_fullD'] = {k: v for k, v in stats.metrics(x['daily'], x['trades']).items() if k in ('sharpe', 't', 'net_pct', 'cagr_pct', 'maxdd_pct')}
                x['trades'].to_csv(os.path.join(RES, 'trades', f'{cid}.csv'), index=False)
        for dl in (1, 24):
            x = simulate(mkt, [sl], scen='cons', delay_hours=dl); m = stats.metrics(x['daily'], x['trades'], start=st)
            r[f'delay{dl}h'] = {k: m[k] for k in ('net_pct', 'sharpe', 'cagr_pct', 'maxdd_pct', 'trades')}
        a = simulate(mkt, [v12, sl], scen='cons'); R['A_' + cid] = a['daily']['ret']
        ma = stats.metrics(a['daily'], a['trades'])
        r['addon'] = {'combined': {k: ma[k] for k in ('net_pct', 'cagr_pct', 'sharpe', 'maxdd_pct', 'expo_long', 'expo_short', 'years')},
                      'cand_long_pct': round(100 * float(a['daily'][f'pl_{cid}'].sum()), 2), 'cand_short_pct': round(100 * float(a['daily'][f'ps_{cid}'].sum()), 2),
                      'info': a['info'], 'paired': paired(a['daily']['ret'].values, base['daily']['ret'].values),
                      'd_cagr': round(ma['cagr_pct'] - out['v12']['cons']['cagr_pct'], 2), 'd_maxdd': round(ma['maxdd_pct'] - out['v12']['cons']['maxdd_pct'], 2),
                      'corr_with_v12': round(float(np.corrcoef(R[cid].values, R['v12'].values)[0, 1]), 3)}
        a2 = simulate(mkt, [v12, sl], scen='stress')
        r['addon']['d_sharpe_stress'] = round(stats.sharpe(a2['daily']['ret']) - out['v12']['stress']['sharpe'], 3)
        out[cid] = r
        c = r['cons']
        registry.result(cid, tier='D', cost_scenario='cons', data_manifest_hash=data.manifest_hash, seed=7,
                        summary={'net_pct': c['net_pct'], 'sharpe': c['sharpe'], 't': c['t'], 'maxdd_pct': c['maxdd_pct'], 'trades': c.get('trades'), 'pf': c.get('pf'),
                                 'stress_net_pct': r['stress']['net_pct'], 'addon_d_sharpe': r['addon']['paired']['d_sharpe'], 'addon_p_no_gain': r['addon']['paired']['p_no_gain']})
        print(f"{cid} sh {c['sharpe']:>6.2f} t {c['t']:>5.2f} net {c['net_pct']:>8.1f} dd {c['maxdd_pct']:>6.1f} n {c.get('trades', 0):>4} pf {c.get('pf', 0):>5.2f} "
              f"yrs {c['pos_years']} stress {r['stress']['net_pct']:>7.1f} d1h {r['delay1h']['net_pct']:>7.1f} d24h {r['delay24h']['net_pct']:>7.1f} | "
              f"addon dSh {r['addon']['paired']['d_sharpe']:>6.3f} p {r['addon']['paired']['p_no_gain']:.3f} dCAGR {r['addon']['d_cagr']:>6.2f} dDD {r['addon']['d_maxdd']:>6.2f} corr {r['addon']['corr_with_v12']:.2f}", flush=True)
    pd.DataFrame(R).to_csv(os.path.join(RES, 'dev_returns.csv'))
    json.dump(out, open(os.path.join(RES, 'dev_results.json'), 'w'), indent=1, default=str)
    print('v12', {k: out['v12']['cons'][k] for k in ('net_pct', 'cagr_pct', 'sharpe', 't', 'maxdd_pct', 'trades', 'pf')}, 'ew', out['ew_bh'], round(time.time() - t0), 's')


if __name__ == '__main__':
    os.makedirs(os.path.join(RES, 'trades'), exist_ok=True)
    {'prereg': prereg, 'run': run}[sys.argv[1]]()
