import json
from lib import *; from fam import *
P = Panel(DEV_END); rows = []
b2 = dict(det_s='R02', smod='S2-50'); b4 = dict(det_s='R02', smod='S4-50-T')
for st in (None, 0.10, 0.20):
    for tm in (None, 20):
        if st is None and tm is None: continue
        r = run(P, f'SR-S2-stop{st}-time{tm}', 'SR', b2, s_stop=st, s_maxdays=tm); rows.append(r); print(line(r))
r = run(P, 'SR-S4-half', 'SR', b4, tws=P.tw(cap=0.125, tgt=0.05)); rows.append(r); print(line(r))
f21 = P.fund_ann(21)
es, xs, tws, ex = short_module(P, 'R02', 'S4-50-T')
for nm, thr, cover in (('f0', 0.0, False), ('f-10', -0.10, False), ('f-10x', -0.10, True)):
    bad = np.nan_to_num(f21, nan=0.0) < thr
    r = run(P, f'SR-S4-{nm}', 'SR', b4, es=es & ~bad, xs=(xs | bad) if cover else xs); rows.append(r); print(line(r))
json.dump(rows, open(f'{RES}/dev_SR.json', 'w'), indent=1, default=float)
