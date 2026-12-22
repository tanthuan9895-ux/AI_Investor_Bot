import json
from lib import *; from fam import *
P = Panel(DEV_END); carried = json.load(open(f'{RES}/carried.json'))
rows = []
print('--- LM')
for det in carried:
    for m in ['L2', 'L3', 'L4', 'L5', 'L6', 'L7']:
        r = run(P, f'LM-{det}-{m}', 'LM', dict(det_l=det, lmod=m)); rows.append(r); print(line(r))
print('--- SM')
for det in carried + ['NONE']:
    for L in (20, 50, 100):
        r = run(P, f'SM-{det}-S2-{L}', 'SM', dict(det_s=det, smod=f'S2-{L}')); rows.append(r); print(line(r))
for det in carried:
    for N in (10, 20, 50):
        r = run(P, f'SM-{det}-S3-{N}', 'SM', dict(det_s=det, smod=f'S3-{N}')); rows.append(r); print(line(r))
    for L in (20, 50):
        for X in 'TM':
            r = run(P, f'SM-{det}-S4-{L}-{X}', 'SM', dict(det_s=det, smod=f'S4-{L}-{X}')); rows.append(r); print(line(r))
json.dump(rows, open(f'{RES}/dev_LM_SM.json', 'w'), indent=1, default=float)
