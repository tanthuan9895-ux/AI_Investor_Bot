"""research2 core: data panels, causal indicators, daily long/short portfolio simulator, metrics."""
import os
from statistics import NormalDist
import numpy as np
import pandas as pd

BASE = '/private/tmp/claude-501/s/016935947564/scratchpad/research2'
DATA = os.path.join(BASE, 'data'); RES = os.path.join(BASE, 'results')
SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']
COST = {'cons': {'spot': 0.00205, 'perp': 0.00155}, 'norm': {'spot': 0.0013, 'perp': 0.0008},
        'stress': {'spot': 0.00205 * 1.5, 'perp': 0.00155 * 1.5}, 'zero': {'spot': 0.0, 'perp': 0.0}}
TS = lambda s: pd.Timestamp(s, tz='UTC')
T0 = TS('2017-08-17'); DEV_END = TS('2023-01-01'); FULL_END = TS('2026-12-22')  # ends exclusive
NS_DAY = 86400 * 10**9
LIQ = 0.95   # 1x isolated short: liquidated when perp high >= entry*(1+LIQ); whole margin (=entry notional) is lost


class Panel:
    """Daily panel truncated at `end` (exclusive). Nothing after `end` is ever loaded into it."""
    def __init__(self, end):
        self.end = end
        self.days = pd.date_range(T0, end - pd.Timedelta(days=1), freq='D')
        def rd(path):
            d = pd.read_csv(path); d['open_time'] = pd.to_datetime(d['open_time'], utc=True, format='ISO8601')
            return d.drop_duplicates('open_time').set_index('open_time').sort_index()
        sp = {k: {} for k in 'ohlc'}; pp = {k: {} for k in 'ohlc'}
        for s in SYMS:
            d = rd(f'{DATA}/{s}_1d.csv'); p = rd(f'{DATA}/perp/{s}_perp_1d.csv')
            for k, col in zip('ohlc', ['open', 'high', 'low', 'close']):
                sp[k][s] = d[col].reindex(self.days); pp[k][s] = p[col].reindex(self.days)
        self.O, self.H, self.L, self.C = [pd.DataFrame(sp[k]) for k in 'ohlc']
        self.PO, self.PH, self.PL, self.PC = [pd.DataFrame(pp[k]) for k in 'ohlc']
        assert not self.C.loc[self.C.apply(lambda c: c.first_valid_index()).max():].isna().any().any(), 'gap in spot data'
        # funding: FU[d, s] = sum(rate * mark) stamped in (day d 00:00, day d+1 00:00]; fstart = first funding record
        self.FU = np.zeros((len(self.days), len(SYMS))); self.FR = np.zeros_like(self.FU); self.fstart = []
        self.fund_raw = {}
        for j, s in enumerate(SYMS):
            f = pd.read_csv(f'{DATA}/{s}_funding.csv')
            f['t'] = pd.to_datetime(f['funding_time'], utc=True, format='ISO8601').dt.floor('s')
            f = f.sort_values('t').drop_duplicates('t')
            f = f[f['t'] <= end].reset_index(drop=True)
            self.fstart.append(f['t'].iloc[0])
            tn = f['t'].dt.tz_localize(None).values.astype('datetime64[ns]').astype('int64')
            di = ((tn - 1 - T0.value) // NS_DAY).astype(int)
            px = f['mark_price'].astype(float).values
            fb = self.PC[s].ffill().values  # fallback mark = last perp close of that day (early records have no mark)
            ok = (di >= 0) & (di < len(self.days))
            px = np.where(np.isfinite(px), px, np.nan)
            pxf = np.where(np.isfinite(px[ok]), px[ok], fb[di[ok]])
            pxf = np.where(np.isfinite(pxf), pxf, self.C[s].values[di[ok]])
            np.add.at(self.FU[:, j], di[ok], f['funding_rate'].values[ok] * pxf)
            np.add.at(self.FR[:, j], di[ok], f['funding_rate'].values[ok])
            self.fund_raw[s] = f[['t', 'funding_rate']]
        self.vol = self.C.pct_change(fill_method=None).rolling(30).std() * np.sqrt(365)

    def sma(self, n):
        return self.C.rolling(n).mean()

    def tw(self, cap=0.25, tgt=0.10):
        return np.minimum(cap, tgt / self.vol.values)

    def fund_ann(self, n=21):
        """Mean of the last n published funding rates (annualised) known at each daily close. [d, s]"""
        ct = pd.DataFrame({'t': self.days + pd.Timedelta(days=1)})
        out = np.full((len(self.days), len(SYMS)), np.nan)
        for j, s in enumerate(SYMS):
            f = self.fund_raw[s]
            ff = pd.DataFrame({'t': f['t'], 'm': f['funding_rate'].rolling(n).mean() * 1095})
            out[:, j] = pd.merge_asof(ct, ff, on='t')['m'].values
        return out

    def short_ok(self):
        """[d, s] True if at close of day d the perp exists (funding history started, perp bar for d+1 exists)."""
        ok = np.zeros((len(self.days), len(SYMS)), bool)
        po = self.PO.values
        for j in range(len(SYMS)):
            ok[:-1, j] = np.isfinite(po[1:, j]) & (self.days[1:] >= self.fstart[j])
        return ok


def sim(P, el, xl, es=None, xs=None, twl=None, tws=None, scen='cons', cap=0.25, trim=True,
        s_stop=None, s_stop_px=None, s_tgt_mult=None, s_maxdays=None, l_maxdays=None,
        hypo_short=False, start=None):
    """Daily long(spot)/short(1x perp) portfolio simulator.
    el/xl/es/xs: bool [d, s] decided at the close of day d, executed at the open of day d+1 (taker).
      el/es = entry condition (state or event), xl/xs = exit condition. Long has priority if both entries are true.
      A position closed by a signal can be reversed at the same open.
    twl/tws: entry notional as fraction of equity (equity marked at the decision close).
    trim: if |notional|/equity > cap at a daily close -> trimmed to cap at next open.
    Shorts: filled/marked on perp prices, funding credited for every full day held (shorts receive positive funding;
      the funding of the day a stop triggers is not credited/debited), liquidation at entry*(1+LIQ) with loss of margin.
    s_stop: fixed fraction above entry; s_stop_px: [d, s] absolute stop price decided at the signal close.
      Stops are intrabar on the perp high; gap through the stop at an open fills at the open. Stop before target.
    s_tgt_mult: target at entry - mult*(stop-entry). s_maxdays / l_maxdays: time exit at the next open after n days held.
    After a stop/target/time/liquidation exit the entry condition must turn False once before a new entry (re-arm).
    hypo_short: DIAGNOSTIC ONLY - shorts on spot prices, zero funding, allowed before the perp existed."""
    days = P.days; nd, nsy = P.C.shape
    O = P.O.values; C = P.C.values
    if hypo_short:
        SO, SH, SL, SC = P.O.values, P.H.values, P.L.values, P.C.values; FU = np.zeros_like(P.FU)
        sok = np.isfinite(np.vstack([O[1:], np.full((1, nsy), np.nan)]))
    else:
        SO, SH, SL, SC = P.PO.values, P.PH.values, P.PL.values, P.PC.values; FU = P.FU; sok = P.short_ok()
    cs = COST[scen]['spot']; cp = COST[scen]['perp']
    if es is None: es = np.zeros((nd, nsy), bool); xs = es
    if tws is None: tws = twl
    d0 = 1 if start is None else max(1, int((start - T0).days))
    pos = np.zeros(nsy, int); units = np.zeros(nsy); ep = np.zeros(nsy); stop = np.full(nsy, np.inf); tgt = np.full(nsy, -np.inf)
    age = np.zeros(nsy, int); armL = np.ones(nsy, bool); armS = np.ones(nsy, bool)
    epnl = np.zeros(nsy); eE = np.ones(nsy); est = np.zeros(nsy, int); efund = np.zeros(nsy)
    E = 1.0; eq = np.ones(nd); pl = np.zeros(nd); ps = np.zeros(nd); pf = np.zeros(nd); wl = np.zeros(nd); ws = np.zeros(nd); to = np.zeros(nd)
    psym = np.zeros((nd, nsy)); episodes = []; nliq = 0

    def close_ep(j, d, reason):
        episodes.append((SYMS[j], pos[j], days[est[j]], days[d], epnl[j] / eE[j], reason, efund[j] / eE[j], d - est[j]))

    for d in range(d0, nd):
        dayL = 0.0; dayS = 0.0; dayF = 0.0; trade = 0.0
        for j in range(nsy):
            pc = C[d - 1, j]
            if not np.isfinite(pc):
                continue
            p = 0.0
            dn = pos[j]; u = units[j]
            # ---- overnight gap on existing position
            if dn > 0: p += u * (O[d, j] - pc)
            elif dn < 0: p += -u * (SO[d, j] - SC[d - 1, j])
            # ---- re-arm
            if not el[d - 1, j]: armL[j] = True
            if not es[d - 1, j]: armS[j] = True
            # ---- decisions from close d-1, executed at open d
            reason = None
            if dn > 0 and (xl[d - 1, j] or (l_maxdays is not None and age[j] >= l_maxdays)):
                reason = 'sig' if xl[d - 1, j] else 'time'
            if dn < 0 and (xs[d - 1, j] or (s_maxdays is not None and age[j] >= s_maxdays)):
                reason = 'sig' if xs[d - 1, j] else 'time'
            if dn < 0 and reason is None and SO[d, j] >= stop[j]:
                reason = 'stop'   # gap through the stop: filled at the open
            if reason is not None:
                px = O[d, j] if dn > 0 else SO[d, j]
                c = u * px * (cs if dn > 0 else cp); p -= c; trade += u * px
                epnl[j] += p; 
                if dn > 0: dayL += p
                else: dayS += p
                psym[d, j] += p; p = 0.0
                close_ep(j, d, reason)
                if reason != 'sig':
                    if dn > 0: armL[j] = False
                    else: armS[j] = False
                pos[j] = 0; units[j] = 0.0; dn = 0; u = 0.0
            if dn == 0:
                newd = 0
                if el[d - 1, j] and armL[j] and np.isfinite(twl[d - 1, j]) and twl[d - 1, j] > 0 and not xl[d - 1, j]:
                    newd = 1
                elif es[d - 1, j] and armS[j] and sok[d - 1, j] and np.isfinite(tws[d - 1, j]) and tws[d - 1, j] > 0 and not xs[d - 1, j]:
                    newd = -1
                if newd != 0:
                    px = O[d, j] if newd > 0 else SO[d, j]
                    f = twl[d - 1, j] if newd > 0 else tws[d - 1, j]
                    u = f * E / px; c = u * px * (cs if newd > 0 else cp); p -= c; trade += u * px
                    pos[j] = newd; units[j] = u; ep[j] = px; age[j] = 0; est[j] = d; eE[j] = E; epnl[j] = 0.0; efund[j] = 0.0
                    stop[j] = np.inf; tgt[j] = -np.inf
                    if newd < 0:
                        if s_stop is not None: stop[j] = px * (1 + s_stop)
                        if s_stop_px is not None and np.isfinite(s_stop_px[d - 1, j]):
                            stop[j] = min(stop[j], max(s_stop_px[d - 1, j], px * 1.005))
                        if s_tgt_mult is not None and np.isfinite(stop[j]): tgt[j] = px - s_tgt_mult * (stop[j] - px)
                    dn = newd
            elif trim:
                mk = pc if dn > 0 else SC[d - 1, j]
                if u * mk / E > cap:
                    px = O[d, j] if dn > 0 else SO[d, j]
                    nu = cap * E / mk; du = u - nu
                    c = du * px * (cs if dn > 0 else cp); p -= c; trade += du * px
                    units[j] = nu; u = nu
            # ---- intraday
            if dn > 0:
                p += u * (C[d, j] - O[d, j]); age[j] += 1
                epnl[j] += p; dayL += p; psym[d, j] += p
            elif dn < 0:
                liq = ep[j] * (1 + LIQ); xpx = None; reason = None
                if SH[d, j] >= min(stop[j], liq):
                    if stop[j] <= liq: xpx = stop[j]; reason = 'stop'
                    else: xpx = ep[j] * 2.0; reason = 'liq'; nliq += 1
                elif SL[d, j] <= tgt[j]:
                    xpx = tgt[j]; reason = 'tgt'
                if xpx is not None:
                    p += -u * (xpx - SO[d, j]) - u * xpx * cp; trade += u * xpx
                    epnl[j] += p; dayS += p; psym[d, j] += p
                    close_ep(j, d, reason); pos[j] = 0; units[j] = 0.0; armS[j] = False
                else:
                    fd = u * FU[d, j]
                    p += -u * (SC[d, j] - SO[d, j]) + fd; age[j] += 1
                    epnl[j] += p; efund[j] += fd; dayS += p; dayF += fd; psym[d, j] += p
        pl[d] = dayL / E; ps[d] = dayS / E; pf[d] = dayF / E; to[d] = trade / E
        psym[d] /= E
        E = E + dayL + dayS; eq[d] = E
        for j in range(nsy):
            if pos[j] > 0: wl[d] += units[j] * C[d, j] / E
            elif pos[j] < 0: ws[d] += units[j] * SC[d, j] / E
    for j in range(nsy):
        if pos[j] != 0: close_ep(j, nd - 1, 'eod')
    ret = pd.Series(np.diff(np.concatenate([[1.0], eq])) / np.concatenate([[1.0], eq[:-1]]), index=days)
    D = pd.DataFrame({'ret': ret.values, 'pl': pl, 'ps': ps, 'fund': pf, 'wl': wl, 'ws': ws, 'to': to}, index=days)
    for j, s in enumerate(SYMS): D['p_' + s] = psym[:, j]
    ep_df = pd.DataFrame(episodes, columns=['sym', 'dir', 'et', 'xt', 'pnl', 'reason', 'fund', 'days'])
    return D, ep_df, nliq


# ---------------------------------------------------------------- metrics
def mret(ret):
    ret = pd.Series(ret)
    eq = (1 + ret).cumprod(); yrs = len(ret) / 365.0; net = eq.iloc[-1] - 1; sd = ret.std()
    return {'net': round(100 * net, 1), 'cagr': round(100 * ((1 + net) ** (1 / yrs) - 1), 1) if net > -1 else -100.0,
            'dd': round(100 * (eq / eq.cummax().clip(lower=1.0) - 1).min(), 1),
            'sh': round(float(ret.mean() / sd * np.sqrt(365)), 2) if sd > 0 else 0.0}


def years(ret):
    by = (1 + ret).groupby(ret.index.year).prod() - 1
    return {int(k): round(100 * v, 1) for k, v in by.items()}


def summarize(D, ep, start, end):
    d = D[(D.index >= start) & (D.index < end)]; e = ep[(ep.et >= start) & (ep.et < end)]
    m = mret(d['ret']); y = years(d['ret']); m['years'] = y
    m['posy'] = f"{sum(v > 0 for v in y.values())}/{len(y)}"
    m['n'] = len(e); m['nL'] = int((e.dir > 0).sum()); m['nS'] = int((e.dir < 0).sum())
    if len(e):
        g = e.loc[e.pnl > 0, 'pnl'].sum(); b = -e.loc[e.pnl < 0, 'pnl'].sum()
        m['pf'] = round(float(g / b), 2) if b > 0 else 99.0
        m['win'] = round(100 * float((e.pnl > 0).mean()), 1)
    # long / short books: sum of daily contributions (fractions of equity) and stand-alone Sharpe of each stream
    for k, nm in (('pl', 'L'), ('ps', 'S')):
        x = d[k]; m[nm + '_sum'] = round(100 * float(x.sum()), 1)
        m[nm + '_sh'] = round(float(x.mean() / x.std() * np.sqrt(365)), 2) if x.std() > 0 else 0.0
    m['fund_sum'] = round(100 * float(d['fund'].sum()), 2)
    m['expoL'] = round(float(d['wl'].mean()), 3); m['expoS'] = round(float(d['ws'].mean()), 3)
    m['timeL'] = round(float((d['wl'] > 0).mean()), 3); m['timeS'] = round(float((d['ws'] > 0).mean()), 3)
    m['turnover_yr'] = round(float(d['to'].sum() / (len(d) / 365.0)), 1)
    m['sym'] = {s[:3]: round(100 * float(d['p_' + s].sum()), 1) for s in SYMS}
    m['sr_daily'] = float(d['ret'].mean() / d['ret'].std()) if d['ret'].std() > 0 else 0.0
    return m


def underwater(ret):
    eq = (1 + ret).cumprod(); peak = eq.cummax(); uw = eq < peak
    best = cur = 0
    for v in uw.values:
        cur = cur + 1 if v else 0; best = max(best, cur)
    return best


def block_boot_sharpe(ret, block=7, reps=2000, seed=1):
    r = np.asarray(ret, float); n = len(r); nb = n // block
    B = r[:nb * block].reshape(nb, block); rng = np.random.default_rng(seed)
    out = np.empty(reps)
    for i in range(reps):
        x = B[rng.integers(0, nb, nb)].ravel(); out[i] = x.mean() / x.std() * np.sqrt(365)
    return [round(float(q), 2) for q in np.percentile(out, [2.5, 50, 97.5])]


_N = NormalDist()


def psr(ret, sr0=0.0):
    r = np.asarray(ret, float); T = len(r); sr = r.mean() / r.std(ddof=1); z = (r - r.mean()) / r.std(ddof=0)
    g3 = (z ** 3).mean(); g4 = (z ** 4).mean()
    den = np.sqrt(max(1e-12, 1 - g3 * sr + (g4 - 1) / 4 * sr ** 2))
    return _N.cdf((sr - sr0) * np.sqrt(T - 1) / den), sr


def dsr(ret, n_trials, var_sr):
    em = 0.5772156649
    sr0 = np.sqrt(var_sr) * ((1 - em) * _N.inv_cdf(1 - 1 / n_trials) + em * _N.inv_cdf(1 - 1 / (n_trials * np.e)))
    p, sr = psr(ret, sr0)
    return {'dsr': round(p, 3), 'sr_ann': round(float(sr * np.sqrt(365)), 2), 'sr0_ann': round(float(sr0 * np.sqrt(365)), 2), 'N': n_trials}


def bh_ew(P, start, end):
    R = P.C.pct_change(fill_method=None)
    r = R.mean(axis=1, skipna=True).fillna(0.0)
    return r[(r.index >= start) & (r.index < end)]
