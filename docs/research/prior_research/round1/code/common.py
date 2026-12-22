"""Common research library: data, execution engine, portfolio simulation, metrics."""
import os
from statistics import NormalDist
import numpy as np
import pandas as pd

BASE = '/private/tmp/claude-501/s/016935947564/scratchpad/research'
DATA = os.path.join(BASE, 'data')
RES = os.path.join(BASE, 'results')
SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']
COST = {
    'cons': {'spot': 0.00205, 'perp': 0.00155},
    'norm': {'spot': 0.0013, 'perp': 0.0008},
    'stress': {'spot': 0.00205 * 1.5, 'perp': 0.00155 * 1.5},
}
MAKER = {'spot': 0.0010, 'perp': 0.0002}  # maker side: fee only
T0 = pd.Timestamp('2017-08-17', tz='UTC')
SEL_END = pd.Timestamp('2024-01-01', tz='UTC')   # exclusive
VAL_END = pd.Timestamp('2026-07-01', tz='UTC')   # exclusive
TFD = {'1h': pd.Timedelta(hours=1), '4h': pd.Timedelta(hours=4), '1d': pd.Timedelta(days=1)}
NS_DAY = 86400 * 10**9

_cache = {}


def load(sym, tf, end=VAL_END):
    key = (sym, tf)
    if key not in _cache:
        df = pd.read_csv(os.path.join(DATA, f'{sym}_{tf}.csv'))
        df['open_time'] = pd.to_datetime(df['open_time'], utc=True, format='ISO8601')
        df = df.sort_values('open_time').drop_duplicates('open_time').reset_index(drop=True)
        df['close_time'] = df['open_time'] + TFD[tf]
        _cache[key] = df
    df = _cache[key]
    return df[df['close_time'] <= end].reset_index(drop=True)


def load_funding(sym, end=VAL_END):
    key = (sym, 'f')
    if key not in _cache:
        f = pd.read_csv(os.path.join(DATA, f'{sym}_funding.csv'))
        f['t'] = pd.to_datetime(f['funding_time'], utc=True, format='ISO8601').dt.floor('s')
        f = f.sort_values('t').drop_duplicates('t').reset_index(drop=True)
        h = load(sym, '1h')
        px = pd.merge_asof(f[['t']], h[['open_time', 'open']], left_on='t', right_on='open_time')['open']
        f['px'] = f['mark_price'].astype(float).fillna(px)
        _cache[key] = f[['t', 'funding_rate', 'px']].rename(columns={'funding_rate': 'rate'})
    f = _cache[key]
    return f[f['t'] < end].reset_index(drop=True)


def perp_start(sym):
    return load_funding(sym)['t'].iloc[0]


def ns(ts):
    """tz-aware Series/Index -> int64 ns array"""
    return pd.DatetimeIndex(ts).tz_convert('UTC').tz_localize(None).values.astype('datetime64[ns]').astype('int64')


def atr(df, n=14):
    pc = df['close'].shift(1)
    tr = pd.concat([df['high'] - df['low'], (df['high'] - pc).abs(), (df['low'] - pc).abs()], axis=1).max(axis=1)
    return tr.rolling(n).mean()


def daily_vol_ann(sym, end, n=30):
    """Series indexed by daily close_time: annualised vol of last n daily returns."""
    d = load(sym, '1d', end)
    v = d['close'].pct_change().rolling(n).std() * np.sqrt(365)
    return pd.DataFrame({'close_time': d['close_time'], 'vol': v})


def asof_daily(df, daily, cols):
    """Attach to intraday df (by close_time) the last daily values whose bar is already closed."""
    m = pd.merge_asof(df[['close_time']], daily[['close_time'] + cols], on='close_time')
    return m[cols]


def vt_size(vol, cap=0.25, tgt=0.10):
    return np.minimum(cap, tgt / np.asarray(vol, dtype=float))


# ---------------------------------------------------------------- trade generators
TR_COLS = ['sym', 'dir', 'et', 'ep', 'xt', 'xp', 'f', 'stop_frac', 'reason', 'in_maker', 'out_maker']


