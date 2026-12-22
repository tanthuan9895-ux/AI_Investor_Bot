"""Validation looks (2023-01-01..2026-12-21) for the frozen shortlist + full-period tables. Run ONCE."""
import json
from lib import *; from fam import *; from detectors import *
P = Panel(FULL_END); V0 = TS('2023-01-01'); out = {}
SPEC = {'F1b-01': dict(det_l='NONE', lmod='L0'),
        'CSc-R02-L3+S4-50-T': dict(det_l='R02', lmod='L3', det_s='R02', smod='S4-50-T'),
        'CSa-F1b+S4-50-T': dict(det_l='NONE', lmod='L0', det_s='R02', smod='S4-50-T'),
        'RD-R03-PL': dict(det_l='R03', lmod='L1'),
        'LM-R02-L3': dict(det_l='R02', lmod='L3'),
        'LM-R02-L5': dict(det_l='R02', lmod='L5')}
dp = json.load(open(f'{RES}/dsr_params.json'))
lab, turns = hindsight(P)
print('hindsight turns (full data):', [(str(P.days[i].date()), r) for i, r in turns], 'last label day', str(P.days[np.flatnonzero(lab != 0)[-1]].date()))
st02 = detector(P, 'R02')[:, 0]
ew = bh_ew(P, V0, FULL_END); print('EW val', mret(ew), years(ew)); ewf = bh_ew(P, T0, FULL_END)
out['EW'] = {'val': {**mret(ew), 'years': years(ew)}, 'full_years': years(ewf)}
base = None
for tid, spec in SPEC.items():
    o = {}
    for sc in ('cons', 'norm', 'stress'):
        kw = build(P, **spec); D, ep, nliq = sim(P, scen=sc, **kw)
        o[sc] = summarize(D, ep, V0, FULL_END); o[sc]['nliq'] = nliq
        if sc == 'cons':
            D.to_csv(f'{RES}/full_{tid}.csv'); ep.to_csv(f'{RES}/full_ep_{tid}.csv', index=False)
            r = D['ret']; v = r[r.index >= V0]
            o['full_years'] = years(r); o['full'] = mret(r)
            o['boot_ci_val'] = block_boot_sharpe(v); o['psr0_val'] = round(psr(v)[0], 3)
            o['underwater_val'] = underwater(v)
            # per-regime (R02 state at previous close) contribution of each book, validation
            prev = np.concatenate([[0], st02[:-1]]); m = (D.index >= V0)
            o['regime_pnl_val'] = {nm: {'L': round(100 * float(D['pl'][m & (prev == s)].sum()), 1), 'S': round(100 * float(D['ps'][m & (prev == s)].sum()), 1),
                                        'days': int((m & (prev == s)).sum())} for nm, s in (('bull', 1), ('bear', -1))}
            sy = D['ps'].groupby(D.index.year).sum(); o['short_by_year'] = {int(k): round(100 * float(x), 1) for k, x in sy.items()}
            ly = D['pl'].groupby(D.index.year).sum(); o['long_by_year'] = {int(k): round(100 * float(x), 1) for k, x in ly.items()}
            e = ep[ep.dir < 0].copy()
            if len(e):
                e['y'] = pd.to_datetime(e.et).dt.year
                o['short_by_sym_val'] = {s: round(100 * float(x), 2) for s, x in e[e.et >= V0].groupby('sym').pnl.sum().items()}
                o['short_trades_by_year'] = {int(k): [int(len(g)), round(100 * float(g.pnl.sum()), 1), round(100 * float((g.pnl > 0).mean()), 0)] for k, g in e.groupby('y')}
                o['short_reasons_val'] = e[e.et >= V0].reason.value_counts().to_dict()
            if base is None: base = v
            else:
                rng = np.random.default_rng(5); nb = len(v) // 7; A = v.values[:nb * 7].reshape(nb, 7); B = base.values[:nb * 7].reshape(nb, 7); ds = []
                for i in range(2000):
                    ix = rng.integers(0, nb, nb); a = A[ix].ravel(); b = B[ix].ravel(); ds.append(a.mean() / a.std() * np.sqrt(365) - b.mean() / b.std() * np.sqrt(365))
                o['sharpe_diff_vs_F1b_val'] = [round(float(q), 2) for q in np.percentile(ds, [2.5, 50, 97.5])] + [round(float((np.array(ds) <= 0).mean()), 3)]
    out[tid] = o; c = o['cons']
    print(f"\n{tid}\n VAL cons: net={c['net']} cagr={c['cagr']} dd={c['dd']} sh={c['sh']} pf={c.get('pf')} n={c['n']}(S{c['nS']}) years={c['years']} sym={c['sym']}"
          f"\n  L={c['L_sum']}/{c['L_sh']} S={c['S_sum']}/{c['S_sh']} fund={c['fund_sum']} expoL={c['expoL']} expoS={c['expoS']} to={c['turnover_yr']} nliq={c['nliq']}"
          f"\n  norm: net={o['norm']['net']} sh={o['norm']['sh']} dd={o['norm']['dd']} | stress: net={o['stress']['net']} sh={o['stress']['sh']} dd={o['stress']['dd']}"
          f"\n  full years={o['full_years']} full={o['full']}\n  boot={o['boot_ci_val']} psr0={o['psr0_val']} uw={o['underwater_val']} regime={o['regime_pnl_val']}"
          f"\n  short_by_year={o.get('short_by_year')} trades={o.get('short_trades_by_year')} sym={o.get('short_by_sym_val')} reasons={o.get('short_reasons_val')} diff={o.get('sharpe_diff_vs_F1b_val')}")
json.dump(out, open(f'{RES}/validation.json', 'w'), indent=1, default=float)
