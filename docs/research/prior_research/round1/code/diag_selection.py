"""Selection-period diagnostics (no validation data): F4 gross edge, random-entry baselines for F2-02 and F5-06."""
import numpy as np, json
import common
from common import *
from families import *

# F4 at zero cost
common.COST['zero'] = {'spot': 0.0, 'perp': 0.0}
for cfg in grid_f4():
    if cfg['ls'] == 0:
        tr = gen_f4(cfg, SEL_END); ret, t = simulate(tr, 'zero', T0, SEL_END); m = metrics(ret, t)
        print('F4 gross', cfg, 'n', m['trades'], 'net', m['net_pct'], 'sh', m['sharpe'], 'pf', m['pf'], 'avg bps', m['avg_r_net_bps'])

def rand_baseline(tf, build_kw, n_target, reps=200, seed=1):
    """Random long entries (same exit, sizing, costs), signal probability tuned to produce ~n_target trades."""
    rng = np.random.default_rng(seed); res = []
    data = {s: load(s, tf, SEL_END) for s in SYMS}
    kws = {s: build_kw(data[s]) for s in SYMS}
    p = 0.02
    for it in range(4):   # calibrate p
        n = sum(len(run_engine(data[s], s, rng.random(len(data[s])) < p, **kws[s])) for s in SYMS)
        p *= n_target / max(n, 1)
    for r in range(reps):
        tr = []
        for s in SYMS:
            tr += run_engine(data[s], s, rng.random(len(data[s])) < p, **kws[s])
        ret, t = simulate(tr, 'cons', T0, SEL_END); m = metrics(ret, t)
        res.append((m['sharpe'], m['net_pct'], m['pf'], m['trades'], m.get('avg_R', np.nan)))
    return np.array(res)

def kw_f2_02(d):
    a = (3 * atr(d, 20)).values
    return dict(stop_dist=a, trail=a)
def kw_f5_06(d):
    c = d['close']; ma = c.rolling(20).mean()
    return dict(stop_dist=2 * atr(d, 14).values, exit_long=(c < ma).values)

out = {}
for name, tf, kw, n, cfg, gen in (('F2-02', '1d', kw_f2_02, 118, dict(tf='1d', N=20, exit='TR', ls=0), gen_f2),
                                  ('F5-06', '4h', kw_f5_06, 581, dict(tf='4h', q=0.25, exit='MA', ls=0), gen_f5)):
    ret, t = simulate(gen(cfg, SEL_END), 'cons', T0, SEL_END); m = metrics(ret, t)
    R = rand_baseline(tf, kw, n)
    out[name] = dict(actual=dict(sharpe=m['sharpe'], net=m['net_pct'], pf=m['pf'], avg_R=m['avg_R'], n=m['trades']),
                     random=dict(sharpe_mean=float(R[:, 0].mean()), sharpe_p95=float(np.percentile(R[:, 0], 95)), net_mean=float(R[:, 1].mean()),
                                 net_p95=float(np.percentile(R[:, 1], 95)), pf_mean=float(R[:, 2].mean()), n_mean=float(R[:, 3].mean()),
                                 avgR_mean=float(np.nanmean(R[:, 4])), avgR_p95=float(np.nanpercentile(R[:, 4], 95)),
                                 pctile_of_actual_sharpe=float((R[:, 0] < m['sharpe']).mean()), pctile_of_actual_avgR=float((R[:, 4] < m['avg_R']).mean())))
    print(name, json.dumps(out[name], indent=0))
json.dump(out, open(RES + '/diag_random_selection.json', 'w'), indent=1)
