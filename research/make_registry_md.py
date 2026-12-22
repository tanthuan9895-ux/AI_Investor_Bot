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
        if e.get('kind') == 'rules_freeze': L.append(f"- seq {e['seq']} {e['ts']} **{e['id']}** rules frozen, spec hash `{e['spec_hash']}`, data manifest `{e['data_manifest_hash'][:16]}…` (text: `research/freeze.py`, `VALIDATION_METHODOLOGY.md`)")
    L += ['', '## Feature tests (tier D)', '', '| seq | id | registered | hypothesis | t | p | BH p | survives |', '|---|---|---|---|---|---|---|---|']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'feature_test':
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"| {e['seq']} | {e['id']} | {e['ts']} | {e['hypothesis']} | {r.get('t', '')} | {round(r['p'], 4) if 'p' in r else ''} | {r.get('p_bh', '')} | {r.get('survives', '')} |")
    L += ['', '## Configurations (tier D, CONSERVATIVE)', '', '| seq | id | family | registered | params | net % | Sharpe | t | maxDD % | trades | PF | stress net % | add-on dSharpe | add-on P(no gain) |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'config':
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"| {e['seq']} | {e['id']} | {e['family']} | {e['ts']} | `{json.dumps(e['spec']['params'])}` | {r.get('net_pct', '')} | {r.get('sharpe', '')} | {r.get('t', '')} | {r.get('maxdd_pct', '')} | {r.get('trades', '')} | {r.get('pf', '')} | {r.get('stress_net_pct', '')} | {r.get('addon_d_sharpe', '')} | {r.get('addon_p_no_gain', '')} |")
    L += ['', '## Validation looks (tiers V and H, one run)', '']
    for e in es:
        if e['event'] == 'prereg' and e['kind'] == 'validation_look':
            r = (res.get(e['id']) or [{}])[-1].get('summary', {})
            L.append(f"- seq {e['seq']} {e['ts']} **{e['id']}** registered. Result: `{json.dumps(r)}`")
    open(os.path.join(registry.HERE, 'registry', 'REGISTRY.md'), 'w').write('\n'.join(L) + '\n')
    print(c)

if __name__ == '__main__':
    main()
