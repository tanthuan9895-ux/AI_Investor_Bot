"""Round 5, Phases B and C: the single full-history run of every registered configuration, perturbation and benchmark,
with the frozen robustness checks and statuses (rules: r5_freeze.py, entry FREEZE-R5).
python research/r5_run.py            # writes results/r5/results.json and registry result entries"""
import json, os, sys, time
import numpy as np, pandas as pd
import registry, stats
import r5_core as C
from r5_freeze import LOOK

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results', 'r5')
UNIT = 380.0                                   # USDT per month in the illustration (10 million VND); a pure rescale
N_PERM = 500
STARTS = C.month_starts('2018-04-01', '2025-12-01')
R = lambda x, n=3: None if x is None or (isinstance(x, float) and not np.isfinite(x)) else round(float(x), n)


def rnd(d, n=3):
    return {k: (R(v, n) if isinstance(v, (float, np.floating)) else v) for k, v in d.items()}


def pair(P, cfg, a=C.START, b=C.END, **kw):
    s = C.simulate(P, cfg, a, b, **kw); p = C.simulate(P, C.plain(cfg), a, b, **{k: v for k, v in kw.items() if k in ('cost', 'payday')})
    return s, p


def excess_irr(P, cfg, a=C.START, b=C.END, **kw):
    s, p = pair(P, cfg, a, b, **kw)
    return 100 * (C.xirr(s['CF'], s['V'][-1]) - C.xirr(p['CF'], p['V'][-1]))


def bottoms(P):
    c = P['close']['BTCUSDT']; out = {}
    for y, a in (('2018', '2018-04-01'), ('2022', '2022-01-01'), ('2026', '2026-01-01')):
        seg = c[(c.index >= C.TS(a)) & (c.index < min(C.TS(f'{int(y) + 1}-01-01'), C.END))]; out[y] = seg.idxmin()
    return out


def at(res, day):
    i = int(np.searchsorted(res['days'], day)); i = min(i, len(res['days']) - 1); K = float(np.cumsum(res['CF'])[i])
    return {'day': str(res['days'][i].date()), 'contributed': K, 'value': float(res['V'][i]), 'reserve': float(res['cash'][i])}


def start_month_study(P, cfg):
    rows = []
    for s0 in STARTS:
        s, p = pair(P, cfg, s0, C.END); row = {'start': str(s0.date())}
        row['irr_s'] = 100 * C.xirr(s['CF'], s['V'][-1]); row['irr_p'] = 100 * C.xirr(p['CF'], p['V'][-1])
        Ks, Kp = np.cumsum(s['CF']), np.cumsum(p['CF']); f = int(np.flatnonzero(s['CF'])[0])
        row['minratio_s'] = float((s['V'][f:] / Ks[f:]).min()); row['minratio_p'] = float((p['V'][f:] / Kp[f:]).min())
        for h in (24, 48):
            e = s0 + pd.DateOffset(months=h)
            if e <= C.END:
                j = int(np.searchsorted(s['days'], e)) - 1; row[f'fv{h}'] = float(s['V'][j] / p['V'][j])
                row[f'mult{h}_s'] = float(s['V'][j] / Ks[j]); row[f'mult{h}_p'] = float(p['V'][j] / Kp[j])
        rows.append(row)
    d = pd.DataFrame(rows); ex = d.irr_s - d.irr_p; f48 = d.fv48.dropna(); f24 = d.fv24.dropna()
    return {'n_starts': len(d), 'irr_win_pct': 100 * float((ex > 0).mean()), 'irr_excess_median': float(ex.median()), 'irr_excess_p10': float(ex.quantile(0.1)),
            'irr_excess_min': float(ex.min()), 'irr_excess_max': float(ex.max()), 'worst_start': d.start[ex.idxmin()], 'best_start': d.start[ex.idxmax()],
            'minratio_win_pct': 100 * float((d.minratio_s > d.minratio_p).mean()), 'minratio_median_s': float(d.minratio_s.median()), 'minratio_median_p': float(d.minratio_p.median()),
            'minratio_worst_s': float(d.minratio_s.min()), 'minratio_worst_p': float(d.minratio_p.min()),
            'n48': len(f48), 'fv48_win_pct': 100 * float((f48 > 1).mean()), 'fv48_p10': float(f48.quantile(0.1)), 'fv48_median': float(f48.median()), 'fv48_min': float(f48.min()), 'fv48_max': float(f48.max()),
            'mult48_worst_s': float(d.mult48_s.min()), 'mult48_worst_p': float(d.mult48_p.min()),
            'n24': len(f24), 'fv24_win_pct': 100 * float((f24 > 1).mean()), 'fv24_p10': float(f24.quantile(0.1)), 'fv24_median': float(f24.median())}, d


