"""Round 8, Phases B-D: the single full-history run (VL-R8-FULL) of the 28 registered configurations, the 12
perturbations and the benchmarks (do nothing, frozen v12, RS-1 short book).
nice -n 19 python research/r8_run.py        writes research/results/r8/"""
import json, os, sys, time
import numpy as np
import pandas as pd
import registry, stats, strategies
import r8_core as C
from r8_freeze import LOOK
from data import Data, TS, SYMS, D_END, V_END, H_END
from engine import Market, simulate

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'results', 'r8')
WIN = {'FULL': (C.EVAL_START, H_END), 'D': (C.EVAL_START, D_END), 'V': (D_END, V_END), 'H': (V_END, H_END), 'BEAR22': C.BEAR_2022}
PURGE = 30


def run_one(d, mkt, fam, kw, scen='cons', delay=0, name='x', mark_hi=None):
    if fam == 'CAR':
        kw = dict(kw); band = kw.pop('band', C.BAND)
        r = C.carry_sim(mkt, C.carry_signal(d, **kw), kw['coins'], scen=scen, band=band, delay_hours=delay, start=C.EVAL_START, mark_hi=mark_hi)
        r['trades'] = r['trades'].assign(reason='sig')
        return r
    r = simulate(mkt, [C.FAMILIES[fam](d, name=name, **kw)], scen=scen, delay_hours=delay, start=C.EVAL_START)
    r['daily'] = C.with_active(r['daily'])
    return r


def extras(D, start, end):
    """Descriptive only (not part of the frozen rules): winning streak, share of positive weeks / months."""
    d = D[(D.index >= start) & (D.index < end)]; best = cur = 0
    for x, a in zip(d['ret'].values, d['active'].values):
        if not a or x == 0: continue
        cur = cur + 1 if x > 0 else 0; best = max(best, cur)
    o = {'longest_winning_streak_days': int(best)}
    for f, nm in (('W', 'week'), ('M', 'month')):
        g = (1 + d['ret']).groupby(d.index.tz_localize(None).to_period(f)).prod() - 1
        a = d['active'].groupby(d.index.tz_localize(None).to_period(f)).sum(); g = g[a > 0]
        o[f'pos_{nm}_share_pct'] = round(100 * float((g > 0).mean()), 1) if len(g) else 0.0; o[f'{nm}s'] = int(len(g))
    by = (1 + d['ret']).groupby(d.index.year).prod() - 1
    o['by_year_net_pct'] = {int(k): round(100 * float(v), 2) for k, v in by.items()}
    o['by_year_pos_share_pct'] = {int(k): round(100 * float((x['ret'][x['active']] > 0).mean()), 1) for k, x in d.groupby(d.index.year) if x['active'].any()}
    allpos = d.groupby(d.index.tz_localize(None).to_period('M')).apply(lambda x: bool(x['active'].sum() >= 20 and (x['ret'][x['active']] > 0).all()))
    o['months_with_every_active_day_positive'] = int(allpos.sum())
    return o


def profiles(r, scope, bear):
    D = r['daily']; T = r['trades']; p = {}
    for w, (a, b) in WIN.items():
        p[w] = C.day_profile(D, a, b, scope_days=scope); p[w].update(extras(D, a, b)); p[w]['trades'] = C.trade_profile(T, a, b)
    p['BEAR_DAYS'] = C.day_profile(D, *WIN['FULL'], mask=bear)
    p['NONBEAR_DAYS'] = C.day_profile(D, *WIN['FULL'], mask=~bear)
    rd = D[(D.index >= WIN['D'][0]) & (D.index < WIN['D'][1])]['ret'].values
    if p['D'].get('active_days', 0) > 0 and rd.std() > 0:
        ci, p0 = stats.boot_sharpe_ci(rd); p['D']['sharpe_ci95'] = ci; p['D']['boot_p_sharpe_le_0'] = p0
    return p


