"""Benchmark diagnostic (not a candidate trial): frozen v12 in the research engine on D / V / H with execution-delay,
cost and trim sensitivity. Registered as engine_check BENCH-V12-EXEC; v12's V and H results were already known."""
import json, os
import numpy as np
import registry, stats, strategies
from data import Data, TS, D_END, V_END, H_END
from engine import Market, simulate

WIN = {'D': (None, D_END), 'V': (D_END, V_END), 'H': (V_END, H_END)}
registry.prereg('engine_check', 'BENCH-V12-EXEC', phase=8, hypothesis='execution sensitivity of the frozen live strategy; diagnostic only, no selection')
d = Data('H', look_id='BENCH-V12-EXEC'); m = Market(d); out = {}
def row(r, sleeve_short=True):
    o = {}
    for w, (a, b) in WIN.items():
        x = stats.metrics(r['daily'], r['trades'], start=a, end=b)
        o[w] = {k: x[k] for k in ('net_pct', 'cagr_pct', 'sharpe', 't', 'maxdd_pct', 'trades', 'n_long', 'n_short', 'pf', 'pf_long', 'pf_short', 'expectancy_pct_eq', 'long_pct', 'short_pct', 'funding_pct', 'expo_long', 'expo_short', 'cost_pct_yr', 'years') if k in x}
    return o
v = strategies.v12_sleeves(d)
for name, kw in {'cons': {}, 'cons_delay_1h': {'delay_hours': 1}, 'cons_delay_24h': {'delay_hours': 24}, 'normal': {'scen': 'normal'}, 'stress': {'scen': 'stress'}, 'zero': {'scen': 'zero'}}.items():
    kk = {'scen': 'cons'}; kk.update(kw); out[name] = row(simulate(m, [v], **kk))
nt = strategies.v12_sleeves(d); nt.trim_cap = None; out['cons_no_trim'] = row(simulate(m, [nt], scen='cons'))
nt2 = strategies.v12_sleeves(d); nt2.trim_cap = None; out['cons_no_trim_delay_1h'] = row(simulate(m, [nt2], scen='cons', delay_hours=1))
lo = strategies.v12_sleeves(d, True, False); out['cons_long_only_F1b01'] = row(simulate(m, [lo], scen='cons'))
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'results', 'bench_v12.json'), 'w'), indent=1)
for k, o in out.items():
    print(k, ' | '.join(f"{w}: net {x['net_pct']} cagr {x['cagr_pct']} sh {x['sharpe']} dd {x['maxdd_pct']} n {x['trades']} L {x['long_pct']} S {x['short_pct']}" for w, x in o.items()))
registry.result('BENCH-V12-EXEC', summary={k: {w: {'sharpe': x['sharpe'], 'cagr_pct': x['cagr_pct'], 'maxdd_pct': x['maxdd_pct']} for w, x in o.items()} for k, o in out.items()})
