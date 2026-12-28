"""Round 4, Phase B: every registered configuration on tier D (stand-alone, add-on to v12, replacement of RS-1).
python research/r4_run.py"""
import json, os, time
import numpy as np, pandas as pd
import registry, stats, strategies
import r4_strategies as S, r4_common as C
from data import Data, TS, D_END
from engine import Market, simulate

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results', 'r4')
KEEP = ('trades', 'win_pct', 'pf', 'pnl_sum_pct', 'net_pct', 'expectancy_pct_eq', 'maxdd_pct', 'sharpe', 'max_consec_losses', 'worst_trade_pct_eq')


def delays(fam):
    return (1, 4) if S.TF[fam] == '4h' else (1, 24)


def evaluate(mkt, data, sl, fam, base, base_long, nbd, idx, full=True):
    """All frozen D measurements of one sleeve. base / base_long: v12 and v12-long-only simulations (cons)."""
    st = C.EVAL_START; r = {}
    x = simulate(mkt, [sl], scen='cons'); r['cons'] = C.profile(x['trades'], x['daily'], st, D_END, nbd, C.EPISODES)
    r['info'] = x['info']; r['rules'] = C.profile_rules(r['cons'])
    if not full:
        return r, x
    for sc in ('normal', 'stress'):
        y = simulate(mkt, [sl], scen=sc); p = C.profile(y['trades'], y['daily'], st, D_END, nbd); r[sc] = {k: p.get(k) for k in KEEP}
    for dl in delays(fam):
        y = simulate(mkt, [sl], scen='cons', delay_hours=dl); p = C.profile(y['trades'], y['daily'], st, D_END, nbd)
        r[f'delay{dl}h'] = {k: p.get(k) for k in KEEP}
    def paired(a, b):
        xa, xb = a[idx], b[idx]
        ds = (xa.mean(1) / xa.std(1, ddof=1) - xb.mean(1) / xb.std(1, ddof=1)) * np.sqrt(365)
        return {'d_sharpe': round(stats.sharpe(a) - stats.sharpe(b), 3), 'ci': [round(float(q), 3) for q in np.percentile(ds, [2.5, 97.5])],
                'p_no_gain': float((ds <= 0).mean())}
    rb = base['daily']['ret']; rb = rb[rb.index >= st].values
    for tag, sleeves in (('addon', [base['sleeve'], sl]), ('repl', [base_long['sleeve'], sl])):
        a = simulate(mkt, sleeves, scen='cons'); d = a['daily'][a['daily'].index >= st]; ra = d['ret'].values
        t = a['trades']; tc = t[(t.sleeve == sl.name) & (t.et >= st)]
        # overlap diagnostics: candidate short open while v12 holds a position in the same coin
        tv = t[(t.sleeve != sl.name)]; ov_long = ov_short = 0
        for _, q in tc.iterrows():
            o = tv[(tv.sym == q.sym) & (tv.et < q.xt) & (tv.xt > q.et)]
            ov_long += int((o.dir > 0).any()); ov_short += int((o.dir < 0).any())
        r[tag] = {'sharpe': round(stats.sharpe(ra), 3), 'net_pct': round(100 * float(np.prod(1 + ra) - 1), 2), 'maxdd_pct': round(100 * stats.maxdd(ra), 2),
                  'paired': paired(ra, rb), 'cand_trades': int(len(tc)), 'cand_pnl_pct': round(100 * float(tc.pnl.sum()), 3),
                  'cash_limited': a['info']['cash_limited'], 'skipped_no_cash': a['info']['skipped_no_cash'],
                  'overlap_with_v12_long_same_coin': ov_long, 'overlap_with_rs1_short_same_coin': ov_short,
                  'd_maxdd': round(100 * stats.maxdd(ra) - 100 * stats.maxdd(rb), 2)}
    return r, x


def bases(mkt, data):
    v12 = strategies.v12_sleeves(data); v12l = strategies.v12_sleeves(data, short_book=False)
    b = simulate(mkt, [v12], scen='cons'); b['sleeve'] = v12
    bl = simulate(mkt, [v12l], scen='cons'); bl['sleeve'] = v12l
    return b, bl


