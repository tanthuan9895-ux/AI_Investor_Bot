import json, glob, os
from lib import *
rows = []
for f in ['dev_RD.json', 'dev_LM_SM.json', 'dev_SR.json', 'dev_CS.json', 'dev_HM.json']:
    j = json.load(open(f'{RES}/{f}')); rows += j['rows'] if isinstance(j, dict) else j
base = json.load(open(f'{RES}/dev_RD.json'))['base']
print('new trials:', len(rows), '-> N =', 151 + len(rows))
B = base['cons']
def daily(tid): return pd.read_csv(f'{RES}/daily_{tid}.csv', index_col=0, parse_dates=True)
# ---- SR variance across all trials (old study: ret_sel_*.csv ; new: daily_*.csv)
srs = []
for f in glob.glob('/private/tmp/claude-501/s/016935947564/scratchpad/research/results/ret_sel_*.csv'):
    r = pd.read_csv(f, index_col=0).iloc[:, 0]
    if r.std() > 0: srs.append(r.mean() / r.std())
n_old = len(srs)
for r in rows:
    d = daily(r['id'])['ret']; srs.append(d.mean() / d.std() if d.std() > 0 else 0.0)
var_sr = float(np.var(srs, ddof=1)); N = 151 + len(rows)
print('old trial files:', n_old, 'var daily SR:', var_sr, 'sd ann:', np.sqrt(var_sr * 365))
json.dump({'var_sr': var_sr, 'N': N}, open(f'{RES}/dsr_params.json', 'w'))
# ---- eligibility
el = []
for r in rows:
    c = r['cons']; fam = r['family']
    if fam == 'HM': continue
    py, ny = map(int, c['posy'].split('/'))
    yrs_active = sum(1 for v in c['years'].values() if v != 0)
    pos = sum(1 for v in c['years'].values() if v > 0)
    ok = (c['net'] > 0 and (c['sh'] >= 1.0 or c.get('pf', 0) >= 1.3) and (c['n'] >= 100 or (c['n'] >= 30 and yrs_active >= 4))
          and pos > yrs_active / 2 and c['sr_daily'] > B['sr_daily'] and c['dd'] > B['dd'])
    if c['nS'] > 0: ok = ok and c['S_sum'] > 0
    el.append((r['id'], fam, c['sh'], c['dd'], c['cagr'], c['n'], c['posy'], ok, c['sr_daily']))
E = pd.DataFrame(el, columns=['id', 'fam', 'sh', 'dd', 'cagr', 'n', 'posy', 'elig', 'srd']).sort_values('srd', ascending=False)
print(E[E.elig].drop(columns='srd').to_string())
fam_tab = E.groupby('fam').agg(n=('id', 'size'), best_sh=('sh', 'max'), eligible=('elig', 'sum'))
print(fam_tab)
short = []; cnt = {}
for _, r in E[E.elig].iterrows():
    if cnt.get(r.fam, 0) < 2: short.append(r.id); cnt[r.fam] = cnt.get(r.fam, 0) + 1
    if len(short) == 5: break
print('SHORTLIST:', short); json.dump(short, open(f'{RES}/shortlist.json', 'w'))
# ---- stats for shortlist vs baseline
bd = daily('F1b-01'); out = {}
for tid in ['F1b-01'] + short:
    d = daily(tid); r = d['ret']
    diff = r - bd['ret']
    rng = np.random.default_rng(3); nb = len(r) // 7
    A = r.values[:nb * 7].reshape(nb, 7); Bm = bd['ret'].values[:nb * 7].reshape(nb, 7); ds = []
    for i in range(2000):
        ix = rng.integers(0, nb, nb); a = A[ix].ravel(); b = Bm[ix].ravel()
        ds.append(a.mean() / a.std() * np.sqrt(365) - b.mean() / b.std() * np.sqrt(365))
    ep = pd.read_csv(f'{RES}/ep_{tid}.csv'); streak = cur = 0
    for v in ep.sort_values('xt').pnl.values:
        cur = cur + 1 if v <= 0 else 0; streak = max(streak, cur)
    out[tid] = {'sharpe': mret(r)['sh'], 'boot_ci': block_boot_sharpe(r), 'dsr': dsr(r, N, var_sr), 'psr0': round(psr(r)[0], 3),
                'sharpe_diff_vs_F1b_ci': [round(float(q), 2) for q in np.percentile(ds, [2.5, 50, 97.5])],
                'p_diff_le_0': round(float((np.array(ds) <= 0).mean()), 3),
                'max_underwater_days': underwater(r), 'longest_losing_streak': streak,
                'expoL': round(float(d.wl.mean()), 3), 'expoS': round(float(d.ws.mean()), 3), 'time_in_mkt': round(float(((d.wl + d.ws) > 0).mean()), 3),
                'turnover_yr': round(float(d.to.sum() / (len(d) / 365)), 1)}
    print(tid, out[tid])
# ---- anchored walk-forward 2019..2022 over LM + CS
cand = [r['id'] for r in rows if r['family'] in ('LM', 'CS')]
DD = {t: daily(t)['ret'] for t in cand}; wf = []; picks = {}
for y in (2019, 2020, 2021, 2022):
    cut = TS(f'{y}-01-01'); best = max(cand, key=lambda t: (lambda x: x.mean() / x.std() if x.std() > 0 else -9)(DD[t][DD[t].index < cut]))
    picks[y] = best; wf.append(DD[best][(DD[best].index >= cut) & (DD[best].index < TS(f'{y + 1}-01-01'))])
wf = pd.concat(wf); b4 = bd['ret'][bd.index >= TS('2019-01-01')]
print('WF picks', picks); print('WF 2019-22', mret(wf), years(wf)); print('F1b 2019-22', mret(b4), years(b4))
out['walk_forward'] = {'picks': picks, 'wf': {**mret(wf), 'years': years(wf)}, 'f1b': {**mret(b4), 'years': years(b4)}}
for tid in short:
    x = daily(tid)['ret']; x = x[x.index >= TS('2019-01-01')]; print(tid, '2019-22', mret(x), years(x))
json.dump(out, open(f'{RES}/dev_shortlist_stats.json', 'w'), indent=1, default=float)
E.to_csv(f'{RES}/dev_all_trials.csv', index=False)