def trades_from_signal(df, sym, sig, size, allow_short_from=None):
    """sig[i] in {-1,0,1}: desired position decided at close of bar i, filled at open[i+1]. size[i]: equity fraction."""
    t = ns(df['open_time']); o = df['open'].values; c = df['close'].values
    sig = np.asarray(sig).astype(int).copy()
    if allow_short_from is None:
        sig[sig < 0] = 0
    else:
        sig[(sig < 0) & (ns(df['close_time']) < allow_short_from.value)] = 0
    n = len(sig)
    chg = np.flatnonzero(np.diff(sig, prepend=0) != 0)
    out = []; cur = 0; ent = None
    for i in chg:
        if i + 1 >= n:
            break
        if cur != 0:
            out.append((sym, cur, ent[0], ent[1], t[i + 1], o[i + 1], ent[2], np.nan, 'sig', 0, 0))
        cur = sig[i]
        if cur != 0:
            f = size[i]
            if not np.isfinite(f) or f <= 0:
                cur = 0
                # treat as no position; re-evaluated only on next signal change
            else:
                ent = (t[i + 1], o[i + 1], f)
    if cur != 0:
        out.append((sym, cur, ent[0], ent[1], t[n - 1], c[n - 1], ent[2], np.nan, 'eod', 0, 0))
    return out


def run_engine(df, sym, long_sig, short_sig=None, stop_dist=None, tgt_dist=None, max_bars=None,
               exit_long=None, exit_short=None, trail=None, size=None, risk=0.005, cap=0.25,
               allow_short_from=None, cooldown=0, limit_off=None, limit_expiry=0):
    """Generic bar engine. Signals at close of bar i; market fill at open[i+1].
    stop_dist/tgt_dist: price distance arrays (at signal bar). trail: array of trailing distances (chandelier from best close).
    exit_long/exit_short: bool arrays -> exit at next open. max_bars: time stop (bars held) -> exit at next open.
    limit_off: optional array of price offsets -> maker entry: buy limit at close[i]-off (sell: close[i]+off), fills only if a
    later bar within limit_expiry bars trades strictly through; fill at limit."""
    t = ns(df['open_time']); o = df['open'].values; h = df['high'].values; l = df['low'].values; c = df['close'].values
    n = len(o)
    ls = np.asarray(long_sig, dtype=bool).copy()
    ss = np.zeros(n, bool) if short_sig is None else np.asarray(short_sig, dtype=bool).copy()
    if allow_short_from is None:
        ss[:] = False
    else:
        ss &= ns(df['close_time']) >= allow_short_from.value
    if stop_dist is not None:
        ok = np.isfinite(stop_dist) & (stop_dist > 0)
        ls &= ok; ss &= ok
    if size is not None:
        ok = np.isfinite(size) & (size > 0)
        ls &= ok; ss &= ok
    ss &= ~ls
    anyidx = np.flatnonzero(ls | ss)
    out = []; ptr = 0
    while True:
        k = np.searchsorted(anyidx, ptr)
        if k >= len(anyidx):
            break
        i = anyidx[k]
        if i + 1 >= n:
            break
        d = 1 if ls[i] else -1
        in_maker = 0
        if limit_off is None:
            e = i + 1; entry = o[e]
        else:
            lim = c[i] - d * limit_off[i]
            e = -1
            for j in range(i + 1, min(n, i + 1 + limit_expiry)):
                if (d > 0 and l[j] < lim) or (d < 0 and h[j] > lim):
                    e = j; break
            if e < 0:
                ptr = i + 1
                continue
            entry = min(lim, o[e]) if d > 0 else max(lim, o[e])
            in_maker = 1
        sd = stop_dist[i] if stop_dist is not None else np.nan
        stop = entry - d * sd if stop_dist is not None else (-np.inf if d > 0 else np.inf)
        tgt = entry + d * tgt_dist[i] if tgt_dist is not None else (np.inf if d > 0 else -np.inf)
        if size is not None:
            f = size[i]
        else:
            f = min(cap, risk / (sd / entry))
        best = entry
        j = e; xp = None; reason = None
        first = True
        while True:
            # intrabar. Maker entry filled inside bar e: stop may still trigger in that bar (conservative), target may not.
            if d > 0:
                if l[j] <= stop:
                    xp = min(stop, o[j]) if not first else stop; reason = 'stop'
                elif h[j] >= tgt and not (first and in_maker):
                    xp = max(tgt, o[j]) if not first else tgt; reason = 'tgt'
            else:
                if h[j] >= stop:
                    xp = max(stop, o[j]) if not first else stop; reason = 'stop'
                elif l[j] <= tgt and not (first and in_maker):
                    xp = min(tgt, o[j]) if not first else tgt; reason = 'tgt'
            if xp is not None:
                xt = t[j]; ptr = j + cooldown
                break
            first = False
            # at close of bar j
            ex = False
            if exit_long is not None and d > 0 and exit_long[j]:
                ex = True
            if exit_short is not None and d < 0 and exit_short[j]:
                ex = True
            if max_bars is not None and j - e + 1 >= max_bars:
                ex = True
            if j + 1 >= n:
                xp = c[j]; xt = t[j]; reason = 'eod'; ptr = n
                break
            if ex:
                xp = o[j + 1]; xt = t[j + 1]; reason = 'sig'; ptr = j + cooldown
                break
            if trail is not None:
                if d > 0:
                    best = max(best, c[j]); stop = max(stop, best - trail[j])
                else:
                    best = min(best, c[j]); stop = min(stop, best + trail[j])
            j += 1
        out.append((sym, d, t[e], entry, xt, xp, f, sd / entry if stop_dist is not None else np.nan, reason, in_maker, 0))
    return out


