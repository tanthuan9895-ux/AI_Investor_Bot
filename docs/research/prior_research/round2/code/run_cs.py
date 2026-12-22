import json
from lib import *; from fam import *
P = Panel(DEV_END); rows = []
lm = {r['id']: r for r in json.load(open(f'{RES}/dev_LM_SM.json'))}
F1 = dict(det_l='NONE', lmod='L0')
f21 = P.fund_ann(21); es, xs, tws, ex = short_module(P, 'R02', 'S4-50-T'); bad = np.nan_to_num(f21, nan=0.0) < 0
def go(tid, spec, **over):
    r = run(P, tid, 'CS', spec, **over); rows.append(r); print(line(r)); return r
go('CSa-F1b+S4-50-T', {**F1, 'det_s': 'R02', 'smod': 'S4-50-T'})
go('CSa-F1b+S4-50-T-f0', {**F1, 'det_s': 'R02', 'smod': 'S4-50-T'}, es=es & ~bad)
go('CSa-F1b+S2-50-stop10', {**F1, 'det_s': 'R02', 'smod': 'S2-50'}, s_stop=0.10)
bl = max(['L3', 'L5'], key=lambda m: lm[f'LM-R02-{m}']['cons']['sr_daily']); print('best R02 long module:', bl)
go(f'CSc-R02-{bl}+S4-50-T', dict(det_l='R02', lmod=bl, det_s='R02', smod='S4-50-T'))
go('CSc-R07-L5+S4-50-T', dict(det_l='R07', lmod='L5', det_s='R07', smod='S4-50-T'))
go('CSc-R11-L5+S4-50-T', dict(det_l='R11', lmod='L5', det_s='R11', smod='S4-50-T'))
for L in (20, 50, 100):
    go(f'CSd-F1b+NONE-S2-{L}', {**F1, 'det_s': 'NONE', 'smod': f'S2-{L}'})
go('CSe-F1b+PS-R02', {**F1, 'det_s': 'R02', 'smod': 'S1'})
json.dump(rows, open(f'{RES}/dev_CS.json', 'w'), indent=1, default=float)
