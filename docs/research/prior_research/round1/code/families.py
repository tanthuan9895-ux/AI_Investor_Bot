"""Strategy families: grids and trade generators. gen(cfg, end) -> list of trades (all symbols)."""
import itertools
import numpy as np
import pandas as pd
from common import *

FUND_T0 = pd.Timestamp('2019-09-10', tz='UTC')


# ---------------- F1 TSMOM daily
def grid_f1():
    return [dict(L=L, sig=s, ls=ls) for L in (20, 50, 100, 200) for s in ('ROC', 'SMA') for ls in (0, 1)]


def gen_f1(cfg, end):
    out = []
    for sym in SYMS:
        d = load(sym, '1d', end); c = d['close']
        x = c / c.shift(cfg['L']) - 1 if cfg['sig'] == 'ROC' else c / c.rolling(cfg['L']).mean() - 1
        sig = np.sign(x.fillna(0).values)
        if not cfg['ls']:
            sig = np.maximum(sig, 0)
        vol = c.pct_change().rolling(30).std() * np.sqrt(365)
        out += trades_from_signal(d, sym, sig, vt_size(vol), perp_start(sym) if cfg['ls'] else None)
    return out


# ---------------- F2 Donchian
def grid_f2():
    return [dict(tf=tf, N=N, exit=e, ls=ls) for tf in ('1d', '4h') for N in (20, 55, 100) for e in ('CH', 'TR') for ls in (0, 1)]


def gen_f2(cfg, end):
    out = []; N = cfg['N']; M = N // 2
    for sym in SYMS:
        d = load(sym, cfg['tf'], end); c = d['close']
        hh = d['high'].rolling(N).max().shift(1); ll = d['low'].rolling(N).min().shift(1)
        lsig = (c > hh).values; ssig = (c < ll).values
        kw = {}
        if cfg['exit'] == 'CH':
            xl = d['low'].rolling(M).min().shift(1); xh = d['high'].rolling(M).max().shift(1)
            sd = np.where(lsig, c - xl, xh - c)
            kw = dict(exit_long=(c < xl).values, exit_short=(c > xh).values)
        else:
            a = (3 * atr(d, 20)).values
            sd = a; kw = dict(trail=a)
        out += run_engine(d, sym, lsig, ssig if cfg['ls'] else None, stop_dist=np.asarray(sd, float),
                          allow_short_from=perp_start(sym) if cfg['ls'] else None, **kw)
    return out


# ---------------- F3 cross-sectional rotation
def grid_f3():
    return [dict(L=L, k=k, absf=a) for L in (7, 14, 30, 60, 90) for k in (1, 2) for a in (0, 1)]


def gen_f3(cfg, end, alloc=0.5):
    ds = {s: load(s, '1d', end) for s in SYMS}
    idx = ds['BTCUSDT']['open_time']
    C = pd.DataFrame({s: ds[s].set_index('open_time')['close'].reindex(idx) for s in SYMS})
    R = C / C.shift(cfg['L']) - 1
    sunday = (idx.dt.dayofweek == 6).values
    W = pd.DataFrame(np.nan, index=idx, columns=SYMS)
    Rv = R.values
    for i in np.flatnonzero(sunday):
        r = Rv[i]; w = np.zeros(len(SYMS))
        ok = np.isfinite(r)
        if ok.any():
            order = [j for j in np.argsort(-np.where(ok, r, -np.inf)) if ok[j]][:cfg['k']]
            for j in order:
                if (not cfg['absf']) or r[j] > 0:
                    w[j] = 1
        W.iloc[i] = w
    W = W.ffill().fillna(0)
    out = []
    for s in SYMS:
        d = ds[s]
        sig = W[s].reindex(d['open_time']).fillna(0).values
        out += trades_from_signal(d, s, sig, np.full(len(d), alloc / cfg['k']))
    return out


# ---------------- F4 mean reversion
def grid_f4():
    return [dict(tf=tf, Z=Z, filt=f, exit=e, ls=ls) for tf in ('1h', '4h') for Z in (2, 3) for f in (0, 1) for e in ('A', 'B') for ls in (0, 1)]


def trend_flag(sym, df, end, n=200):
    dd = load(sym, '1d', end)
    dd = pd.DataFrame({'close_time': dd['close_time'], 'up': (dd['close'] > dd['close'].rolling(n).mean()).astype(float),
                       'dn': (dd['close'] < dd['close'].rolling(n).mean()).astype(float)})
    m = asof_daily(df, dd, ['up', 'dn']).fillna(0)
    return m['up'].values > 0, m['dn'].values > 0


