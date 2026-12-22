"""Post-validation diagnostics for frozen configs only (no new configs)."""
import json
from lib import *; from fam import *; from detectors import *
P = Panel(FULL_END); V0 = TS('2023-01-01'); out = {}
lab, turns = hindsight(P)
print('--- detector diagnostics, full data (lags at turns:', [str(P.days[i].date()) for i, _ in turns if i >= 230], ')')
for d in DET:
    out['diag_' + d] = diagnostics(P, d, lab, turns); print(d, out['diag_' + d])
# time share of regimes R02
st = detector(P, 'R02')[:, 0]
for y in range(2018, 2027):
    m = P.days.year == y; print(y, 'R02 bear share %.0f%%' % (100 * (st[m] == -1).mean()), end=' | ')
print()
# --- short book S4-50-T (as inside CSa)
kw = build(P, det_l='NONE', lmod='L0', det_s='R02', smod='S4-50-T')
D, ep, _ = sim(P, **kw); D2, ep2, _ = sim(P, trim=False, **kw)
print('short book identical without cap-trim:', bool(np.allclose(D['ps'], D2['ps'], atol=1e-9)))
era = D.index >= TS('2019-09-10'); s = D['ps'][era]
t = s.mean() / s.std() * np.sqrt(len(s))
e = ep[ep.dir < 0].copy(); e['et'] = pd.to_datetime(e.et)
g = e.loc[e.pnl > 0, 'pnl'].sum(); b = -e.loc[e.pnl < 0, 'pnl'].sum()
streak = cur = 0
for v in e.sort_values('xt').pnl.values:
    cur = cur + 1 if v <= 0 else 0; streak = max(streak, cur)
out['short_full'] = {'sum_pct': round(100 * float(s.sum()), 1), 'sharpe_era': round(float(s.mean() / s.std() * np.sqrt(365)), 2), 't_stat': round(float(t), 2),
                     'boot_ci': block_boot_sharpe(s), 'n': len(e), 'pf': round(float(g / b), 2), 'win': round(100 * float((e.pnl > 0).mean()), 1),
                     'avg_win_pct_eq': round(100 * float(e.pnl[e.pnl > 0].mean()), 2), 'avg_loss_pct_eq': round(100 * float(e.pnl[e.pnl <= 0].mean()), 2),
                     'worst_pct_eq': round(100 * float(e.pnl.min()), 2), 'best_pct_eq': round(100 * float(e.pnl.max()), 2), 'avg_days': round(float(e.days.mean()), 1),
                     'losing_streak': streak, 'reasons': e.reason.value_counts().to_dict(), 'by_sym': {k: [int(len(x)), round(100 * float(x.pnl.sum()), 1)] for k, x in e.groupby('sym')},
                     'time_short': round(float((D['ws'][era] > 0).mean()), 3), 'avg_expo_when_short': round(float(D['ws'][era][D['ws'][era] > 0].mean()), 3),
                     'fund_sum': round(100 * float(D['fund'].sum()), 2)}
print(out['short_full'])
bears = {'2020 (2019-09-10..2020-03-12, perp era part)': ('2019-09-10', '2020-03-13'), '2021 mid (2021-04-13..2021-07-20)': ('2021-04-13', '2021-07-21'),
         '2022 (2021-11-08..2022-11-21)': ('2021-11-08', '2022-11-22'), '2025-26 (2025-10-06..2026-12-21)': ('2025-10-06', '2026-12-22'),
         'bull 2020-03-13..2021-04-12': ('2020-03-13', '2021-04-13'), 'bull 2022-11-22..2025-10-05': ('2022-11-22', '2025-10-06')}
Dh, eph, _ = sim(P, hypo_short=True, **kw)
bears_h = {'2018 HYPOTHETICAL spot/no funding (2017-12-16..2018-12-15)': ('2017-12-16', '2018-12-16')}
for nm, (a, bb) in list(bears.items()) + list(bears_h.items()):
    X = Dh if 'HYPO' in nm else D; EE = eph if 'HYPO' in nm else ep
    m = (X.index >= TS(a)) & (X.index < TS(bb)); ee = EE[(EE.dir < 0) & (pd.to_datetime(EE.et) >= TS(a)) & (pd.to_datetime(EE.et) < TS(bb))]
    f = kw and (build(P, det_l='NONE', lmod='L0'))
    bh = P.C[(P.C.index >= TS(a)) & (P.C.index < TS(bb))]; bhr = (bh.iloc[-1] / bh.iloc[0] - 1)
    out['bear_' + nm] = {'short_pct_eq': round(100 * float(X['ps'][m].sum()), 1), 'long_pct_eq': round(100 * float(X['pl'][m].sum()), 1), 'trades': len(ee),
                         'win': round(100 * float((ee.pnl > 0).mean()), 0) if len(ee) else None,
                         'by_sym': {k[:3]: round(100 * float(x.pnl.sum()), 1) for k, x in ee.groupby('sym')}, 'bh_coin_ret_pct': {k[:3]: round(100 * float(v), 0) for k, v in bhr.items() if np.isfinite(v)}}
    print(nm, out['bear_' + nm])