def random_timing(P, cfg, fv):
    """Same actions in random months (permutation) and in shifted months (circular shift)."""
    dec = C.decision_index(P['days'], cfg['freq'], C.START, C.END); act = C.config_actions(P, cfg); n = len(dec)
    def run(order):
        a2 = {}
        for s, (m, q, sl) in act.items():
            m2, q2, s2 = m.copy(), q.copy(), sl.copy(); m2[dec], q2[dec], s2[dec] = m[dec][order], q[dec][order], sl[dec][order]; a2[s] = (m2, q2, s2)
        return float(C.simulate(P, cfg, actions=a2)['V'][-1])
    perm = np.array([run(np.random.default_rng(5000 + i).permutation(n)) for i in range(N_PERM)])
    circ = np.array([run(np.roll(np.arange(n), k)) for k in range(3, n - 2)])
    return {'perm_pctile': 100 * float((perm < fv).mean()), 'perm_mean_fv': float(perm.mean()), 'perm_p95_fv': float(np.percentile(perm, 95)),
            'circ_pctile': 100 * float((circ < fv).mean()), 'circ_n': len(circ), 'circ_mean_fv': float(circ.mean())}


def neutralise(P, cfg, irr_p):
    dec = C.decision_index(P['days'], cfg['freq'], C.START, C.END); ex = []
    for j in range(len(dec)):
        s = C.simulate(P, cfg, override={j: (1.0, 0.0, 0.0)}); ex.append(100 * C.xirr(s['CF'], s['V'][-1]) - irr_p)
    j = int(np.argmin(ex)); return {'min_excess_irr': float(ex[j]), 'most_valuable_decision': str(P['days'][dec[j]].date())}


def evaluate(P, cfg, btm, full=True):
    s, p = pair(P, cfg); ms = C.path_metrics(s['V'], s['CF'], s['days']); mp = C.path_metrics(p['V'], p['CF'], p['days'])
    r = {'strategy': rnd(ms), 'plain': rnd(mp), 'excess_irr': R(ms['irr_pct'] - mp['irr_pct']), 'fv_ratio': R(ms['final_value'] / mp['final_value'], 4),
         'd_minratio_pts': R(100 * (ms['min_value_to_contrib'] - mp['min_value_to_contrib']), 2), 'd_maxdd_pts': R(ms['maxdd_twr_pct'] - mp['maxdd_twr_pct'], 2),
         'final_reserve_share_pct': R(100 * s['cash'][-1] / s['V'][-1], 1), 'avg_reserve_share_pct': R(100 * float(np.mean(s['cash'][s['V'] > 0] / s['V'][s['V'] > 0])), 1)}
    if not full:
        return r, s, p
    r['epochs'] = {}; r['tiers'] = {}
    for grp, wins in (('epochs', C.EPOCHS), ('tiers', C.TIERS)):
        for name, (a, b) in wins.items():
            es, ep = pair(P, cfg, a, b); a_s = C.path_metrics(es['V'], es['CF'], es['days']); a_p = C.path_metrics(ep['V'], ep['CF'], ep['days'])
            keep = ('contributed', 'final_value', 'multiple', 'irr_pct', 'maxdd_twr_pct', 'min_value_to_contrib', 'underwater_share_pct')
            e = {'strategy': rnd({k: a_s[k] for k in keep}), 'plain': rnd({k: a_p[k] for k in keep}), 'fv_ratio': R(a_s['final_value'] / a_p['final_value'], 4),
                 'excess_irr': R(a_s['irr_pct'] - a_p['irr_pct']), 'd_minratio_pts': R(100 * (a_s['min_value_to_contrib'] - a_p['min_value_to_contrib']), 2)}
            if grp == 'epochs':
                y = {'E2': '2018', 'E3': '2022', 'E4': '2026'}[name[:2]]
                e['bottom'] = {'strategy': rnd(at(es, btm[y])), 'plain': rnd(at(ep, btm[y]))}
            r[grp][name] = e
    r['continuous_checkpoints'] = {}
    for lab, day in [(f'bottom {y}', d) for y, d in btm.items()] + [('end E2', C.TS('2020-04-30')), ('end E3', C.TS('2024-04-30')), ('end data', C.TS('2026-12-21'))]:
        r['continuous_checkpoints'][lab] = {'strategy': rnd(at(s, day)), 'plain': rnd(at(p, day))}
    sm, _ = start_month_study(P, cfg); r['start_months'] = rnd(sm)
    r['stress_excess_irr'] = R(excess_irr(P, cfg, cost=C.COST['stress'])); r['zero_cost_excess_irr'] = R(excess_irr(P, cfg, cost=0.0))
    r['payday15_excess_irr'] = R(excess_irr(P, cfg, payday=15)) if cfg['freq'] == 'M' else None
    r['random'] = rnd(random_timing(P, cfg, ms['final_value']), 2); r['neutralise'] = rnd(neutralise(P, cfg, mp['irr_pct']))
    rs, rp = C.twr(s['V'], s['CF']), C.twr(p['V'], p['CF']); pb = stats.paired_boot(rs, rp)
    r['twr'] = {'sharpe_s': R(stats.sharpe(rs)), 'sharpe_p': R(stats.sharpe(rp)), 'paired': pb}
    return r, s, p


