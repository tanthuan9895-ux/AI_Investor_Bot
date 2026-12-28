"""Render registry/trials.jsonl as registry/REGISTRY.md (readable view; the jsonl file is the source of truth)."""
import json, os
import registry

def main():
    registry.verify_chain(); c = registry.counters(); es = registry.entries(); res = registry.results_by_id()
    L = ['# Experiment registry (generated from trials.jsonl; do not edit)', '',
         f"Hash chain verified: {len(es)} entries. Last hash `{es[-1]['hash']}`.", '',
         f"Counters: N0 = {c['N0']}; feature tests {c['feature_tests']} / 40; configurations {c['configs']} / 60 in {len(c['families'])} / 6 families "
         f"({', '.join(c['families'])}); validation looks {c['validation_looks']} / 3; cumulative N = {c['N_cumulative']}.", '',
         'Prior trials (N0): `docs/research/prior_research/round1/registry.md` (151), `round2/registry.md` (113), in-app PULLBACK v1-v10 (10).', '',
         '## Freeze and notes', '']
    for e in es:
        if e['event'] == 'note': L.append(f"- seq {e['seq']} {e['ts']} **{e['id']}**: {e['text'][:700]}")
        if e.get('kind') == 'rules_freeze': L.append(f"- seq {e['seq']} {e['ts']} **{e['id']}** rules frozen, spec hash `{e['spec_hash']}`, data manifest `{e['data_manifest_hash'][:16]}…` (text: `research/{ {4: 'r4_freeze.py', 5: 'r5_freeze.py'}.get(e.get('round'), 'freeze.py')}`, `VALIDATION_METHODOLOGY.md`)")
    L += ['', '## Feature tests (tier D)', '', '| seq | id | registered | hypothesis | t | p | BH p | survives |', '|---|---|---|---|---|---|---|---|']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'feature_test':
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"| {e['seq']} | {e['id']} | {e['ts']} | {e['hypothesis']} | {r.get('t', '')} | {round(r['p'], 4) if 'p' in r else ''} | {r.get('p_bh', '')} | {r.get('survives', '')} |")
    L += ['', '## Configurations (tier D, CONSERVATIVE)', '', '| seq | id | family | registered | params | net % | Sharpe | t | maxDD % | trades | PF | stress net % | add-on dSharpe | add-on P(no gain) |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'config' and e.get('round') not in (4, 5):
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"| {e['seq']} | {e['id']} | {e['family']} | {e['ts']} | `{json.dumps(e['spec']['params'])}` | {r.get('net_pct', '')} | {r.get('sharpe', '')} | {r.get('t', '')} | {r.get('maxdd_pct', '')} | {r.get('trades', '')} | {r.get('pf', '')} | {r.get('stress_net_pct', '')} | {r.get('addon_d_sharpe', '')} | {r.get('addon_p_no_gain', '')} |")
    L += ['', '## Validation looks (tiers V and H, one run)', '']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'validation_look' and e.get('round') not in (4, 5):
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"- seq {e['seq']} {e['ts']} **{e['id']}** registered. Result: `{json.dumps(r)}`")
    r4 = c['r4']
    L += ['', '# Round 4: selective short research (2026-12-28)', '',
          f"Budget: configurations {r4['configs']} / 40 in {len(r4['families'])} / 4 families ({', '.join(r4['families'])}); sensitivity perturbations "
          f"{r4['sensitivity']} / 12; validation looks {r4['validation_looks']} / 2. Rules: entry **FREEZE-R4** (text: `research/r4_freeze.py`).", '',
          '## Round 4 configurations (tier D from 2019-09-10, CONSERVATIVE, stand-alone short book)', '',
          '| seq | id | family | registered | params | trades | win % | win 95 % CI | PF | sum pnl % eq | max DD % | streak | worst % | trades / bear month | profile rules P1..P8 | add-on dSharpe | P(no gain) | repl. dSharpe |',
          '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'config' and e.get('round') == 4:
            r = (res.get(e['id']) or [{}])[-1].get('summary', {}); ru = r.get('rules', {})
            L.append(f"| {e['seq']} | {e['id']} | {e['family']} | {e['ts']} | `{json.dumps(e['spec']['params'])}` | {r.get('trades', '')} | {r.get('win_pct', '')} | {r.get('win_ci95', '')} | "
                     f"{r.get('pf', '')} | {r.get('pnl_sum_pct', '')} | {r.get('maxdd_pct', '')} | {r.get('max_consec_losses', '')} | {r.get('worst_trade_pct_eq', '')} | "
                     f"{r.get('trades_per_bear_month', '')} | {''.join(k[1] if v else '-' for k, v in ru.items())} | {r.get('addon_d_sharpe', '')} | {r.get('addon_p_no_gain', '')} | {r.get('repl_d_sharpe', '')} |")
    L += ['', '## Round 4 sensitivity perturbations (never selectable, counted in N)', '', '| seq | id | trades | win % | PF | sum pnl % eq | max DD % |', '|---|---|---|---|---|---|---|']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'sensitivity' and e.get('round') == 4:
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"| {e['seq']} | {e['id']} | {r.get('trades', '')} | {r.get('win_pct', '')} | {r.get('pf', '')} | {r.get('pnl_sum_pct', '')} | {r.get('maxdd_pct', '')} |")
    L += ['', '## Round 4 validation looks (tiers V and H, one run)', '']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'validation_look' and e.get('round') == 4:
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"- seq {e['seq']} {e['ts']} **{e['id']}** registered. Result: `{json.dumps(r)}`")
    r5 = c['r5']
    L += ['', '# Round 5: cycle-aware DCA research (2026-12-28)', '',
          f"Budget: configurations {r5['configs']} / 30 in {len(r5['families'])} / 4 families ({', '.join(r5['families'])}); sensitivity perturbations "
          f"{r5['sensitivity']} / 16; full-history looks {r5['validation_looks']} / 1. Rules: entry **FREEZE-R5** (text: `research/r5_freeze.py`). "
          f"Cumulative N = {c['N_cumulative']}.", '',
          '## Round 5 configurations (full history 2018-04-01 .. 2026-12-21, CONSERVATIVE, versus plain DCA of the same mix)', '',
          '| seq | id | family | registered | mix | freq | rule | IRR % | plain IRR % | excess pts | final / plain | max DD % | plain max DD % | final / plain per epoch | start months won % | 48m windows won % | permutation pctile | rules A1..R5 | status |',
          '|' + '---|' * 19]
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'config' and e.get('round') == 5:
            r = (res.get(e['id']) or [{}])[-1].get('summary', {}); ru = r.get('rules', {}); sp = e['spec']
            L.append(f"| {e['seq']} | {e['id']} | {e['family']} | {e['ts']} | {sp['mix']} | {sp['freq']} | {sp['text']} | {r.get('irr_pct', '')} | {r.get('plain_irr_pct', '')} | {r.get('excess_irr', '')} | "
                     f"{r.get('fv_ratio', '')} | {r.get('maxdd_pct', '')} | {r.get('plain_maxdd_pct', '')} | {r.get('epoch_fv_ratio', '')} | {r.get('start_irr_win_pct', '')} | {r.get('fv48_win_pct', '')} | "
                     f"{r.get('perm_pctile', '')} | {''.join('Y' if v else '-' for v in ru.values())} | {r.get('status', '')} |")
    L += ['', '## Round 5 sensitivity perturbations (never selectable, counted in N)', '', '| seq | id | params | excess IRR pts | final / plain | max DD difference pts |', '|---|---|---|---|---|---|']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'sensitivity' and e.get('round') == 5:
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"| {e['seq']} | {e['id']} | `{json.dumps(e['spec']['params'])}` | {r.get('excess_irr', '')} | {r.get('fv_ratio', '')} | {r.get('d_maxdd_pts', '')} |")
    L += ['', '## Round 5 full-history look', '']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'validation_look' and e.get('round') == 5:
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"- seq {e['seq']} {e['ts']} **{e['id']}** registered. Result: `{json.dumps(r)}`")
    open(os.path.join(registry.HERE, 'registry', 'REGISTRY.md'), 'w').write('\n'.join(L) + '\n')
    print(c)

if __name__ == '__main__':
    main()
