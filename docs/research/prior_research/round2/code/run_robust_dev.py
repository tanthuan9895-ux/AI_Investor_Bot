import json, glob
from lib import *; from fam import *; from detectors import detector
P = Panel(DEV_END); out = {}
# ---------- HM-L
print('--- HM-L (rows: BTC gate SMA; cols: coin SMA)'); rows = []
b = P.C['BTCUSDT']; tw = P.tw(); nsy = len(SYMS)
for G in (50, 100, 150, 200):
    gate = np.repeat((b > b.rolling(G).mean()).values[:, None], nsy, 1)
    for L in (20, 50, 100):
        el = (P.C > P.sma(L)).values & gate
        tid = f'HM-L-G{G}-L{L}'
        D, ep, _ = sim(P, el, ~el, twl=tw); m = summarize(D, ep, T0, DEV_END)
        if G != 100: D.to_csv(f'{RES}/daily_{tid}.csv'); rows.append({'id': tid, 'family': 'HM', 'cons': m})
        print(tid, m['sh'], m['dd'], m['cagr'], m['posy'])
# ---------- HM-S (short book alone)
print('--- HM-S (S4-50, R02)')
for tm in (1.5, 2.0, 3.0):
    for md in (10, 15, 20):
        tid = f'HM-S-t{tm}-d{md}'
        kw = build(P, det_s='R02', smod='S4-50-T'); kw.update(s_tgt_mult=tm, s_maxdays=md)
        D, ep, _ = sim(P, **kw); m = summarize(D, ep, T0, DEV_END)
        if not (tm == 2.0 and md == 15): D.to_csv(f'{RES}/daily_{tid}.csv'); rows.append({'id': tid, 'family': 'HM', 'cons': m})
        print(tid, 'S_sh', m['S_sh'], 'S_sum', m['S_sum'], 'n', m['n'], 'pf', m.get('pf'), m['years'])
json.dump(rows, open(f'{RES}/dev_HM.json', 'w'), indent=1, default=float)
# ---------- random-entry baseline for S4-50-T
print('--- random entry baseline (S4-50-T, R02)')
kw = build(P, det_s='R02', smod='S4-50-T'); D, ep, _ = sim(P, **kw)
act = summarize(D, ep, T0, DEV_END); bear = detector(P, 'R02') == -1; sok = P.short_ok()
cnt = ep.groupby('sym').size().to_dict(); rng = np.random.default_rng(7); sums = []; shs = []
for rep in range(300):
    es = np.zeros(bear.shape, bool)
    for j, s in enumerate(SYMS):
        pool = np.flatnonzero(bear[:, j] & sok[:, j] & np.isfinite(kw['s_stop_px'][:, j]))
        es[rng.choice(pool, size=min(cnt.get(s, 0), len(pool)), replace=False), j] = True
    k2 = dict(kw); k2['es'] = es
    D2, ep2, _ = sim(P, **k2); m2 = summarize(D2, ep2, T0, DEV_END); sums.append(m2['S_sum']); shs.append(m2['S_sh'])
sums = np.array(sums); shs = np.array(shs)
out['random_S4'] = {'actual_S_sum': act['S_sum'], 'actual_S_sh': act['S_sh'], 'rand_mean_sum': float(sums.mean()), 'rand_p90_sum': float(np.percentile(sums, 90)),
                    'pctile_sum': float((sums < act['S_sum']).mean() * 100), 'rand_mean_sh': float(shs.mean()), 'pctile_sh': float((shs < act['S_sh']).mean() * 100)}
print(out['random_S4'])
# random baseline for always-short / S2-50 style: random start days, hold = actual episode lengths (signal-exit modules)
for nm, mod in (('S2-50', 'S2-50'),):
    kw = build(P, det_s='R02', smod=mod); D, ep, _ = sim(P, **kw); act = summarize(D, ep, T0, DEV_END)
    sums = []
    for rep in range(300):
        es = np.zeros(bear.shape, bool); xs = np.ones(bear.shape, bool)
        for j, s in enumerate(SYMS):
            pool = np.flatnonzero(bear[:, j] & sok[:, j]); e = ep[ep.sym == s]
            for hold in e['days'].values:
                st = rng.choice(pool); es[st, j] = True; xs[st:st + max(1, int(hold)), j] = False
        xs = xs | ~bear   # still forced out when the regime leaves bear
        es = es & ~xs
        D2, ep2, _ = sim(P, np.zeros(bear.shape, bool), np.zeros(bear.shape, bool), es, xs, twl=P.tw()); sums.append(summarize(D2, ep2, T0, DEV_END)['S_sum'])
    sums = np.array(sums)
    out['random_' + nm] = {'actual_S_sum': act['S_sum'], 'rand_mean_sum': float(sums.mean()), 'rand_p90_sum': float(np.percentile(sums, 90)), 'pctile_sum': float((sums < act['S_sum']).mean() * 100)}
    print(nm, out['random_' + nm])
# ---------- hypothetical 2018 (spot shorts, zero funding)
print('--- hypothetical shorts incl. 2018 (DIAGNOSTIC)')
for mod in ('S4-50-T', 'S2-50', 'S1', 'S4-20-T', 'S3-10'):
    kw = build(P, det_s='R02', smod=mod); D, ep, _ = sim(P, hypo_short=True, **kw); m = summarize(D, ep, T0, DEV_END)
    e18 = ep[(ep.et >= TS('2018-01-01')) & (ep.et < TS('2019-01-01'))]
    out['hypo_' + mod] = {'years': m['years'], 'S_sh': m['S_sh'], 'n': m['n'], 'pf': m.get('pf'), 'n2018': len(e18)}
    print(mod, out['hypo_' + mod])
json.dump(out, open(f'{RES}/dev_robust.json', 'w'), indent=1, default=float)
