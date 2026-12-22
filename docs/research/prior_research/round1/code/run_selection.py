"""Run selection-period backtests for given families. Usage: run_selection.py F1 F2 ..."""
import sys, json, time
from common import *
from families import FAMILIES

def run_family(name, FAM=FAMILIES):
    grid, gen, start = FAM[name]
    rows = []
    for k, cfg in enumerate(grid()):
        t0 = time.time()
        tr = gen(cfg, SEL_END)
        res = {'family': name, 'id': f'{name}-{k:02d}', 'cfg': cfg}
        for sc in ('cons', 'norm', 'stress'):
            ret, tdf = simulate(tr, sc, start, SEL_END)
            res[sc] = metrics(ret, tdf)
            if sc == 'cons':
                res['sr_daily'] = float(ret.mean() / ret.std()) if ret.std() > 0 else 0.0
                ret.to_csv(f'{RES}/ret_sel_{res["id"]}.csv')
        rows.append(res)
        c = res['cons']
        print(f"{res['id']} {json.dumps(cfg)} | n={c['trades']} net={c['net_pct']} cagr={c['cagr_pct']} dd={c['maxdd_pct']} "
              f"sh={c['sharpe']} pf={c.get('pf')} posY={c['pos_years']} | norm sh={res['norm']['sharpe']} stress sh={res['stress']['sharpe']} "
              f"| sym={c.get('per_sym_pnl_pct')} ({time.time()-t0:.1f}s)", flush=True)
    json.dump(rows, open(f'{RES}/sel_{name}.json', 'w'), indent=1, default=str)
    return rows

if __name__ == '__main__':
    for n in sys.argv[1:]:
        run_family(n)