def statuses(out):
    fam_ex = {}
    for cid, r in out['configs'].items():
        fam_ex.setdefault(C.CONFIGS[cid]['family'], []).append(r['excess_irr'] > 0)
    pert_ok = {f: sum(out['perturbations'][k]['excess_irr'] > 0 for k in C.PERTURB if C.PERTURB[k]['family'] == f) for f in C.REPRESENTATIVE}
    for cid, r in out['configs'].items():
        f = C.CONFIGS[cid]['family']; ep = list(r['epochs'].values()); sm = r['start_months']
        rules = {
         'A1': r['excess_irr'] >= 1.0 and r['fv_ratio'] > 1,
         'A2': (r['d_minratio_pts'] >= 3 or r['d_maxdd_pts'] >= 3) and r['d_minratio_pts'] >= -3 and r['d_maxdd_pts'] >= -3,
         'A3': all(e['fv_ratio'] >= 0.99 for e in ep) and sum(e['fv_ratio'] > 1 for e in ep) >= 2 and all(e['d_minratio_pts'] >= -3 for e in ep),
         'R1': sm['irr_win_pct'] >= 70 and sm['fv48_win_pct'] >= 65 and sm['fv48_p10'] >= 0.95,
         'R2': pert_ok[f] >= 3 and sum(fam_ex[f]) > len(fam_ex[f]) / 2,
         'R3': r['stress_excess_irr'] > 0 and (r['payday15_excess_irr'] is None or r['payday15_excess_irr'] > 0),
         'R4': r['random']['perm_pctile'] > 95 and r['random']['circ_pctile'] >= 90,
         'R5': r['neutralise']['min_excess_irr'] > 0}
        fail = r['excess_irr'] <= 0 or sm['irr_win_pct'] < 50 or sum(e['fv_ratio'] < 1 for e in ep) >= 2
        r['rules'] = {k: bool(v) for k, v in rules.items()}
        r['status'] = 'PASS' if all(rules.values()) else 'FAIL' if fail else 'INCONCLUSIVE'
    # leave one cycle out
    out['loco'] = {}
    for f in C.REPRESENTATIVE:
        ids = [c for c in C.CONFIGS if C.CONFIGS[c]['family'] == f and C.CONFIGS[c]['mix'] in ('BTC', 'BE')]; out['loco'][f] = {}
        for e in C.EPOCHS:
            best = max(ids, key=lambda c: sum(out['configs'][c]['epochs'][o]['excess_irr'] for o in C.EPOCHS if o != e))
            out['loco'][f][e] = {'selected': best, 'left_out_excess_irr': out['configs'][best]['epochs'][e]['excess_irr'], 'left_out_fv_ratio': out['configs'][best]['epochs'][e]['fv_ratio']}
    out['families'] = {}
    for f in C.REPRESENTATIVE:
        st = [out['configs'][c]['status'] for c in C.CONFIGS if C.CONFIGS[c]['family'] == f]; nfail = st.count('FAIL'); npass = st.count('PASS')
        loco_neg = sum(v['left_out_excess_irr'] < 0 for v in out['loco'][f].values())
        v = 'PASS' if npass and nfail < len(st) / 2 and loco_neg < 2 else 'FAIL' if not npass and nfail >= len(st) / 2 else 'INCONCLUSIVE'
        out['families'][f] = {'verdict': v, 'pass': npass, 'inconclusive': st.count('INCONCLUSIVE'), 'fail': nfail, 'perturbations_positive': pert_ok[f], 'loco_negative_epochs': loco_neg}


