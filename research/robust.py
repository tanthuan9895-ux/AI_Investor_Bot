"""Phase 7: robustness and overfitting checks on tier D for the family-best configurations.   python research/robust.py"""
import copy, json, os, sys, time
import numpy as np, pandas as pd
import registry, stats, strategies
from data import Data, TS, D_END
from engine import Market, simulate, Sleeve
from run_dev import WINDOW

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results')
PURGE = 30
REPS = 300


def random_signal_sleeve(sl, trades, rng, start, valid_extra=None):
    """Random-entry twin of a signal-mode long sleeve: same number of entries per coin, same holding times (in bars),
    random non-overlapping placement; sizing, stops and costs unchanged."""
    K, S = sl.wl.shape; el = np.zeros((K, S), bool)
    k_start = int(np.searchsorted(sl.dec_times.values, np.datetime64(start.tz_convert(None))))
    syms = strategies.SYMS
    for j, s in enumerate(syms):
        t = trades[(trades.sym == s) & (trades.et >= start)]
        if not len(t): continue
        holds = np.maximum(1, np.round(t.hours.values / 24.0)).astype(int); rng.shuffle(holds)
        ok = np.isfinite(sl.wl[:, j]) & (sl.wl[:, j] > 0); ok[:k_start] = False
        if valid_extra is not None: ok &= valid_extra[:, j]
        rows = np.nonzero(ok)[0]; n = len(holds); free = len(rows) - holds.sum() - n
        if free < 0:
            holds = holds[:max(1, n // 2)]; n = len(holds); free = len(rows) - holds.sum() - n
        cuts = np.sort(rng.integers(0, free + 1, n)); gaps = np.diff(np.concatenate([[0], cuts]))
        pos = 0
        for g, h in zip(gaps, holds):
            pos += g; el[rows[pos:pos + h], j] = True; pos += h + 1
    r = copy.copy(sl); r.el = el; r.xl = ~el; r.l_maxbars = None; r.name = sl.name
    return r


def random_weight_sleeve(sl, rng, pc_ok):
    """Random twin of the cross-sectional sleeve: at each rebalance the long / short slots are assigned to random eligible
    coins; the assignment is kept with the empirical probability that the real assignment did not change."""
    wl, ws = sl.wl.copy(), sl.ws.copy(); rows = np.nonzero(np.isfinite(sl.wl).any(axis=1))[0]
    sig = [tuple(np.nan_to_num(sl.wl[t]).round(6)) + tuple(np.nan_to_num(sl.ws[t]).round(6)) for t in rows]
    p_keep = float(np.mean([a == b for a, b in zip(sig[1:], sig[:-1])])) if len(sig) > 1 else 0.0
    prev = None
    for t in rows:
        el = np.nonzero(pc_ok[t])[0]; a, b = np.nan_to_num(sl.wl[t]), np.nan_to_num(sl.ws[t])
        if a.sum() + b.sum() == 0 or len(el) < 2:
            prev = None; continue
        if prev is not None and rng.random() < p_keep and set(prev.keys()) <= set(el.tolist()) and len(prev) == len(el):
            perm = prev
        else:
            sh = rng.permutation(el); perm = dict(zip(el.tolist(), sh.tolist()))
        nl, ns = np.zeros_like(a), np.zeros_like(b)
        for src, dst in perm.items():
            nl[dst] = a[src] if src in perm else 0; ns[dst] = b[src]
        # weights sitting on non-eligible coins (should not happen) stay where they were
        wl[t], ws[t] = nl, ns; prev = perm
    r = copy.copy(sl); r.wl, r.ws = wl, ws
    return r


def main():
    data = Data('D'); mkt = Market(data); dev = json.load(open(os.path.join(RES, 'dev_results.json')))
    R = pd.read_csv(os.path.join(RES, 'dev_returns.csv'), index_col=0, parse_dates=True)
    cids = list(strategies.CONFIGS); fams = {}
    for c in cids: fams.setdefault(strategies.CONFIGS[c][0], []).append(c)
    out = {'families': {}, 'global': {}}
    v12 = strategies.v12_sleeves(data); base = simulate(mkt, [v12], scen='cons'); rb = base['daily']['ret'].values; sh_b = stats.sharpe(rb)
    # ---- family-best = highest stand-alone CONS Sharpe among configs meeting rule 2 (>= 100 trades)
    best = {}
    for f, cs in fams.items():
        el = [c for c in cs if dev[c]['cons'].get('trades', 0) >= 100]
        best[f] = max(el, key=lambda c: dev[c]['cons']['sharpe']) if el else None
    out['family_best'] = best
    # ---- global multiple-testing statistics
    SA = R[cids].values; AD = R[['A_' + c for c in cids]].values
    out['global']['reality_check_standalone_vs_cash'] = stats.reality_check(SA)
    out['global']['reality_check_addon_vs_v12'] = stats.reality_check(AD, bench=R['v12'].values)
    sr_d = SA.mean(0) / SA.std(0, ddof=1); var_sr = float(sr_d.var(ddof=1))
    out['global']['var_trial_sharpe_ann'] = round(var_sr * 365, 4); out['global']['N_cumulative'] = registry.counters()['N_cumulative']
    out['global']['expected_max_z_N'] = round(stats.expected_max_z(out['global']['N_cumulative']), 2)
    out['global']['pbo_all_configs'] = stats.pbo_cscv(SA, 6, PURGE)
    d24 = np.array([dev[c]['delay24h']['net_pct'] - dev[c]['cons']['net_pct'] for c in cids]); d1 = np.array([dev[c]['delay1h']['net_pct'] - dev[c]['cons']['net_pct'] for c in cids])
    out['global']['shift_test'] = {'configs': len(cids), 'improved_by_24h_delay': int((d24 > 0).sum()), 'median_change_24h_pct_pts': round(float(np.median(d24)), 1),
                                   'improved_by_1h_delay': int((d1 > 0).sum()), 'median_change_1h_pct_pts': round(float(np.median(d1)), 1)}
    pc = data.panel('perp', '1d', 'close'); C = data.panel('spot', '1d', 'close'); pc_ok = (pc.reindex(C.index).notna() & (C.notna().rolling(30).sum() >= 30)).values
    bt = C['BTCUSDT']; bull = np.repeat((bt > bt.rolling(100).mean()).values[:, None], C.shape[1], axis=1)
    pvals = {}
    for f, cid in best.items():
        if cid is None: continue
        t0 = time.time(); st = TS(WINDOW[f]); sl = strategies.build(cid, data); m = dev[cid]; c = m['cons']
        x = simulate(mkt, [sl], scen='cons'); d = x['daily'][x['daily'].index >= st]; r = d['ret'].values
        fo = {'config': cid, 'params': strategies.CONFIGS[cid][1], 'standalone': {k: c.get(k) for k in ('net_pct', 'cagr_pct', 'sharpe', 't', 'maxdd_pct', 'trades', 'pf', 'expectancy_pct_eq', 'win_pct', 'pos_years', 'years', 'sym_pct', 'time_in_mkt', 'turnover_yr', 'cost_pct_yr', 'max_trade_share', 'max_month_share', 'trade_t', 'long_pct', 'short_pct', 'funding_pct', 'underwater_days', 'exit_reasons')}}
        ci, p0 = stats.boot_sharpe_ci(r); fo['standalone']['sharpe_ci95'] = ci; fo['standalone']['boot_p_sharpe_le_0'] = p0
        fo['standalone']['dsr'] = stats.dsr(r, out['global']['N_cumulative'], var_sr)
        fo['standalone']['dsr_round2_sr0_2.03'] = round(float(stats.psr(r, 2.03 / np.sqrt(365))), 4)
        fo['costs'] = {s: {k: m[s][k] for k in ('net_pct', 'sharpe', 'maxdd_pct')} for s in ('zero', 'normal', 'cons', 'stress')}
        fo['delay'] = {'+1h': m['delay1h'], '+24h': m['delay24h']}
        fo['addon'] = m['addon']; ra = R['A_' + cid].values
        fo['addon']['dsr_combined'] = stats.dsr(ra, out['global']['N_cumulative'], var_sr)
        fo['addon']['paired_logret'] = stats.paired_boot(ra, rb)
        pvals[cid] = m['addon']['paired']['p_no_gain']
        # grid: neighbours and PBO
        G = R[fams[f]][R.index >= st].values
        fo['grid'] = {'configs': len(fams[f]), 'net_positive': int(sum(dev[k]['cons']['net_pct'] > 0 for k in fams[f])),
                      'stress_net_positive': int(sum(dev[k]['stress']['net_pct'] > 0 for k in fams[f])),
                      'sharpe_min_med_max': [round(float(q), 2) for q in np.percentile([dev[k]['cons']['sharpe'] for k in fams[f]], [0, 50, 100])],
                      'addon_dsharpe_positive': int(sum(dev[k]['addon']['paired']['d_sharpe'] > 0 for k in fams[f])), 'pbo': stats.pbo_cscv(G, 6, PURGE)}
        # random-entry baseline, stand-alone and as add-on
        rs = []; rn = []; ra_ = []
        for i in range(REPS):
            rng = np.random.default_rng(1000 + i)
            tw = random_weight_sleeve(sl, rng, pc_ok) if sl.mode == 'weight' else random_signal_sleeve(sl, x['trades'], rng, st)
            y = simulate(mkt, [tw], scen='cons'); yy = y['daily'][y['daily'].index >= st]['ret'].values
            rs.append(stats.sharpe(yy)); rn.append(float(np.prod(1 + yy) - 1))
            if i < 150:
                z = simulate(mkt, [v12, tw], scen='cons'); ra_.append(stats.sharpe(z['daily']['ret'].values) - sh_b)
        rs = np.array(rs); ra_ = np.array(ra_)
        fo['random_baseline'] = {'reps': REPS, 'sharpe_mean': round(float(rs.mean()), 3), 'sharpe_p95': round(float(np.percentile(rs, 95)), 3),
                                 'sharpe_max': round(float(rs.max()), 3), 'candidate_sharpe': c['sharpe'], 'candidate_percentile': round(100 * float((rs < c['sharpe']).mean()), 1),
                                 'net_pct_mean': round(100 * float(np.mean(rn)), 1), 'addon_reps': len(ra_), 'addon_dsharpe_mean': round(float(ra_.mean()), 3),
                                 'addon_dsharpe_p95': round(float(np.percentile(ra_, 95)), 3),
                                 'addon_candidate_percentile': round(100 * float((ra_ < m['addon']['paired']['d_sharpe']).mean()), 1)}
        if f == 'TOM' and strategies.CONFIGS[cid][1].get('bull_only'):
            rs2 = []
            for i in range(REPS):
                tw = random_signal_sleeve(sl, x['trades'], np.random.default_rng(5000 + i), st, valid_extra=bull)
                y = simulate(mkt, [tw], scen='cons'); rs2.append(stats.sharpe(y['daily'][y['daily'].index >= st]['ret'].values))
            rs2 = np.array(rs2)
            fo['random_baseline_regime_matched'] = {'reps': REPS, 'sharpe_mean': round(float(rs2.mean()), 3), 'sharpe_p95': round(float(np.percentile(rs2, 95)), 3),
                                                    'candidate_percentile': round(100 * float((rs2 < c['sharpe']).mean()), 1)}
        out['families'][f] = fo
        print(f, cid, 'random', fo['random_baseline'], fo.get('random_baseline_regime_matched'), 'pbo', fo['grid']['pbo'], round(time.time() - t0), 's', flush=True)
    ks = list(pvals); adj = stats.holm([pvals[k] for k in ks]); out['global']['holm_addon_p_no_gain'] = {k: {'raw': pvals[k], 'holm': a} for k, a in zip(ks, adj)}
    # ---- rule table
    for f, fo in out['families'].items():
        s = fo['standalone']; g = fo['grid']; rbm = fo['random_baseline']; cid = fo['config']
        py, ny = map(int, s['pos_years'].split('/')); coins_pos = sum(v > 0 for v in s['sym_pct'].values())
        rules = {'1a_standalone_t_ge_3': bool(s['net_pct'] > 0 and s['t'] >= 3.0),
                 '1b_addon_paired_holm_p_lt_0.05': bool(out['global']['holm_addon_p_no_gain'][cid]['holm'] < 0.05),
                 '2_sample': bool(s['trades'] >= 100), '3_random_p95': bool(rbm['candidate_percentile'] > 95),
                 '4_plateau_and_pbo': bool(g['net_positive'] == g['configs'] and g['pbo'] is not None and g['pbo']['pbo'] < 0.2),
                 '5_years_and_coins': bool(py > ny / 2 and coins_pos >= min(3, len(s['sym_pct']))),
                 '6_stress_and_delay': bool(fo['costs']['stress']['net_pct'] > 0 and fo['delay']['+1h']['net_pct'] > 0 and fo['delay']['+24h']['net_pct'] > 0),
                 '7_concentration': bool((s['max_trade_share'] or 1) <= 0.25 and (s['max_month_share'] or 1) <= 0.25)}
        fo['rules'] = rules
        fo['eligible_for_validation_look'] = bool(s['net_pct'] > 0 and fo['addon']['paired']['d_sharpe'] > 0 and rules['2_sample'] and rules['3_random_p95'] and rules['6_stress_and_delay'])
        print(f, cid, rules, 'eligible', fo['eligible_for_validation_look'])
    print(json.dumps(out['global'], indent=0))
    json.dump(out, open(os.path.join(RES, 'robust_results.json'), 'w'), indent=1, default=str)
    registry.note('Phase 7 robustness run on tier D complete (results/robust_results.json). ' + json.dumps({f: {'config': fo['config'], 'rules': fo['rules'], 'eligible': fo['eligible_for_validation_look']} for f, fo in out['families'].items()}), id='ROBUST-1', phase=7)


if __name__ == '__main__':
    main()
