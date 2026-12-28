"""Round 5: renders results/r5/tables.md from results/r5/results.json (every number in the report comes from here).
python research/r5_tables.py"""
import json, os
import r5_core as C

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results', 'r5')
MIXN = {'BTC': 'BTC', 'BE': 'BTC+ETH', 'EW4': '4 coins'}
f1 = lambda x: '' if x is None else f'{x:.1f}'
f2 = lambda x: '' if x is None else f'{x:.2f}'
sg = lambda x, n=2: '' if x is None else f'{x:+.{n}f}'


def main():
    r = json.load(open(os.path.join(RES, 'results.json'))); cf = r['configs']; U = r['unit_usdt']; L = []
    ep = list(C.EPOCHS)
    L += ['## T1 Verdict table (continuous investor 2018-04-01 .. 2026-12-21, CONSERVATIVE costs, versus plain DCA of the same mix and frequency)', '',
          '| config | mix | rule | IRR % (plain) | excess IRR pts | final value / plain | max DD % (plain) | lowest value/contrib (plain) | final value / plain per epoch E2, E3, E4 | start months with higher IRR % | 48-month windows won % | rules A1 A2 A3 R1 R2 R3 R4 R5 | status |', '|' + '---|' * 13]
    for c, x in cf.items():
        k = C.CONFIGS[c]; s, p = x['strategy'], x['plain']
        L.append(f"| {c} | {MIXN[k['mix']]}{' weekly' if k['freq'] == 'W' else ''} | {k['text']} | {f2(s['irr_pct'])} ({f2(p['irr_pct'])}) | {sg(x['excess_irr'])} | {x['fv_ratio']:.3f} | "
                 f"{f1(s['maxdd_twr_pct'])} ({f1(p['maxdd_twr_pct'])}) | {f2(s['min_value_to_contrib'])} ({f2(p['min_value_to_contrib'])}) | "
                 f"{', '.join(f'{x['epochs'][e]['fv_ratio']:.3f}' for e in ep)} | {f1(x['start_months']['irr_win_pct'])} | {f1(x['start_months']['fv48_win_pct'])} | "
                 f"{''.join('Y' if v else '-' for v in x['rules'].values())} | {x['status']} |")
    L += ['', '## T2 Families', '', '| family | PASS | INCONCLUSIVE | FAIL | perturbations with IRR above plain (of 4) | leave-one-cycle-out epochs with negative excess | verdict |', '|---|---|---|---|---|---|---|']
    for f, v in r['families'].items():
        L.append(f"| {f} | {v['pass']} | {v['inconclusive']} | {v['fail']} | {v['perturbations_positive']} | {v['loco_negative_epochs']} | {v['verdict']} |")
    L += ['', '## T3 Benchmarks (monthly, same contributions; lump sum = everything invested on the first day)', '',
          '| mix | window | plain DCA IRR % | plain value per 1 contributed | plain max DD % | plain lowest value/contrib | plain days under water % | plain worst 12 months % | lump-sum CAGR % | lump value per 1 | lump max DD % |', '|' + '---|' * 11]
    for mix in C.MIX:
        b = r['benchmarks'][f'{mix}-M']
        for name, d in [('2018-04..2026-12', b)] + list(b['epochs'].items()):
            p, l = d['plain'], d['lump_sum']
            L.append(f"| {MIXN[mix]} | {name} | {f2(p['irr_pct'])} | {f2(p['multiple'])} | {f1(p['maxdd_twr_pct'])} | {f2(p['min_value_to_contrib'])} | {f1(p['underwater_share_pct'])} | {f1(p['worst_12m_pct'])} | {f2(l['irr_pct'])} | {f2(l['multiple'])} | {f1(l['maxdd_twr_pct'])} |")
    b = r['benchmarks']
    L += ['', f"Weekly plain DCA (BTC): IRR {f2(b['BTC-W']['plain']['irr_pct'])} %, value per 1 contributed {f2(b['BTC-W']['plain']['multiple'])} "
              f"(monthly: {f2(b['BTC-M']['plain']['irr_pct'])} %, {f2(b['BTC-M']['plain']['multiple'])}).", '',
          '## T4 Per epoch, fresh investor (IRR %, strategy vs plain; value per 1 contributed; lowest value/contributions)', '',
          '| config | ' + ' | '.join(f'{e}: IRR (plain) | value per 1 (plain) | lowest ratio (plain)' for e in ep) + ' |', '|' + '---|' * (1 + 3 * len(ep))]
    for c, x in cf.items():
        L.append(f'| {c} | ' + ' | '.join(f"{f1(x['epochs'][e]['strategy']['irr_pct'])} ({f1(x['epochs'][e]['plain']['irr_pct'])}) | {f2(x['epochs'][e]['strategy']['multiple'])} ({f2(x['epochs'][e]['plain']['multiple'])}) | "
                                           f"{f2(x['epochs'][e]['strategy']['min_value_to_contrib'])} ({f2(x['epochs'][e]['plain']['min_value_to_contrib'])})" for e in ep) + ' |')
    L += ['', '## T5 Tiers, fresh investor per tier (V contaminated, H spent and only 6 contributions)', '', '| config | D 2018-04..2022-12: IRR (plain), final/plain | V 2023-01..2026-06: IRR (plain), final/plain | H 2026-07..2026-12: value per 1 (plain), final/plain |', '|---|---|---|---|']
    for c, x in cf.items():
        t = x['tiers']
        L.append(f"| {c} | {f1(t['D']['strategy']['irr_pct'])} ({f1(t['D']['plain']['irr_pct'])}), {t['D']['fv_ratio']:.3f} | {f1(t['V']['strategy']['irr_pct'])} ({f1(t['V']['plain']['irr_pct'])}), {t['V']['fv_ratio']:.3f} | "
                 f"{t['H']['strategy']['multiple']:.3f} ({t['H']['plain']['multiple']:.3f}), {t['H']['fv_ratio']:.3f} |")
    L += ['', '## T6 Start-month distribution (93 start months 2018-04..2025-12 held to 2026-12-21; 57 windows of 48 months; 81 of 24 months)', '',
          '| config | IRR win % | excess IRR median | p10 | min (start) | max (start) | better worst value/contrib than plain, % of starts | 48m: wins % | 48m final/plain p10 | median | min | max | 48m worst value per 1 (plain) | 24m: wins % | 24m final/plain median |', '|' + '---|' * 15]
    for c, x in cf.items():
        s = x['start_months']
        L.append(f"| {c} | {f1(s['irr_win_pct'])} | {sg(s['irr_excess_median'])} | {sg(s['irr_excess_p10'])} | {sg(s['irr_excess_min'])} ({s['worst_start'][:7]}) | {sg(s['irr_excess_max'])} ({s['best_start'][:7]}) | {f1(s['minratio_win_pct'])} | "
                 f"{f1(s['fv48_win_pct'])} | {s['fv48_p10']:.3f} | {s['fv48_median']:.3f} | {s['fv48_min']:.3f} | {s['fv48_max']:.3f} | {f2(s['mult48_worst_s'])} ({f2(s['mult48_worst_p'])}) | {f1(s['fv24_win_pct'])} | {s['fv24_median']:.3f} |")
    L += ['', '## T7 Robustness (excess IRR in points; random timing = percentile of the final value among 500 permutations / 100 circular shifts of the own action schedule)', '',
          '| config | CONS | zero cost | stress cost | pay day 15 | permutation pctile | circular-shift pctile | worst single-decision neutralisation (date) | time-weighted Sharpe (plain) | paired bootstrap P(no log-return gain) | deflated Sharpe of excess (N = 403) | avg reserve % of pot | reserve at end % |', '|' + '---|' * 13]
    for c, x in cf.items():
        L.append(f"| {c} | {sg(x['excess_irr'])} | {sg(x['zero_cost_excess_irr'])} | {sg(x['stress_excess_irr'])} | {sg(x['payday15_excess_irr'])} | {f1(x['random']['perm_pctile'])} | {f1(x['random']['circ_pctile'])} | "
                 f"{sg(x['neutralise']['min_excess_irr'])} ({x['neutralise']['most_valuable_decision']}) | {f2(x['twr']['sharpe_s'])} ({f2(x['twr']['sharpe_p'])}) | {f2(x['twr']['paired']['p_no_gain_logret'])} | "
                 f"{x['twr']['dsr']['dsr']} | {f1(x['avg_reserve_share_pct'])} | {f1(x['final_reserve_share_pct'])} |")
    L += ['', '## T8 Sensitivity perturbations (BTC, monthly; counted as trials, never selectable)', '', '| perturbation | excess IRR pts | final value / plain | max DD difference pts | lowest ratio difference pts |', '|---|---|---|---|---|']
    for k, x in r['perturbations'].items():
        L.append(f"| {k} | {sg(x['excess_irr'])} | {x['fv_ratio']:.3f} | {sg(x['d_maxdd_pts'], 1)} | {sg(x['d_minratio_pts'], 1)} |")
    L += ['', '## T9 Leave one cycle out (configuration chosen on the other two epochs, scored on the left-out epoch)', '', '| family | ' + ' | '.join(f'left out {e}' for e in ep) + ' |', '|---|---|---|---|']
    for f, v in r['loco'].items():
        L.append(f'| {f} | ' + ' | '.join(f"{v[e]['selected']}: excess IRR {sg(v[e]['left_out_excess_irr'])}, final/plain {v[e]['left_out_fv_ratio']:.3f}" for e in ep) + ' |')
    L += ['', f"## T10 Illustration: {U:.0f} USDT per month (10 million VND), backtest values in USDT", '',
          f"BTC bear-market lows used: {', '.join(f'{d} (close {r['btc_close_at_bottoms'][y]:,.0f})' for y, d in r['bottoms'].items())}.", '',
          '### a) One investor per cycle (starts at the first pay day of the epoch)', '',
          '| strategy | epoch | paid in at the low | value at the low | paid in at the end | value at the end | of which reserve cash |', '|---|---|---|---|---|---|---|']
    show = ['HAL-05', 'HAL-06', 'HAL-01', 'DD-03', 'MM-01']
    def erow(name, e, bt, st, endres=None):
        return f"| {name} | {e} | {U * bt['contributed']:,.0f} | {U * bt['value']:,.0f} | {U * st['contributed']:,.0f} | {U * st['final_value']:,.0f} | {'' if endres is None else f'{U * endres:,.0f}'} |"
    for mix, lab in (('BTC', 'plain DCA BTC'), ('BE', 'plain DCA BTC+ETH')):
        x = cf['HAL-05' if mix == 'BTC' else 'HAL-06']
        for e in ep:
            L.append(erow(lab, e, x['epochs'][e]['bottom']['plain'], x['epochs'][e]['plain'], 0))
    for c in show:
        for e in ep:
            L.append(erow(f"{c} ({MIXN[C.CONFIGS[c]['mix']]})", e, cf[c]['epochs'][e]['bottom']['strategy'], cf[c]['epochs'][e]['strategy']))
    L += ['', '### b) One continuous investor from 2018-04-01', '', '| strategy | ' + ' | '.join(f'{k}: paid in / value' for k in cf['HAL-05']['continuous_checkpoints']) + ' |', '|' + '---|' * 7]
    def crow(name, cp, key):
        return f'| {name} | ' + ' | '.join(f"{U * v[key]['contributed']:,.0f} / {U * v[key]['value']:,.0f}" for v in cp.values()) + ' |'
    L.append(crow('plain DCA BTC', cf['HAL-05']['continuous_checkpoints'], 'plain')); L.append(crow('plain DCA BTC+ETH', cf['HAL-06']['continuous_checkpoints'], 'plain'))
    for c in show:
        L.append(crow(f"{c} ({MIXN[C.CONFIGS[c]['mix']]})", cf[c]['continuous_checkpoints'], 'strategy'))
    L += ['', '## T11 Zone counts (pay days 2018-04..2026-12, BTC, multiplier: number of months)', '']
    for c, z in r['zone_months'].items():
        L.append(f"- {c}: " + ', '.join(f'{k}x: {v}' for k, v in z.items()))
    L += ['', '## T12 v12 (information only; monthly time-weighted returns 2018-04..2026-12)', '', '| DCA pot | months | monthly correlation with v12 | daily correlation | mean v12 return in the 12 worst DCA months % | mean DCA return in those months % | months both negative % |', '|---|---|---|---|---|---|---|']
    if 'error' in r['v12']:
        L.append(f"could not be computed: {r['v12']['error']}")
    else:
        for k, v in r['v12'].items():
            L.append(f"| {k} | {v['months']} | {v['corr_monthly']} | {v['corr_daily']} | {v['v12_mean_ret_in_12_worst_dca_months_pct']} | {v['dca_mean_ret_in_those_months_pct']} | {v['both_negative_months_pct']} |")
    open(os.path.join(RES, 'tables.md'), 'w').write('\n'.join(L) + '\n'); print(len(L), 'lines')


if __name__ == '__main__':
    main()