def funding_table(d, bear):
    rows = []
    for s in SYMS:
        f = d.funding(s); f = f[f.funding_time >= C.EVAL_START]
        day = pd.DatetimeIndex(f.funding_time).floor('D'); isbear = bear.reindex(day).fillna(False).values.astype(bool)
        sel = {**{w: ((f.funding_time >= a) & (f.funding_time < b)).values for w, (a, b) in WIN.items()}, 'BEAR_DAYS': isbear, 'NONBEAR_DAYS': ~isbear}
        for w, m in sel.items():
            x = f[m]
            if not len(x): continue
            dd = x.groupby(pd.DatetimeIndex(x.funding_time).floor('D')).funding_rate.sum(); mo = x.groupby(pd.DatetimeIndex(x.funding_time).tz_localize(None).to_period('M')).funding_rate.sum()
            rows.append({'coin': s[:3], 'window': w, 'events': int(len(x)), 'days': int(len(dd)), 'neg_event_share_pct': round(100 * float((x.funding_rate < 0).mean()), 1),
                         'neg_day_share_pct': round(100 * float((dd < 0).mean()), 1), 'pos_day_share_pct': round(100 * float((dd > 0).mean()), 1),
                         'mean_ann_pct': round(100 * float(dd.mean()) * 365, 2), 'median_day_bps': round(1e4 * float(dd.median()), 3),
                         'worst_day_bps': round(1e4 * float(dd.min()), 2), 'worst_month_pct': round(100 * float(mo.min()), 3),
                         'neg_month_share_pct': round(100 * float((mo < 0).mean()), 1)})
    return rows


