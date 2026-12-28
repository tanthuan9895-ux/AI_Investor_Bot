"""Round 4, Phase C: robustness on tier D and the frozen shortlist.   python research/r4_robust.py
Random-entry twins inside the same state mask, family-best selection by the frozen rule, sensitivity perturbations
(registered, counted in N, never selectable), PBO, deflated Sharpe, rule table. Writes the shortlist to the registry."""
import copy, json, os, time
import numpy as np, pandas as pd
import registry, stats
import r4_strategies as S, r4_common as C, r4_run
from data import Data, D_END
from engine import Market, simulate

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results', 'r4')
REPS = 300; PURGE = 30


def random_twin(sl, trades, mkt, rng, start):
    """Same number of entries per coin on random decision rows inside sl.meta['state'] (after `start`, perp listed, size defined),
    spaced by the family's typical holding time; stop rule, target, time exit, trailing, regime exit, sizing unchanged."""
    K, S_ = sl.ws.shape; es = np.zeros((K, S_), bool); gap = int(sl.meta.get('hold_bars', 5))
    k0 = int(np.searchsorted(sl.dec_times.values, np.datetime64(start.tz_convert(None))))
    hi = mkt.hidx.reindex(sl.dec_times).values
    for j, s in enumerate(mkt.syms):
        n = int(((trades.sym == s) & (trades.et >= start)).sum())
        if n == 0: continue
        ok = sl.meta['state'][:, j] & np.isfinite(sl.ws[:, j]) & (np.nan_to_num(sl.ws[:, j]) > 0) & np.isfinite(sl.s_stop_px[:, j])
        ok[:k0] = False
        for k in np.nonzero(ok)[0]:
            if not (np.isfinite(hi[k]) and mkt.short_ok[int(hi[k]), j]): ok[k] = False
        rows = np.nonzero(ok)[0]; chosen = []
        for k in rng.permutation(rows):
            if all(abs(int(k) - c) > gap for c in chosen):
                chosen.append(int(k))
                if len(chosen) == n: break
        es[chosen, j] = True
    r = copy.copy(sl); r.es = es
    return r


def baseline(mkt, sl, trades, start, pnl_sum, win_pct):
    ps = []; ws = []; ns = []
    for i in range(REPS):
        tw = random_twin(sl, trades, mkt, np.random.default_rng(4000 + i), start)
        t = simulate(mkt, [tw], scen='cons')['trades']; t = t[t.et >= start]
        ps.append(100 * float(t.pnl.sum())); ws.append(100 * float((t.pnl > 0).mean()) if len(t) else 0.0); ns.append(len(t))
    ps, ws = np.array(ps), np.array(ws)
    return {'reps': REPS, 'mean_trades': round(float(np.mean(ns)), 1), 'pnl_mean': round(float(ps.mean()), 2), 'pnl_p95': round(float(np.percentile(ps, 95)), 2),
            'pnl_max': round(float(ps.max()), 2), 'candidate_pnl': pnl_sum, 'pnl_percentile': round(100 * float((ps < pnl_sum).mean()), 1),
            'win_mean': round(float(ws.mean()), 1), 'win_p95': round(float(np.percentile(ws, 95)), 1), 'candidate_win': win_pct,
            'win_percentile': round(100 * float((ws < win_pct).mean()), 1)}


def r2_ok(r, fam):
    return all((r[k].get('net_pct') or 0) > 0 and (r[k].get('pf') or 0) >= 1.2 and (r[k].get('win_pct') or 0) >= 55.0
               for k in ['stress'] + [f'delay{d}h' for d in r4_run.delays(fam)])