# ---------------------------------------------------------------- portfolio simulation
_dc = {}


def _daily_close(sym):
    if sym not in _dc:
        d = load(sym, '1d')
        days = pd.date_range(T0, VAL_END - pd.Timedelta(days=1), freq='D')
        s = pd.Series(d['close'].values, index=d['open_time']).reindex(days).ffill()
        _dc[sym] = s.values
    return _dc[sym]


_fc = {}


def _fund_cum(sym):
    if sym not in _fc:
        f = load_funding(sym)
        _fc[sym] = (ns(f['t']), np.concatenate([[0.0], np.cumsum(f['rate'].values * f['px'].values)]))
    return _fc[sym]


def simulate(trades, scen='cons', start=T0, end=SEL_END):
    """Daily mark-to-market compounding portfolio. Returns (daily returns Series, trades DataFrame with net r and pnl)."""
    days = pd.date_range(start, end - pd.Timedelta(days=1), freq='D')
    nd = len(days); d0g = (start - T0).days
    start_ns = start.value
    pnl = np.zeros(nd + 1)
    cost = COST[scen]
    by_day = [[] for _ in range(nd)]
    rows = []
    for tr in trades:
        sym, d, et, ep, xt, xp, f, sf, reason, im, om = tr
        if et < start_ns or et >= end.value:
            continue
        inst = 'spot' if d > 0 else 'perp'
        ci = MAKER[inst] if im else cost[inst]
        co = MAKER[inst] if om else cost[inst]
        a = int((et - start_ns) // NS_DAY); b = int((xt - start_ns) // NS_DAY)
        b = min(b, nd - 1)
        dc = _daily_close(sym)
        marks = np.concatenate([[ep], dc[d0g + a:d0g + b], [xp]])
        v = f * d * np.diff(marks) / ep
        fund = 0.0
        if d < 0:
            ft, cum = _fund_cum(sym)
            bounds = np.concatenate([[et], start_ns + NS_DAY * np.arange(a + 1, b + 1), [xt]])
            cf = cum[np.searchsorted(ft, bounds, side='right')]
            fv = np.diff(cf) / ep
            v = v + f * fv
            fund = fv.sum()
        v[0] -= f * ci
        v[-1] -= f * co * xp / ep
        r = d * (xp / ep - 1) - ci - co * xp / ep + fund
        by_day[a].append(v)
        rows.append((sym, d, et, xt, ep, xp, f, sf, reason, r, f * r, fund))
    eq = np.empty(nd); e = 1.0
    for i in range(nd):
        for v in by_day[i]:
            pnl[i:i + len(v)] += e * v
        e2 = e + pnl[i]
        eq[i] = e2; e = e2
    ret = pd.Series(np.diff(np.concatenate([[1.0], eq])) / np.concatenate([[1.0], eq[:-1]]), index=days)
    tdf = pd.DataFrame(rows, columns=['sym', 'dir', 'et', 'xt', 'ep', 'xp', 'f', 'stop_frac', 'reason', 'r', 'pnl', 'fund'])
    tdf['et'] = pd.to_datetime(tdf['et'], utc=True); tdf['xt'] = pd.to_datetime(tdf['xt'], utc=True)
    return ret, tdf


def metrics(ret, tdf=None):
    eq = (1 + ret).cumprod()
    yrs = len(ret) / 365.0
    net = eq.iloc[-1] - 1
    sd = ret.std()
    m = {
        'net_pct': round(100 * net, 2),
        'cagr_pct': round(100 * ((1 + net) ** (1 / yrs) - 1), 2) if net > -1 else -100,
        'maxdd_pct': round(100 * (eq / eq.cummax().clip(lower=1.0) - 1).min(), 2),
        'sharpe': round(float(ret.mean() / sd * np.sqrt(365)), 3) if sd > 0 else 0.0,
    }
    by = (1 + ret).groupby(ret.index.year).prod() - 1
    m['years'] = {int(k): round(100 * v, 2) for k, v in by.items()}
    m['pos_years'] = f"{int((by > 0).sum())}/{len(by)}"
    if tdf is not None:
        m['trades'] = len(tdf)
        if len(tdf):
            g = tdf.loc[tdf.pnl > 0, 'pnl'].sum(); b = -tdf.loc[tdf.pnl < 0, 'pnl'].sum()
            m['pf'] = round(float(g / b), 3) if b > 0 else float('inf')
            m['win_pct'] = round(100 * float((tdf.pnl > 0).mean()), 1)
            m['avg_r_net_bps'] = round(1e4 * float(tdf.r.mean()), 1)
            if tdf.stop_frac.notna().any():
                m['avg_R'] = round(float((tdf.r / tdf.stop_frac).mean()), 3)
            m['per_sym_pnl_pct'] = {s: round(100 * float(x), 2) for s, x in tdf.groupby('sym').pnl.sum().items()}
            m['per_sym_trades'] = {s: int(x) for s, x in tdf.groupby('sym').size().items()}
            m['exposure_avg_f'] = round(float(tdf.f.mean()), 3)
    return m


def bench(start, end):
    """Buy&hold daily returns for each coin (close-to-close) and daily-rebalanced equal-weight basket of listed coins."""
    days = pd.date_range(start, end - pd.Timedelta(days=1), freq='D')
    d0 = (start - T0).days
    R = {}
    for s in SYMS:
        dc = pd.Series(_daily_close(s), index=pd.date_range(T0, VAL_END - pd.Timedelta(days=1), freq='D'))
        R[s] = dc.pct_change().reindex(days)
    R = pd.DataFrame(R)
    out = {s: metrics(R[s].fillna(0.0)) for s in SYMS}
    out['EW'] = metrics(R.mean(axis=1, skipna=True).fillna(0.0))
    return out, R


# ---------------------------------------------------------------- deflated Sharpe
_N = NormalDist()


def psr(ret, sr0=0.0):
    """Probabilistic Sharpe ratio on per-period (daily) returns vs per-period benchmark sr0."""
    r = np.asarray(ret, dtype=float); T = len(r)
    sr = r.mean() / r.std(ddof=1)
    z = (r - r.mean()) / r.std(ddof=0)
    g3 = (z ** 3).mean(); g4 = (z ** 4).mean()
    den = np.sqrt(max(1e-12, 1 - g3 * sr + (g4 - 1) / 4 * sr ** 2))
    return _N.cdf((sr - sr0) * np.sqrt(T - 1) / den), sr


def dsr(ret, n_trials, var_sr_trials):
    """Deflated Sharpe (Bailey & Lopez de Prado 2014). var_sr_trials: variance of per-period SR across trials."""
    em = 0.5772156649
    sr0 = np.sqrt(var_sr_trials) * ((1 - em) * _N.inv_cdf(1 - 1 / n_trials) + em * _N.inv_cdf(1 - 1 / (n_trials * np.e)))
    p, sr = psr(ret, sr0)
    return {'dsr': round(p, 4), 'sr_daily': round(float(sr), 5), 'sr0_daily': round(float(sr0), 5),
            'sr0_ann': round(float(sr0 * np.sqrt(365)), 3), 'N': n_trials}