def v12_info(P, twr_series):
    """Information only: monthly-return correlation of the DCA pots with v12 (one engine run on the full history)."""
    try:
        import strategies
        from data import Data
        from engine import Market, simulate
        data = Data('H', look_id=LOOK); x = simulate(Market(data), [strategies.v12_sleeves(data)], scen='cons')
        v = x['daily']['ret']; v = v[(v.index >= C.START) & (v.index < C.END)]; vm = (1 + v).groupby(v.index.strftime('%Y-%m')).prod() - 1; out = {}
        for name, ser in twr_series.items():
            sm = (1 + ser).groupby(ser.index.strftime('%Y-%m')).prod() - 1; j = pd.concat([vm, sm], axis=1, keys=['v12', 'dca']).dropna()
            worst = j.sort_values('dca').head(12)
            out[name] = {'months': len(j), 'corr_monthly': R(j.corr().iloc[0, 1]), 'corr_daily': R(pd.concat([v, ser], axis=1).dropna().corr().iloc[0, 1]),
                         'v12_mean_ret_in_12_worst_dca_months_pct': R(100 * worst.v12.mean(), 2), 'dca_mean_ret_in_those_months_pct': R(100 * worst.dca.mean(), 2),
                         'both_negative_months_pct': R(100 * float(((j.v12 < 0) & (j.dca < 0)).mean()), 1)}
        return out
    except Exception as ex:                                              # information only; never blocks the run
        return {'error': repr(ex)}