# --- random-entry baseline, full perp era and validation only
bear = detector(P, 'R02') == -1; sok = P.short_ok(); rng = np.random.default_rng(11)
Z = np.zeros(bear.shape, bool); ks = dict(el=Z, xl=Z, twl=P.tw(), es=kw['es'], xs=kw['xs'], tws=kw['tws'], s_stop_px=kw['s_stop_px'], s_tgt_mult=2.0, s_maxdays=15)
Ds, eps, _ = sim(P, **ks); vm = Ds.index >= V0
act_full = Ds['ps'].sum() * 100; act_val = Ds['ps'][vm].sum() * 100
ev = eps.copy(); ev['et'] = pd.to_datetime(ev.et)
cf = ev.groupby('sym').size().to_dict(); rf = []; rv = []
for rep in range(300):
    es = np.zeros(bear.shape, bool)
    for j, sy in enumerate(SYMS):
        pool = np.flatnonzero(bear[:, j] & sok[:, j] & np.isfinite(ks['s_stop_px'][:, j]))
        es[rng.choice(pool, size=cf.get(sy, 0), replace=False), j] = True
    k2 = dict(ks); k2['es'] = es; Dr, _, _ = sim(P, **k2); rf.append(Dr['ps'].sum() * 100); rv.append(Dr['ps'][vm].sum() * 100)
rf = np.array(rf); rv = np.array(rv)
out['random_full'] = {'actual': round(float(act_full), 1), 'rand_mean': round(float(rf.mean()), 1), 'p90': round(float(np.percentile(rf, 90)), 1), 'pctile': round(float((rf < act_full).mean() * 100), 1)}
out['random_val'] = {'actual': round(float(act_val), 1), 'rand_mean': round(float(rv.mean()), 1), 'p90': round(float(np.percentile(rv, 90)), 1), 'pctile': round(float((rv < act_val).mean() * 100), 1)}
print('random full', out['random_full'], 'random val-part', out['random_val'])
# --- DSR + full-period comparisons from saved validation daily files
dp = json.load(open(f'{RES}/dsr_params.json'))
new_sr = []
import glob
for f in glob.glob(f'{RES}/daily_*.csv'):
    r = pd.read_csv(f, index_col=0)['ret']
    if r.std() > 0 and 'F1b-01' not in f: new_sr.append(r.mean() / r.std())
v_new = float(np.var(new_sr, ddof=1)); print('var SR new-study trials only (ann sd):', np.sqrt(v_new * 365), 'n', len(new_sr))
fb = pd.read_csv(f'{RES}/full_F1b-01.csv', index_col=0, parse_dates=True)['ret']
for tid in ['F1b-01', 'CSa-F1b+S4-50-T', 'CSc-R02-L3+S4-50-T', 'RD-R03-PL', 'LM-R02-L3', 'LM-R02-L5']:
    r = pd.read_csv(f'{RES}/full_{tid}.csv', index_col=0, parse_dates=True)['ret']
    dev = r[r.index < DEV_END]; val = r[r.index >= V0]
    rng = np.random.default_rng(9); nb = len(r) // 7; A = r.values[:nb * 7].reshape(nb, 7); B = fb.values[:nb * 7].reshape(nb, 7); ds = []
    for i in range(2000):
        ix = rng.integers(0, nb, nb); a = A[ix].ravel(); b = B[ix].ravel(); ds.append(a.mean() / a.std() - b.mean() / b.std())
    ds = np.array(ds) * np.sqrt(365)
    out['stat_' + tid] = {'dsr_dev_allvar': dsr(dev, dp['N'], dp['var_sr']), 'dsr_dev_newvar': dsr(dev, dp['N'], v_new), 'dsr_full_newvar': dsr(r, dp['N'], v_new),
                          'psr_val_vs0': round(psr(val)[0], 3), 'full': mret(r), 'full_boot': block_boot_sharpe(r),
                          'full_diff_vs_F1b': [round(float(q), 2) for q in np.percentile(ds, [2.5, 50, 97.5])], 'p_le0': round(float((ds <= 0).mean()), 3),
                          'uw_full': underwater(r)}
    print(tid, out['stat_' + tid])
json.dump(out, open(f'{RES}/post_diag.json', 'w'), indent=1, default=float)