def main():
    assert registry.is_registered('FREEZE-R8') and all(registry.is_registered(c, 'config') for c in C.CONFIGS) and registry.is_registered(LOOK, 'validation_look')
    os.makedirs(OUT, exist_ok=True); t0 = time.time()
    d = Data('H', look_id=LOOK); mkt = Market(d); assert d.end == H_END
    MH = C.mark_high(d, mkt)
    bear = C.bear_by_day(d); alld = pd.Series(True, index=bear.index)
    scope = {'all': alld, 'bear': bear}
    out = {'look': LOOK, 'manifest': d.manifest_hash, 'windows': {k: [str(a)[:10], str(b)[:10]] for k, (a, b) in WIN.items()},
           'bear_days': {w: int(bear[(bear.index >= a) & (bear.index < b)].sum()) for w, (a, b) in WIN.items()},
           'days': {w: int(((bear.index >= a) & (bear.index < b)).sum()) for w, (a, b) in WIN.items()},
           'funding': funding_table(d, bear), 'configs': {}, 'sensitivity': {}, 'benchmarks': {}}
    RET = {}
    # ---- benchmarks
    for nm, sl in (('v12', strategies.v12_sleeves(d)), ('RS1', strategies.v12_sleeves(d, long_book=False))):
        r = simulate(mkt, [sl], scen='cons', start=C.EVAL_START); r['daily'] = C.with_active(r['daily'])
        out['benchmarks'][nm] = profiles(r, bear if nm == 'RS1' else alld, bear); RET[nm] = r['daily']['ret']
        print(nm, {k: out['benchmarks'][nm]['FULL'].get(k) for k in ('pos_share_pct', 'net_pct', 'maxdd_pct')}, flush=True)
    # ---- registered configurations
    for cid, (fam, kw) in C.CONFIGS.items():
        sc = scope['all'] if (fam == 'CAR' or kw.get('cond') == 'none') else scope['bear']
        r = run_one(d, mkt, fam, kw, name=cid, mark_hi=MH); p = profiles(r, sc, bear); RET[cid] = r['daily']['ret']
        rob = {}
        for nm, a in (('normal', dict(scen='normal')), ('stress', dict(scen='stress')), ('delay1h', dict(delay=1))):
            x = run_one(d, mkt, fam, kw, name=cid, mark_hi=MH, **a)
            rob[nm] = {w: {k: v for k, v in C.day_profile(x['daily'], *WIN[w], scope_days=sc).items()
                           if k in ('pos_share_pct', 'net_pct', 'ann_pct', 'maxdd_pct', 'worst_day_pct', 'day_pf', 'avg_day_bps')} for w in ('D', 'FULL', 'H')}
        rules, status = C.eval_rules(p['D'], p['BEAR22'], {k: rob[k]['D'] for k in ('stress', 'delay1h')}, p['V'], p['H'])
        out['configs'][cid] = {'family': fam, 'params': kw, 'profiles': p, 'robust': rob, 'rules': rules, 'status': status, 'info': r['info']}
        print(cid, status, {k: p['D'].get(k) for k in ('active_share_of_scope_pct', 'pos_share_pct', 'net_pct', 'ann_pct', 'worst_day_pct', 'maxdd_pct', 'losing_streak_days')},
              ''.join('Y' if v else '-' for v in rules.values()), f'{time.time() - t0:.0f}s', flush=True)
    # ---- sensitivity perturbations (reference configurations only; never selectable)
    for pid, (fam, kw) in C.PERTURB.items():
        r = run_one(d, mkt, fam, kw, name=pid, mark_hi=MH); sc = scope['all'] if fam == 'CAR' else scope['bear']
        p = C.day_profile(r['daily'], *WIN['D'], scope_days=sc); pf = C.day_profile(r['daily'], *WIN['FULL'], scope_days=sc)
        keep = ('active_days', 'pos_share_pct', 'net_pct', 'ann_pct', 'day_pf', 'worst_day_pct', 'maxdd_pct', 'losing_streak_days')
        out['sensitivity'][pid] = {'family': fam, 'params': kw, 'D': {k: p.get(k) for k in keep}, 'FULL': {k: pf.get(k) for k in keep}}
        print(pid, out['sensitivity'][pid]['D'], flush=True)
    out['R3'] = {}
    for fam, ref in C.REFERENCE.items():
        base = out['configs'][ref]['profiles']['D']; ps = [v['D'] for k, v in out['sensitivity'].items() if k.startswith(ref + '~')]
        ok = sum((x.get('net_pct') or 0) > 0 and abs((x.get('pos_share_pct') or 0) - base.get('pos_share_pct', 0)) <= 5.0 for x in ps)
        out['R3'][ref] = {'ok': int(ok), 'of': len(ps), 'robust': bool(ok >= 3)}
    # ---- multiple testing (tier D daily returns of the 28 configurations)
    cids = list(C.CONFIGS); a, b = WIN['D']
    R = pd.DataFrame(RET); RD = R[(R.index >= a) & (R.index < b)].fillna(0.0); SA = RD[cids].values
    sd = SA.std(0, ddof=1); srd = np.where(sd > 0, SA.mean(0) / np.where(sd > 0, sd, 1), 0.0); var_sr = float(np.var(srd, ddof=1))
    N = registry.counters()['N_cumulative']
    tp = [stats.nw_tstat(SA[:, k], 10)[0] for k in range(len(cids))]; pv = [stats.pval_one_sided(t) for t in tp]; hol = stats.holm(pv)
    fams = {f: [c for c in cids if C.CONFIGS[c][0] == f] for f in C.REFERENCE}
    out['global'] = {'N_cumulative': N, 'var_trial_sharpe_ann': round(var_sr * 365, 4), 'expected_max_z_N': round(stats.expected_max_z(N), 2),
                     'reality_check_vs_cash': stats.reality_check(SA), 'pbo_all_configs': stats.pbo_cscv(SA, 6, PURGE),
                     'pbo_by_family': {f: stats.pbo_cscv(RD[cs].values, 6, PURGE) for f, cs in fams.items()}}
    for k, cid in enumerate(cids):
        c = out['configs'][cid]; r = SA[:, k]
        c['evidence'] = {'nw_t': round(float(tp[k]), 2), 'p_one_sided': float(pv[k]), 'p_holm': float(hol[k]), 'p_bonferroni_N': float(min(1.0, pv[k] * N)),
                         'psr_vs_sr0_2.03': round(float(stats.psr(r, 2.03 / np.sqrt(365))), 4) if r.std() > 0 else None,
                         'dsr': stats.dsr(r, N, var_sr) if r.std() > 0 else None, 'psr_vs_zero': round(float(stats.psr(r, 0.0)), 4) if r.std() > 0 else None}
    for nm in ('v12', 'RS1'):
        r = RD[nm].values; out['benchmarks'][nm]['evidence'] = {'nw_t': round(float(stats.nw_tstat(r, 10)[0]), 2), 'dsr': stats.dsr(r, N, var_sr)}
    # ---- family verdicts
    order = {'PASS': 2, 'INCONCLUSIVE': 1, 'FAIL': 0}; out['families'] = {}
    for f, cs in fams.items():
        best_status = max((out['configs'][c]['status'] for c in cs), key=order.get)
        cand = [c for c in cs if out['configs'][c]['status'] == best_status]
        best = max(cand, key=lambda c: out['configs'][c]['profiles']['D'].get('pos_share_pct', 0.0))
        out['families'][f] = {'verdict': best_status, 'best_config': best, 'reference': C.REFERENCE[f],
                              'status_counts': {s: sum(out['configs'][c]['status'] == s for c in cs) for s in order},
                              'every_day_positive': [c for c in cs if out['configs'][c]['rules']['E0_every_day']],
                              'max_pos_share_D_pct': max(out['configs'][c]['profiles']['D'].get('pos_share_pct', 0.0) for c in cs),
                              'max_pos_share_FULL_pct': max(out['configs'][c]['profiles']['FULL'].get('pos_share_pct', 0.0) for c in cs)}
    out['answer'] = {'configs_with_every_active_day_positive': [c for c in cids if out['configs'][c]['rules']['E0_every_day']],
                     'configs_pass': [c for c in cids if out['configs'][c]['status'] == 'PASS'],
                     'max_pos_share_FULL': max(((out['configs'][c]['profiles']['FULL'].get('pos_share_pct', 0.0), c) for c in cids)),
                     'max_months_all_positive': max(((out['configs'][c]['profiles']['FULL'].get('months_with_every_active_day_positive', 0), c) for c in cids))}
    # ---- files
    json.dump(out, open(os.path.join(OUT, 'summary.json'), 'w'), indent=1, default=str)
    Rf = R[(R.index >= WIN['FULL'][0]) & (R.index < WIN['FULL'][1])].fillna(0.0).round(7); Rf.index.name = 'day'
    Rf.index = Rf.index.strftime('%Y-%m-%d'); Rf.to_csv(os.path.join(OUT, 'daily_returns.csv'))
    rows = []
    for cid in cids:
        c = out['configs'][cid]
        for w in ('D', 'V', 'H', 'FULL', 'BEAR22', 'BEAR_DAYS'):
            p = c['profiles'][w]
            rows.append({'config': cid, 'family': c['family'], 'window': w, 'status': c['status'],
                         **{k: p.get(k) for k in ('days', 'active_days', 'active_share_of_scope_pct', 'pos_share_pct', 'avg_day_bps', 'avg_active_day_bps', 'ann_pct', 'net_pct',
                                                  'day_pf', 'worst_day_pct', 'worst_week_pct', 'worst_month_pct', 'maxdd_pct', 'losing_streak_days',
                                                  'worst_day_in_avg_win_days', 'fund_neg_day_share_pct', 'funding_pct', 'cost_pct')},
                         'trades': (p.get('trades') or {}).get('trades'), 'trade_win_pct': (p.get('trades') or {}).get('win_pct'), 'trade_pf': (p.get('trades') or {}).get('pf')})
    pd.DataFrame(rows).to_csv(os.path.join(OUT, 'config_table.csv'), index=False)
    pd.DataFrame(out['funding']).to_csv(os.path.join(OUT, 'funding_stats.csv'), index=False)
    # ---- registry
    for cid in cids:
        c = out['configs'][cid]; p = c['profiles']['D']
        registry.result(cid, round=8, tier='D+V+H', cost_scenario='cons', data_manifest_hash=d.manifest_hash,
                        summary={**{k: p.get(k) for k in ('active_share_of_scope_pct', 'pos_share_pct', 'pos_share_ci95', 'net_pct', 'ann_pct', 'day_pf', 'worst_day_pct',
                                                           'worst_month_pct', 'maxdd_pct', 'losing_streak_days')},
                                 'V_pos_share_pct': c['profiles']['V'].get('pos_share_pct'), 'V_net_pct': c['profiles']['V'].get('net_pct'),
                                 'H_pos_share_pct': c['profiles']['H'].get('pos_share_pct'), 'H_net_pct': c['profiles']['H'].get('net_pct'),
                                 'rules': c['rules'], 'status': c['status'], 'dsr': (c['evidence']['dsr'] or {}).get('dsr'), 'p_holm': round(c['evidence']['p_holm'], 4)})
    for pid, v in out['sensitivity'].items():
        registry.result(pid, round=8, tier='D+V+H', cost_scenario='cons', summary=v['D'])
    registry.result(LOOK, round=8, tier='D+V+H', data_manifest_hash=d.manifest_hash,
                    summary={'families': {f: v['verdict'] for f, v in out['families'].items()}, 'pass': out['answer']['configs_pass'],
                             'every_day_positive': out['answer']['configs_with_every_active_day_positive'], 'N_cumulative': N})
    print(json.dumps(out['families'], indent=1)); print(json.dumps(out['answer'])); print(json.dumps(out['global'], default=str)); print(f'{time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