def main():
    t0 = time.time(); os.makedirs(RES, exist_ok=True)
    assert registry.is_registered('FREEZE-R5') and all(registry.is_registered(c, 'config') for c in C.CONFIGS)
    P = C.load(LOOK); btm = bottoms(P)
    out = {'window': [str(C.START.date()), '2026-12-21'], 'unit_usdt': UNIT, 'bottoms': {k: str(v.date()) for k, v in btm.items()},
           'btc_close_at_bottoms': {k: float(P['close']['BTCUSDT'][v]) for k, v in btm.items()}, 'configs': {}, 'perturbations': {}, 'benchmarks': {}}
    series = {}; exc = {}
    for mix in C.MIX:
        for fq in ('M', 'W'):
            cfg = C._c('BENCH', 'plain', {}, mix, fq); p = C.simulate(P, cfg); l = C.lump_sum(P, cfg)
            b = {'plain': rnd(C.path_metrics(p['V'], p['CF'], p['days'])), 'lump_sum': rnd(C.path_metrics(l['V'], l['CF'], l['days'])), 'epochs': {}}
            for name, (a, e) in C.EPOCHS.items():
                ep = C.simulate(P, cfg, a, e); el = C.lump_sum(P, cfg, a, e)
                b['epochs'][name] = {'plain': rnd(C.path_metrics(ep['V'], ep['CF'], ep['days'])), 'lump_sum': rnd(C.path_metrics(el['V'], el['CF'], el['days']))}
            out['benchmarks'][f'{mix}-{fq}'] = b
            if fq == 'M':
                series[f'plain {mix}'] = pd.Series(C.twr(p['V'], p['CF']), index=p['days'])
    for cid, cfg in C.CONFIGS.items():
        r, s, p = evaluate(P, cfg, btm); out['configs'][cid] = r
        e = C.twr(s['V'], s['CF']) - C.twr(p['V'], p['CF']); exc[cid] = e
        series[cid] = pd.Series(C.twr(s['V'], s['CF']), index=s['days'])
        print(cid, r['excess_irr'], r['fv_ratio'], r['start_months']['irr_win_pct'], round(time.time() - t0), flush=True)
    for pid, cfg in C.PERTURB.items():
        r, s, p = evaluate(P, cfg, btm, full=False); out['perturbations'][pid] = r; exc[pid] = C.twr(s['V'], s['CF']) - C.twr(p['V'], p['CF'])
    # deflated Sharpe of the daily excess return over plain DCA, N = all trials to date
    N = registry.counters()['N_cumulative']; srs = {k: (v.mean() / v.std(ddof=1) if v.std() > 0 else 0.0) for k, v in exc.items()}; var = float(np.var(list(srs.values()), ddof=1))
    for cid in C.CONFIGS:
        d = stats.dsr(exc[cid], N, var) if exc[cid].std() > 0 else {'dsr': None}
        out['configs'][cid]['twr']['excess_sharpe_ann'] = R(srs[cid] * np.sqrt(365)); out['configs'][cid]['twr']['dsr'] = d
    statuses(out)
    # per-decision log and 380 USDT illustration paths of the family representatives and plain DCA
    for cid in list(C.REPRESENTATIVE.values()) + ['CMB-05']:
        log = []; C.simulate(P, C.CONFIGS[cid], log=log); pd.DataFrame(log).to_csv(os.path.join(RES, f'decisions_{cid}.csv'), index=False)
    out['zone_months'] = {}
    for cid in C.REPRESENTATIVE.values():
        dec = C.decision_index(P['days'], 'M', C.START, C.END); m = C.config_actions(P, C.CONFIGS[cid])['BTCUSDT'][0][dec]
        out['zone_months'][cid] = {str(k): int(v) for k, v in zip(*np.unique(m, return_counts=True))}
    out['v12'] = v12_info(P, {k: series[k] for k in ['plain BTC', 'plain BE'] + list(C.REPRESENTATIVE.values())})
    out['N_cumulative'] = N; out['runtime_s'] = round(time.time() - t0)
    json.dump(out, open(os.path.join(RES, 'results.json'), 'w'), indent=1, default=str)
    for cid, r in out['configs'].items():
        sm = r['start_months']
        registry.result(cid, round=5, tier='D+V+H', summary={'irr_pct': r['strategy']['irr_pct'], 'plain_irr_pct': r['plain']['irr_pct'], 'excess_irr': r['excess_irr'],
                        'fv_ratio': r['fv_ratio'], 'maxdd_pct': r['strategy']['maxdd_twr_pct'], 'plain_maxdd_pct': r['plain']['maxdd_twr_pct'],
                        'epoch_fv_ratio': [e['fv_ratio'] for e in r['epochs'].values()], 'start_irr_win_pct': sm['irr_win_pct'], 'fv48_win_pct': sm['fv48_win_pct'],
                        'perm_pctile': r['random']['perm_pctile'], 'rules': r['rules'], 'status': r['status']})
    for pid, r in out['perturbations'].items():
        registry.result(pid, round=5, tier='D+V+H', summary={'excess_irr': r['excess_irr'], 'fv_ratio': r['fv_ratio'], 'd_maxdd_pts': r['d_maxdd_pts']})
    registry.result(LOOK, round=5, tier='D+V+H', summary={'families': {f: v['verdict'] for f, v in out['families'].items()},
                    'status_counts': {s: sum(r['status'] == s for r in out['configs'].values()) for s in ('PASS', 'INCONCLUSIVE', 'FAIL')}})
    print(out['families'], out['v12'], out['runtime_s'])


if __name__ == '__main__':
    main()
