"""Daily portfolio simulator with cap enforcement (F1b, F3b, F6c)."""
import numpy as np, pandas as pd
from common import *


def _panel(end):
    days = pd.date_range(T0, end - pd.Timedelta(days=1), freq='D')
    O = {}; C = {}
    for s in SYMS:
        d = load(s, '1d', end).set_index('open_time')
        O[s] = d['open'].reindex(days); C[s] = d['close'].reindex(days)
    O = pd.DataFrame(O); C = pd.DataFrame(C)
    O = O.fillna(C.shift(1).ffill()).where(C.ffill().notna()); C = C.ffill()
    return days, O, C


def _daily_funding(days, end):
    """F[d, s] = sum(rate*px) for funding stamped in (day d 00:00, day d+1 00:00]."""
    F = np.zeros((len(days), len(SYMS)))
    for j, s in enumerate(SYMS):
        f = load_funding(s, end + pd.Timedelta(seconds=1))
        di = ((ns(f['t']) - 1 - T0.value) // NS_DAY).astype(int)
        ok = (di >= 0) & (di < len(days))
        np.add.at(F[:, j], di[ok], (f['rate'].values * f['px'].values)[ok])
    return F


def sim_daily(want, tw, end, scen='cons', cap=0.25, rebal=None, carry=False, band=None):
    """want[d,s] in {0,1} decided at close d (executed at open d+1). tw[d,s] target weight at decision.
    rebal[d] True -> re-size held positions to tw at next open. cap: trim to cap if weight > cap.
    carry: add an equal-units short perp leg; band=(lo,hi): re-size to tw when weight leaves the band."""
    days, O, C = _panel(end)
    O = O.values; C = C.values; nd, nsy = C.shape
    cs = COST[scen]['spot']; cp = COST[scen]['perp']
    F = _daily_funding(days, end) if carry else None
    units = np.zeros(nsy); cash = 1.0; eq = np.empty(nd); E = 1.0
    ep_pnl = np.zeros(nsy); ep_E = np.zeros(nsy); ep_start = [None] * nsy
    episodes = []; psym = np.zeros(nsy)
    for d in range(nd):
        day_p = np.zeros(nsy)
        if d > 0:
            for j in range(nsy):
                o = O[d, j]; pc = C[d - 1, j]
                if not np.isfinite(o):
                    continue
                u = units[j]; w = (u * pc / E) if u > 0 else 0.0; tgt = u
                wj = want[d - 1, j]; t_w = tw[d - 1, j]
                if wj == 0:
                    tgt = 0.0
                elif not np.isfinite(t_w) or t_w <= 0:
                    tgt = u
                elif u == 0:
                    tgt = t_w * E / o
                elif rebal is not None and rebal[d - 1]:
                    tgt = t_w * E / o
                elif band is not None and (w < band[0] or w > band[1]):
                    tgt = t_w * E / o
                elif w > cap:
                    tgt = cap * E / o
                # overnight gap pnl on old units
                if u > 0 and not carry:
                    day_p[j] += u * (o - pc)
                du = tgt - u
                if du != 0:
                    c = abs(du) * o * (cs + (cp if carry else 0.0))
                    day_p[j] -= c
                    if u == 0:
                        ep_pnl[j] = 0.0; ep_E[j] = E; ep_start[j] = d
                units[j] = tgt
                # intraday pnl on new units
                if tgt > 0 and not carry:
                    day_p[j] += tgt * (C[d, j] - o)
                if carry and tgt > 0:
                    day_p[j] += tgt * F[d, j]
                ep_pnl[j] += day_p[j]
                if u > 0 and tgt == 0:
                    episodes.append((SYMS[j], days[ep_start[j]], days[d], ep_pnl[j] / ep_E[j]))
        E = E + day_p.sum(); eq[d] = E; psym += day_p
    for j in range(nsy):
        if units[j] > 0:
            episodes.append((SYMS[j], days[ep_start[j]], days[nd - 1], ep_pnl[j] / ep_E[j]))
    ret = pd.Series(np.diff(np.concatenate([[1.0], eq])) / np.concatenate([[1.0], eq[:-1]]), index=days)
    ep = pd.DataFrame(episodes, columns=['sym', 'et', 'xt', 'pnl'])
    return ret, ep


def ep_metrics(ret, ep, start, end):
    r = ret[(ret.index >= start) & (ret.index < end)]
    e = ep[(ep.et >= start) & (ep.et < end)]
    m = metrics(r)
    m['trades'] = len(e)
    if len(e):
        g = e.loc[e.pnl > 0, 'pnl'].sum(); b = -e.loc[e.pnl < 0, 'pnl'].sum()
        m['pf'] = round(float(g / b), 3) if b > 0 else float('inf')
        m['win_pct'] = round(100 * float((e.pnl > 0).mean()), 1)
        m['per_sym_pnl_pct'] = {s: round(100 * float(x), 2) for s, x in e.groupby('sym').pnl.sum().items()}
        m['per_sym_trades'] = {s: int(x) for s, x in e.groupby('sym').size().items()}
    return m


# ---------------- family definitions
def grid_f1b():
    return [dict(L=L) for L in (20, 50, 100, 200)]


def build_f1b(cfg, end):
    days, O, C = _panel(end)
    want = (C > C.rolling(cfg['L']).mean()).astype(float).values
    vol = C.pct_change().rolling(30).std() * np.sqrt(365)
    tw = np.minimum(0.25, 0.10 / vol.values)
    want[~np.isfinite(tw)] = 0
    return dict(want=want, tw=tw)


def grid_f3b():
    return [dict(L=L) for L in (7, 14, 30, 60, 90)]


def build_f3b(cfg, end, k=2, w=0.25):
    days, O, C = _panel(end)
    R = (C / C.shift(cfg['L']) - 1).values
    sunday = (days.dayofweek == 6)
    want = np.zeros(R.shape); cur = np.zeros(R.shape[1])
    for i in range(len(days)):
        if sunday[i]:
            r = R[i]; cur = np.zeros(R.shape[1])
            ok = np.isfinite(r)
            for j in [j for j in np.argsort(-np.where(ok, r, -np.inf)) if ok[j]][:k]:
                if r[j] > 0:
                    cur[j] = 1
        want[i] = cur
    return dict(want=want, tw=np.full(R.shape, w), rebal=np.asarray(sunday))


def grid_f6c():
    return [dict(lb=lb, ent=e, ext=x) for lb in (9, 21) for e in (0.10, 0.20) for x in (0.0, 0.05)]


def build_f6c(cfg, end, leg=0.125):
    days, O, C = _panel(end)
    want = np.zeros(C.shape)
    close_t = pd.DataFrame({'close_time': days + pd.Timedelta(days=1)})
    for j, s in enumerate(SYMS):
        f = load_funding(s, end + pd.Timedelta(seconds=1))
        ff = pd.DataFrame({'close_time': f['t'], 'm': f['rate'].rolling(cfg['lb']).mean() * 1095})
        m = pd.merge_asof(close_t, ff, on='close_time')['m'].values
        cur = 0
        for i in range(len(days)):
            if np.isfinite(m[i]):
                if cur == 0 and m[i] > cfg['ent']:
                    cur = 1
                elif cur == 1 and m[i] < cfg['ext']:
                    cur = 0
            want[i, j] = cur
    return dict(want=want, tw=np.full(C.shape, leg), carry=True, band=(0.10, 0.15), cap=9.9)


DFAM = {'F1b': (grid_f1b, build_f1b, T0), 'F3b': (grid_f3b, build_f3b, T0),
        'F6c': (grid_f6c, build_f6c, pd.Timestamp('2019-09-10', tz='UTC'))}

if __name__ == '__main__':
    import sys, json
    for name in sys.argv[1:]:
        grid, build, start = DFAM[name]; rows = []
        for k, cfg in enumerate(grid()):
            kw = build(cfg, SEL_END)
            res = {'family': name, 'id': f'{name}-{k:02d}', 'cfg': cfg}
            for sc in ('cons', 'norm', 'stress'):
                ret, ep = sim_daily(end=SEL_END, scen=sc, **kw)
                res[sc] = ep_metrics(ret, ep, start, SEL_END)
                if sc == 'cons':
                    r = ret[ret.index >= start]
                    res['sr_daily'] = float(r.mean() / r.std()); r.to_csv(f'{RES}/ret_sel_{res["id"]}.csv')
            c = res['cons']; rows.append(res)
            print(f"{res['id']} {json.dumps(cfg)} | n={c['trades']} net={c['net_pct']} cagr={c['cagr_pct']} dd={c['maxdd_pct']} sh={c['sharpe']} "
                  f"pf={c.get('pf')} posY={c['pos_years']} norm={res['norm']['sharpe']} stress={res['stress']['sharpe']} yrs={c['years']} sym={c.get('per_sym_pnl_pct')}")
        json.dump(rows, open(f'{RES}/sel_{name}.json', 'w'), indent=1, default=str)