def main():
    assert registry.is_registered('FREEZE-R4') and all(registry.is_registered(c, 'config') for c in S.CONFIGS)
    os.makedirs(os.path.join(RES, 'trades'), exist_ok=True)
    data = Data('D'); mkt = Market(data); t0 = time.time(); st = C.EVAL_START
    nbd = C.bear_days(data, st, D_END); base, base_long = bases(mkt, data)
    n = int((base['daily'].index >= st).sum()); idx = stats.sb_indices(n, 10, 5000, 7)
    out = {'eval': {'start': str(st), 'end': str(D_END), 'bear_days': nbd, 'days': n, 'manifest': data.manifest_hash}}
    rb = base['daily']['ret']; rb = rb[rb.index >= st]
    out['v12'] = {'sharpe': round(stats.sharpe(rb.values), 3), 'net_pct': round(100 * float(np.prod(1 + rb.values) - 1), 2), 'maxdd_pct': round(100 * stats.maxdd(rb.values), 2),
                  'cash_limited': base['info']['cash_limited'], 'expo_long_in_bear_note': 'see v12_bear_exposure'}
    # v12 long exposure on bear days (is the long book really flat there?)
    b = data.panel('spot', '1d', 'close')['BTCUSDT']; bear = (b.rolling(100).mean().notna() & ~(b > b.rolling(100).mean()))
    bd = bear.reindex(base['daily'].index).fillna(False).values & (base['daily'].index >= st)
    out['v12_bear_exposure'] = {'mean_long_weight_on_bear_days': round(float(base['daily']['wl'].values[bd].mean()), 3),
                                'p90_long_weight_on_bear_days': round(float(np.percentile(base['daily']['wl'].values[bd], 90)), 3),
                                'mean_short_weight_on_bear_days': round(float(base['daily']['ws'].values[bd].mean()), 3),
                                'mean_long_weight_on_bull_days': round(float(base['daily']['wl'].values[~bd & (base['daily'].index >= st)].mean()), 3)}
    # reference: RS-1 short book stand-alone (already counted in round 2, not a new trial)
    ref = S.rsf_sleeve(data, name='RS1'); r, x = evaluate(mkt, data, ref, 'RSF', base, base_long, nbd, idx, full=False)
    for sc in ('stress',):
        y = simulate(mkt, [ref], scen=sc); p = C.profile(y['trades'], y['daily'], st, D_END, nbd); r[sc] = {k: p.get(k) for k in KEEP}
    for dl in (1, 24):
        y = simulate(mkt, [ref], scen='cons', delay_hours=dl); p = C.profile(y['trades'], y['daily'], st, D_END, nbd); r[f'delay{dl}h'] = {k: p.get(k) for k in KEEP}
    rl = base_long['daily']['ret']; rl = rl[rl.index >= st].values
    r['v12_minus_long_only'] = {'d_sharpe': round(stats.sharpe(rb.values) - stats.sharpe(rl), 3)}
    out['RS1'] = r; x['trades'].to_csv(os.path.join(RES, 'trades', 'RS1.csv'), index=False)
    R = {'v12': rb, 'RS1': x['daily']['ret'][x['daily'].index >= st]}
    print('RS1', {k: r['cons'].get(k) for k in KEEP + ('win_ci95', 'trades_per_bear_month')}, flush=True)
    for cid, (fam, kw) in S.CONFIGS.items():
        sl = S.build(cid, data); r, x = evaluate(mkt, data, sl, fam, base, base_long, nbd, idx)
        out[cid] = r; R[cid] = x['daily']['ret'][x['daily'].index >= st]
        x['trades'].to_csv(os.path.join(RES, 'trades', f'{cid}.csv'), index=False)
        c = r['cons']
        registry.result(cid, round=4, tier='D', cost_scenario='cons', data_manifest_hash=data.manifest_hash, seed=7,
                        summary={**{k: c.get(k) for k in KEEP}, 'win_ci95': c.get('win_ci95'), 'trades_per_bear_month': c.get('trades_per_bear_month'),
                                 'rules': r['rules'], 'stress_pnl_pct': r['stress'].get('pnl_sum_pct'),
                                 'addon_d_sharpe': r['addon']['paired']['d_sharpe'], 'addon_p_no_gain': r['addon']['paired']['p_no_gain'],
                                 'repl_d_sharpe': r['repl']['paired']['d_sharpe']})
        print(f"{cid} n {c['trades']:>3} win {c.get('win_pct', 0):>5.1f} {str(c.get('win_ci95')):>14} pf {c.get('pf', 0):>5.2f} sum {c.get('pnl_sum_pct', 0):>6.2f} "
              f"dd {c['maxdd_pct']:>6.2f} streak {c.get('max_consec_losses', 0)} worst {c.get('worst_trade_pct_eq', 0):>6.2f} /bm {c['trades_per_bear_month']} "
              f"| add {r['addon']['paired']['d_sharpe']:>6.3f} p {r['addon']['paired']['p_no_gain']:.2f} repl {r['repl']['paired']['d_sharpe']:>6.3f} "
              f"| {''.join(k[1] if v else '-' for k, v in r['rules'].items())} {round(time.time() - t0)}s", flush=True)
    pd.DataFrame(R).to_csv(os.path.join(RES, 'dev_returns.csv'))
    json.dump(out, open(os.path.join(RES, 'dev_results.json'), 'w'), indent=1, default=str)
    print('v12', out['v12'], out['v12_bear_exposure'], 'bear days', nbd)


if __name__ == '__main__':
    main()
