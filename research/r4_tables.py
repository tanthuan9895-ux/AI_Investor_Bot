"""Round 4: render the result tables used in docs/research/round4/SHORT_STRATEGY_REPORT.md from the JSON results
(so that no number in the report is typed by hand).   python research/r4_tables.py"""
import json, os
import r4_strategies as S

HERE = os.path.dirname(os.path.abspath(__file__)); RES = os.path.join(HERE, 'results', 'r4')
g = lambda d, k, default='': d.get(k, default) if d.get(k) is not None else default


def flags(r):
    return ''.join(k[1] if v else '-' for k, v in r.items())


def dev_table(dev):
    L = ['| id | params | trades | / bear month | win % | 95 % CI | PF | expectancy % eq | avg win / avg loss % eq | sum pnl % eq | max DD % | streak | worst % eq | P1..P8 |',
         '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|']
    rows = [('RS1', 'RS-1 as live (reference)')] + [(c, json.dumps(S.CONFIGS[c][1]).replace('"', '')) for c in S.CONFIGS]
    for cid, par in rows:
        c = dev[cid]['cons']
        L.append(f"| {cid} | `{par}` | {c['trades']} | {g(c, 'trades_per_bear_month')} | {g(c, 'win_pct')} | {g(c, 'win_ci95')} | {g(c, 'pf')} | {g(c, 'expectancy_pct_eq')} | "
                 f"{g(c, 'avg_win_pct_eq')} / {g(c, 'avg_loss_pct_eq')} | {g(c, 'pnl_sum_pct')} | {c['maxdd_pct']} | {g(c, 'max_consec_losses')} | {g(c, 'worst_trade_pct_eq')} | {flags(dev[cid]['rules'])} |")
    return L


def episode_table(dev):
    L = ['| id | covid 2020: trades / wins / pnl % | mid 2021: trades / wins / pnl % | bear 2022: trades / wins / pnl % | by coin pnl % (trades) | exits |', '|---|---|---|---|---|---|']
    for cid in ['RS1'] + list(S.CONFIGS):
        c = dev[cid]['cons']; e = c.get('episodes', {})
        ep = [f"{e[k]['trades']} / {e[k]['wins']} / {e[k]['pnl_pct']}" if k in e else '' for k in ('covid_2020', 'mid_2021', 'bear_2022')]
        coins = ', '.join(f"{k} {v} ({c['by_coin_n'][k]})" for k, v in c.get('by_coin_pct', {}).items())
        L.append(f"| {cid} | {ep[0]} | {ep[1]} | {ep[2]} | {coins} | {g(c, 'exit_reasons')} |")
    return L


def stress_table(dev):
    L = ['| id | stress: win % / PF / sum % | +1 h: win % / PF / sum % | +24 h (4h rules: +4 h): win % / PF / sum % | add-on dSharpe [95 % CI] P(no gain) | add-on dMaxDD | replacement dSharpe, P(no gain) | repl. dMaxDD | cash-limited / skipped (add-on) | overlap v12 long / RS-1 short |',
         '|---|---|---|---|---|---|---|---|---|---|']
    f = lambda x: f"{g(x, 'win_pct')} / {g(x, 'pf')} / {g(x, 'pnl_sum_pct')}"
    for cid in S.CONFIGS:
        r = dev[cid]; d2 = r.get('delay24h') or r.get('delay4h'); a = r['addon']; p = r['repl']
        L.append(f"| {cid} | {f(r['stress'])} | {f(r['delay1h'])} | {f(d2)} | {a['paired']['d_sharpe']} {a['paired']['ci']} {a['paired']['p_no_gain']:.3f} | {a['d_maxdd']} | "
                 f"{p['paired']['d_sharpe']}, {p['paired']['p_no_gain']:.3f} | {p['d_maxdd']} | {a['cash_limited']} / {a['skipped_no_cash']} | {a['overlap_with_v12_long_same_coin']} / {a['overlap_with_rs1_short_same_coin']} |")
    return L


def val_table(val):
    L = ['| candidate | tier | trades | / bear month | win % | 95 % CI | PF | expectancy % eq | sum pnl % eq | max DD % | streak | worst % eq | stress sum % | add-on dSharpe (P no gain) | replacement dSharpe (P no gain) |',
         '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|']
    for tag in ['RS1'] + val['shortlist']:
        for w in ('D', 'V', 'H', 'V+H', 'ALL'):
            p = val[tag]['cons'][w]; a = val[tag]['addon'][w]['paired']; r = val[tag]['repl'][w]['paired']
            L.append(f"| {tag} | {w} | {p['trades']} | {g(p, 'trades_per_bear_month')} | {g(p, 'win_pct')} | {g(p, 'win_ci95')} | {g(p, 'pf')} | {g(p, 'expectancy_pct_eq')} | {g(p, 'pnl_sum_pct')} | "
                     f"{p['maxdd_pct']} | {g(p, 'max_consec_losses')} | {g(p, 'worst_trade_pct_eq')} | {g(val[tag]['stress'][w], 'pnl_sum_pct')} | {a['d_sharpe']} ({a['p_no_gain_sharpe']:.2f}) | {r['d_sharpe']} ({r['p_no_gain_sharpe']:.2f}) |")
    return L


def main():
    dev = json.load(open(os.path.join(RES, 'dev_results.json'))); L = ['## Development table (tier D)', ''] + dev_table(dev)
    L += ['', '## Episodes, coins, exits (tier D)', ''] + episode_table(dev) + ['', '## Stress, delay, add-on (tier D)', ''] + stress_table(dev)
    p = os.path.join(RES, 'validation_results.json')
    if os.path.exists(p):
        L += ['', '## Validation run', ''] + val_table(json.load(open(p)))
    open(os.path.join(RES, 'tables.md'), 'w').write('\n'.join(L) + '\n'); print('written', len(L), 'lines')


if __name__ == '__main__':
    main()
