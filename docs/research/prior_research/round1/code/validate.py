"""Single validation run for the frozen shortlist. Writes results/validation.json."""
import json, glob
import numpy as np, pandas as pd
import common
from common import *
from families import gen_f2, gen_f5
from dailysim import sim_daily, ep_metrics, build_f1b, build_f3b, build_f6c

VS = SEL_END; VE = VAL_END
SHORT = {
    'F1b-01': ('daily', build_f1b, dict(L=50), T0),
    'F3b-01': ('daily', build_f3b, dict(L=14), T0),
    'F6c-04': ('daily', build_f6c, dict(lb=21, ent=0.10, ext=0.0), pd.Timestamp('2019-09-10', tz='UTC')),
    'F2-02': ('trade', gen_f2, dict(tf='1d', N=20, exit='TR', ls=0), T0),
    'F5-06': ('trade', gen_f5, dict(tf='4h', q=0.25, exit='MA', ls=0), T0),
}

def trial_srs():
    v = []
    for f in glob.glob(RES + '/sel_F*.json'):
        for r in json.load(open(f)):
            if np.isfinite(r.get('sr_daily', np.nan)):
                v.append((r['id'], r['sr_daily']))
    return v

def alpha_beta(r, b):
    x = b.reindex(r.index).fillna(0).values; y = r.values
    X = np.column_stack([np.ones(len(x)), x]); coef, *_ = np.linalg.lstsq(X, y, rcond=None)
    res = y - X @ coef; s2 = res.var(ddof=2); cov = s2 * np.linalg.inv(X.T @ X)
    return dict(alpha_ann_pct=round(100 * coef[0] * 365, 2), alpha_t=round(float(coef[0] / np.sqrt(cov[0, 0])), 2), beta=round(float(coef[1]), 3),
                corr=round(float(np.corrcoef(x, y)[0, 1]), 3))

def run(sid):
    kind, fn, cfg, start = SHORT[sid]
    out = {'id': sid, 'cfg': cfg}
    rets = {}
    for sc in ('cons', 'norm', 'stress'):
        if kind == 'daily':
            kw = fn(cfg, VE); ret, ep = sim_daily(end=VE, scen=sc, **kw)
            sel = ep_metrics(ret, ep, start, VS); val = ep_metrics(ret, ep, VS, VE)
        else:
            tr = fn(cfg, VE); ret, t = simulate(tr, sc, T0, VE)
            sel = metrics(ret[ret.index < VS], t[t.et < VS]); val = metrics(ret[ret.index >= VS], t[t.et >= VS])
        out[sc] = {'selection': sel, 'validation': val}
        rets[sc] = ret
    r = rets['cons']; rs = r[(r.index >= start) & (r.index < VS)]; rv = r[r.index >= VS]
    r.to_csv(f'{RES}/ret_full_{sid}.csv')
    return out, rs, rv

if __name__ == '__main__':
    tr = trial_srs(); N = len(tr); srs = np.array([x[1] for x in tr])
    trend = np.array([x[1] for x in tr if x[0].split('-')[0] in ('F1', 'F1b', 'F2', 'F3', 'F3b', 'F5')])
    print('N trials', N, 'std ann SR all', srs.std() * np.sqrt(365), 'trend-cluster', trend.std() * np.sqrt(365), len(trend))
    res = {'N_trials': N, 'bench': {}}
    for nm, (s, e) in {'selection': (T0, VS), 'validation': (VS, VE), 'selection_from_2019-09-10': (pd.Timestamp('2019-09-10', tz='UTC'), VS)}.items():
        b, R = bench(s, e); res['bench'][nm] = b
    _, Rall = bench(T0, VE); ew = Rall.mean(axis=1, skipna=True).fillna(0)
    for sid in SHORT:
        out, rs, rv = run(sid)
        Ts = len(rs)
        out['dsr_selection'] = {
            'var_all_trials': dsr(rs, N, srs.var()),
            'var_null_1_over_T': dsr(rs, N, 1.0 / Ts),
            'var_trend_cluster': dsr(rs, N, trend.var()),
        }
        p0, _ = psr(rv, 0.0)
        out['validation_psr_vs_0'] = round(p0, 4)
        out['validation_dsr_5looks'] = dsr(rv, 5, 1.0 / len(rv))
        out['vs_EW'] = {'selection': alpha_beta(rs, ew), 'validation': alpha_beta(rv, ew)}
        res[sid] = out
        for sc in ('cons', 'norm', 'stress'):
            for per in ('selection', 'validation'):
                m = out[sc][per]
                print(sid, sc, per, {k: m.get(k) for k in ('trades', 'net_pct', 'cagr_pct', 'maxdd_pct', 'sharpe', 'pf', 'pos_years')})
        print('   years', out['cons']['validation']['years'], 'sym', out['cons']['validation'].get('per_sym_pnl_pct'), out['cons']['validation'].get('per_sym_trades'))
        print('   dsr', out['dsr_selection'], 'valPSR', out['validation_psr_vs_0'], out['validation_dsr_5looks'], 'vsEW', out['vs_EW'])
    for nm in res['bench']:
        print(nm, {k: (v['net_pct'], v['cagr_pct'], v['maxdd_pct'], v['sharpe'], v['years']) for k, v in res['bench'][nm].items()})
    json.dump(res, open(RES + '/validation.json', 'w'), indent=1, default=float)