def main():
    dev = json.load(open(os.path.join(RES, 'dev_results.json')))
    R = pd.read_csv(os.path.join(RES, 'dev_returns.csv'), index_col=0, parse_dates=True)
    data = Data('D'); mkt = Market(data); st = C.EVAL_START; nbd = dev['eval']['bear_days']
    cids = list(S.CONFIGS); fams = {}
    for c in cids: fams.setdefault(S.CONFIGS[c][0], []).append(c)
    out = {'families': {}, 'global': {}}
    # ---- family-best by the frozen rule
    best = {}
    for f, cs in fams.items():
        strict = [c for c in cs if all(dev[c]['rules'][k] for k in ('P1', 'P3', 'P4', 'P5'))]
        pool = strict or [c for c in cs if dev[c]['cons']['trades'] >= 20 and dev[c]['cons'].get('pnl_sum_pct', 0) > 0]
        b = max(pool, key=lambda c: (dev[c]['cons']['win_ci95'][0], dev[c]['cons']['pf'])) if pool else None
        best[f] = {'config': b, 'met_P1_P3_P4_P5': bool(strict), 'pool': pool}
    out['family_best'] = best
    # ---- random baseline for every family-best (+ RS-1 as reference)
    t0 = time.time()
    ref = S.rsf_sleeve(data, name='RS1'); x = simulate(mkt, [ref], scen='cons')
    out['RS1_random'] = baseline(mkt, ref, x['trades'], st, dev['RS1']['cons']['pnl_sum_pct'], dev['RS1']['cons']['win_pct'])
    print('RS1 random', out['RS1_random'], round(time.time() - t0), 's', flush=True)
    for f, b in best.items():
        cid = b['config']
        if cid is None:
            out['families'][f] = {'config': None}; continue
        sl = S.build(cid, data); x = simulate(mkt, [sl], scen='cons'); c = dev[cid]['cons']
        fo = {'config': cid, 'params': S.CONFIGS[cid][1], 'met_P1_P3_P4_P5': b['met_P1_P3_P4_P5'], 'profile': c, 'profile_rules': dev[cid]['rules']}
        fo['random'] = baseline(mkt, sl, x['trades'], st, c['pnl_sum_pct'], c['win_pct'])
        fo['R1'] = bool(fo['random']['pnl_percentile'] > 95.0); fo['R2'] = bool(r2_ok(dev[cid], f))
        fo['eligible'] = bool(b['met_P1_P3_P4_P5'] and fo['R1'] and fo['R2'])
        out['families'][f] = fo
        print(f, cid, 'random', fo['random'], 'R1', fo['R1'], 'R2', fo['R2'], 'eligible', fo['eligible'], round(time.time() - t0), 's', flush=True)
    # ---- shortlist (frozen rule): eligible first (by trade t), then fill with the highest Wilson lower bound
    have = [fo for fo in out['families'].values() if fo.get('config')]
    elig = sorted([fo for fo in have if fo['eligible']], key=lambda fo: -fo['profile']['trade_t'])[:2]
    rest = sorted([fo for fo in have if not fo['eligible']], key=lambda fo: -fo['profile']['win_ci95'][0])
    short = [fo['config'] for fo in elig] + [fo['config'] for fo in rest][:max(0, 2 - len(elig))]
    out['shortlist'] = short; out['shortlist_eligible'] = [fo['config'] for fo in elig]
    # ---- sensitivity perturbations for the shortlist (registered before they are run)
    base, base_long = r4_run.bases(mkt, data); n = int((base['daily'].index >= st).sum()); idx = stats.sb_indices(n, 10, 5000, 7)
    for cid in short:
        fam = S.CONFIGS[cid][0]; fo = out['families'][fam]; fo['sensitivity'] = {}
        for pid, (f_, kw) in S.perturbations(cid).items():
            registry.prereg('sensitivity', pid, round=4, family=fam, phase='C', spec={'base': cid, 'params': kw}, tier='D',
                            hypothesis='parameter-neighbourhood stability of a shortlisted configuration; never selectable')
            sl = S.FAMILIES[f_](data, name=cid, **kw); y = simulate(mkt, [sl], scen='cons')
            p = C.profile(y['trades'], y['daily'], st, D_END, nbd); fo['sensitivity'][pid] = {k: p.get(k) for k in r4_run.KEEP}
            registry.result(pid, round=4, tier='D', cost_scenario='cons', summary=fo['sensitivity'][pid])
        ok = sum((v.get('net_pct') or 0) > 0 and (v.get('pf') or 0) >= 1.2 for v in fo['sensitivity'].values())
        grid_pos = sum(dev[k]['cons'].get('pnl_sum_pct', 0) > 0 for k in fams[fam])
        c = fo['profile']; coins = c.get('by_coin_pct', {}); npos = sum(v > 0 for v in coins.values())
        d = dev[cid]
        fo['rules_R'] = {'R1': fo['R1'], 'R2': fo['R2'],
                         'R3': bool(ok >= 5 and grid_pos > len(fams[fam]) / 2),
                         'R4': bool((c.get('max_trade_share') or 1) <= 0.25 and (c.get('max_coin_share') or 1) <= 0.60 and npos >= (3 if len(coins) >= 4 else 2)),
                         'R5': bool(any(d[t]['paired']['d_sharpe'] > 0 and d[t]['d_maxdd'] >= -2.0 for t in ('addon', 'repl')))}
        fo['R3_detail'] = {'perturbations_ok': ok, 'of': len(fo['sensitivity']), 'family_grid_net_positive': grid_pos, 'family_grid': len(fams[fam])}
        print(cid, 'sensitivity', fo['sensitivity'], fo['rules_R'], flush=True)
    # ---- multiple-testing statistics with the final cumulative N
    N = registry.counters()['N_cumulative']; SA = R[cids].values
    sr_d = SA.mean(0) / (SA.std(0, ddof=1) + 1e-12); var_sr = float(sr_d.var(ddof=1))
    out['global'] = {'N_cumulative': N, 'var_trial_sharpe_ann': round(var_sr * 365, 4), 'expected_max_z_N': round(stats.expected_max_z(N), 2),
                     'pbo_all_configs': stats.pbo_cscv(SA, 6, PURGE), 'reality_check_vs_cash': stats.reality_check(SA),
                     'pbo_by_family': {f: stats.pbo_cscv(R[cs].values, 6, PURGE) for f, cs in fams.items()},
                     'grid_net_positive': {f: f"{sum(dev[k]['cons'].get('pnl_sum_pct', 0) > 0 for k in cs)}/{len(cs)}" for f, cs in fams.items()},
                     'configs_meeting_all_profile_rules': [c for c in cids if all(dev[c]['rules'].values())],
                     'configs_win_ge_60': [c for c in cids if dev[c]['cons'].get('win_pct', 0) >= 60.0]}
    for fo in have:
        r = R[fo['config']].values
        fo['dsr'] = stats.dsr(r, N, var_sr); fo['dsr_round2_sr0_2.03'] = round(float(stats.psr(r, 2.03 / np.sqrt(365))), 4)
        fo['psr_vs_zero'] = round(float(stats.psr(r, 0.0)), 4)
        ci, p0 = stats.boot_sharpe_ci(r); fo['sharpe_ci95'] = ci; fo['boot_p_sharpe_le_0'] = p0
    r = R['RS1'].values; out['RS1_dsr'] = {'dsr': stats.dsr(r, N, var_sr), 'dsr_round2_sr0_2.03': round(float(stats.psr(r, 2.03 / np.sqrt(365))), 4),
                                           'psr_vs_zero': round(float(stats.psr(r, 0.0)), 4)}
    print(json.dumps(out['global'], default=str)); print('SHORTLIST', short, 'eligible', out['shortlist_eligible'])
    json.dump(out, open(os.path.join(RES, 'robust_results.json'), 'w'), indent=1, default=str)
    registry.note('Round 4 Phase C complete (results/r4/robust_results.json). Frozen shortlist for the single validation run: ' + json.dumps(short)
                  + '; eligible by rule: ' + json.dumps(out['shortlist_eligible']) + '. Family-best: '
                  + json.dumps({f: {'config': fo.get('config'), 'R1': fo.get('R1'), 'R2': fo.get('R2'), 'eligible': fo.get('eligible')} for f, fo in out['families'].items()}),
                  id='R4-SHORTLIST', round=4, phase='C')


if __name__ == '__main__':
    main()