def gen_f4(cfg, end, **kw):
    out = []
    tm, mb = (1.0, 12) if cfg['exit'] == 'A' else (2.0, 24)
    for sym in SYMS:
        d = load(sym, cfg['tf'], end); c = d['close']
        z = ((c - c.rolling(20).mean()) / c.rolling(20).std()).values
        a = atr(d, 14).values
        lsig = z < -cfg['Z']; ssig = z > cfg['Z']
        if cfg['filt']:
            up, dn = trend_flag(sym, d, end)
            lsig &= up; ssig &= dn
        out += run_engine(d, sym, lsig, ssig if cfg['ls'] else None, stop_dist=2 * a, tgt_dist=tm * a, max_bars=mb,
                          allow_short_from=perp_start(sym) if cfg['ls'] else None, **kw)
    return out


# ---------------- F5 squeeze breakout
def grid_f5():
    return [dict(tf=tf, q=q, exit=e, ls=ls) for tf in ('4h', '1d') for q in (0.10, 0.25) for e in ('BR', 'MA') for ls in (0, 1)]


def gen_f5(cfg, end):
    out = []
    for sym in SYMS:
        d = load(sym, cfg['tf'], end); c = d['close']
        ma = c.rolling(20).mean(); sd = c.rolling(20).std()
        width = 4 * sd / ma
        pct = width.rolling(120).rank(pct=True)
        sq = ((pct <= cfg['q']).astype(float).shift(1).rolling(5).max() > 0).values
        a = atr(d, 14).values
        lsig = sq & (c > ma + 2 * sd).values; ssig = sq & (c < ma - 2 * sd).values
        if cfg['exit'] == 'BR':
            kw = dict(tgt_dist=4 * a, max_bars=40)
        else:
            kw = dict(exit_long=(c < ma).values, exit_short=(c > ma).values)
        out += run_engine(d, sym, lsig, ssig if cfg['ls'] else None, stop_dist=2 * a,
                          allow_short_from=perp_start(sym) if cfg['ls'] else None, **kw)
    return out


# ---------------- F6a funding directional
def grid_f6a():
    rules = [('S', 0.0003), ('S', 0.0005), ('S', 0.001), ('LN', -0.0001), ('LN', -0.0003), ('LP', 0.0003), ('LP', 0.0005)]
    return [dict(rule=r, thr=t, hold=h) for r, t in rules for h in (24, 72)]


def fund_feature(sym, df, k):
    f = load_funding(sym)
    ff = pd.DataFrame({'close_time': f['t'], 'fm': f['rate'].rolling(k).mean()})
    return pd.merge_asof(df[['close_time']], ff, on='close_time')['fm'].values


def gen_f6a(cfg, end):
    out = []
    for sym in SYMS:
        d = load(sym, '1h', end)
        fm = fund_feature(sym, d, 3)
        at = d['close_time'].dt.hour.isin([0, 8, 16]).values & np.isfinite(fm)
        vol = asof_daily(d, daily_vol_ann(sym, end), ['vol'])['vol'].values
        size = vt_size(vol)
        z = np.zeros(len(d), bool)
        if cfg['rule'] == 'S':
            ls, ss = z, at & (fm > cfg['thr'])
        elif cfg['rule'] == 'LN':
            ls, ss = at & (fm < cfg['thr']), z
        else:
            ls, ss = at & (fm > cfg['thr']), z
        out += run_engine(d, sym, ls, ss, max_bars=cfg['hold'], size=size, allow_short_from=perp_start(sym))
    return out


# ---------------- F6b funding carry (delta neutral)
def grid_f6b():
    return [dict(lb=lb, ent=e, ext=x) for lb in (9, 21) for e in (0.10, 0.15, 0.20) for x in (0.0, 0.05)]


def gen_f6b(cfg, end, leg=0.125):
    out = []
    for sym in SYMS:
        d = load(sym, '1h', end)
        m = fund_feature(sym, d, cfg['lb']) * 1095
        at = d['close_time'].dt.hour.isin([0, 8, 16]).values & np.isfinite(m)
        st = np.zeros(len(d)); cur = 0
        idx = np.flatnonzero(at); prev = 0
        for i in idx:
            st[prev:i] = cur
            if cur == 0 and m[i] > cfg['ent']:
                cur = 1
            elif cur == 1 and m[i] < cfg['ext']:
                cur = 0
            prev = i
        st[prev:] = cur
        size = np.full(len(d), leg)
        out += trades_from_signal(d, sym, st, size)
        out += trades_from_signal(d, sym, -st, size, perp_start(sym))
    return out


FAMILIES = {
    'F1': (grid_f1, gen_f1, T0), 'F2': (grid_f2, gen_f2, T0), 'F3': (grid_f3, gen_f3, T0), 'F4': (grid_f4, gen_f4, T0),
    'F5': (grid_f5, gen_f5, T0), 'F6a': (grid_f6a, gen_f6a, FUND_T0), 'F6b': (grid_f6b, gen_f6b, FUND_T0),
}
