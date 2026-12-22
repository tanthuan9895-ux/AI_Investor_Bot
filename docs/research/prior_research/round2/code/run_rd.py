"""RD family: detector diagnostics + probes (development only)."""
import json
from lib import *; from detectors import *; from fam import *
P = Panel(DEV_END)
lab, turns = hindsight(P)
print('hindsight turns:', [(str(P.days[i].date()), 'bear starts' if r < 0 else 'bull starts') for i, r in turns])
rows = []; diag = {}
for dname in DET:
    diag[dname] = diagnostics(P, dname, lab, turns)
    print(dname, diag[dname])
for dname in DET:
    a = run(P, f'RD-{dname}-PL', 'RD', dict(det_l=dname, lmod='L1')); rows.append(a); print(line(a))
    b = run(P, f'RD-{dname}-PS', 'RD', dict(det_s=dname, smod='S1')); rows.append(b); print(line(b))
# comparators (no new trials)
base = run(P, 'F1b-01', 'BASE', dict(det_l='NONE', lmod='L0')); print(line(base))
ew = bh_ew(P, T0, DEV_END); print('EW buy&hold', mret(ew), years(ew))
json.dump({'diag': diag, 'turns': [(str(P.days[i].date()), r) for i, r in turns], 'rows': rows, 'base': base,
           'ew': {**mret(ew), 'years': years(ew)}}, open(f'{RES}/dev_RD.json', 'w'), indent=1, default=float)
# carry-forward rule
import pandas as pd
t = pd.DataFrame({'pl': {d: next(r for r in rows if r['id'] == f'RD-{d}-PL')['cons']['sh'] for d in DET},
                  'ps': {d: next(r for r in rows if r['id'] == f'RD-{d}-PS')['cons']['S_sh'] for d in DET},
                  'sw': {d: diag[d]['switches_per_yr'] for d in DET}})
t['rank'] = t['pl'].rank(ascending=False) + t['ps'].rank(ascending=False); t['type'] = pd.Series(DTYPE)
t = t.sort_values(['rank', 'sw']); print(t)
carried = []; seen = set()
for d, r in t.iterrows():
    if r['type'] not in seen: carried.append(d); seen.add(r['type'])
    if len(carried) == 3: break
print('CARRIED:', carried); json.dump(carried, open(f'{RES}/carried.json', 'w'))
