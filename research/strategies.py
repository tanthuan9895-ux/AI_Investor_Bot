"""Signal builders. Every feature is computed causally from candles (never from the `indicators` table).

A builder takes a Data object and returns an engine.Sleeve whose row k is decided at dec_times[k] (bar close).
All rolling statistics look backwards only; `tests/test_engine.py` checks truncation invariance of every builder.
"""
import numpy as np
import pandas as pd
from data import SYMS, TF_H
from engine import Sleeve


def bars(data, tf, kind='spot', syms=SYMS):
    """dict of [bar open_time, sym] frames + decision times (= bar close)."""
    P = {c: data.panel(kind, tf, c, syms) for c in ('open', 'high', 'low', 'close', 'volume', 'quote_volume')}
    P['dec'] = P['close'].index + pd.Timedelta(hours=TF_H[tf])
    return P


def vol_target(C, n=30, tgt=0.10, cap=0.25, per_year=365.0):
    vol = C.pct_change(fill_method=None).rolling(n).std() * np.sqrt(per_year)
    return np.minimum(cap, tgt / vol).values


def atr(P, n=14):
    pc = P['close'].shift(1)
    tr = np.maximum(P['high'] - P['low'], np.maximum((P['high'] - pc).abs(), (P['low'] - pc).abs()))
    return tr.rolling(n).mean()


def v12_sleeves(data, long_book=True, short_book=True, name='v12'):
    """Frozen v12 = F1b-01 (daily SMA50 long, spot) + RS-1 (bear-regime failed-rally short, 1x perp).
    Parameters copied from prior_research/round2/final_specs.json. One sleeve: flat / long / short per symbol."""
    P = bars(data, '1d'); C, Hh, Ll = P['close'], P['high'], P['low']
    s50 = C.rolling(50).mean(); tw = vol_target(C)
    up = (C > s50).values
    sl = Sleeve(name=name, dec_times=P['dec'], cap=0.25)
    if long_book:
        sl.el, sl.xl, sl.wl, sl.trim_cap = up, ~up, tw, 0.25
    if short_book:
        b = C['BTCUSDT']; s100 = b.rolling(100).mean()
        bear = (s100.notna() & ~(b > s100)).values[:, None]
        ent = ((s50 < s50.shift(5)) & (Hh.rolling(3).max() >= s50) & (C < s50) & (C < Ll.shift(1))).values & bear
        sl.es, sl.xs, sl.ws = ent, np.repeat(~bear, C.shape[1], axis=1), tw
        sl.s_stop_px = Hh.rolling(5).max().values; sl.s_tgt_R = 2.0; sl.s_maxbars = 15
    return sl


def buy_hold_ew(data, start, end):
    """Equal-weight daily-rebalanced buy and hold of the listed coins (benchmark, zero cost)."""
    C = data.panel('spot', '1d', 'close')
    r = C.pct_change(fill_method=None).mean(axis=1, skipna=True).fillna(0.0)
    return r[(r.index >= start) & (r.index < end)]


# ----------------------------------------------------------------------------------------------------------------
# Candidate families of this program (STRATEGY_HYPOTHESES.md). All daily, all sized min(25 %, 10 % / sigma30).
def tom_sleeve(data, a=2, b=3, bull_only=False, name='TOM'):
    """F-A turn of month (feature T37): long spot while the coming day is one of the last `a` or first `b` days of a month."""
    P = bars(data, '1d'); C = P['close']; nxt = C.index + pd.Timedelta(days=1)
    inwin = (nxt.day <= b) | ((nxt + pd.Timedelta(days=a)).month != nxt.month)
    st = np.repeat(np.asarray(inwin)[:, None], C.shape[1], axis=1)
    if bull_only:
        bt = C['BTCUSDT']; s100 = bt.rolling(100).mean(); st = st & (bt > s100).values[:, None]
    return Sleeve(name=name, dec_times=P['dec'], el=st, xl=~st, wl=vol_target(C), cap=0.25)


def csmn_sleeve(data, signal='rel7', k=1, reb=7, leg=0.20, name='CSMN'):
    """F-B cross-sectional market-neutral momentum (features T23 / T25): long spot the strongest, short perp the weakest."""
    P = bars(data, '1d'); C = P['close']; n, S = C.shape; lr = np.log(C).diff()
    pc = data.panel('perp', '1d', 'close')
    pc = pc.reindex(C.index) if len(pc) else pd.DataFrame(np.nan, index=C.index, columns=C.columns)
    listed = C.notna().rolling(30).sum() >= 30
    dec = P['dec']
    if reb == 7: isreb = np.asarray(dec.dayofweek == 0)
    else: isreb = np.asarray(((dec - pd.Timestamp('2017-01-01', tz='UTC')).days % reb) == 0)
    wl = np.full((n, S), np.nan); ws = np.full((n, S), np.nan)
    if signal.startswith('rel'):
        L = int(signal[3:]); sig = np.log(C / C.shift(L)).where(listed & pc.notna()).values
        for t in np.nonzero(isreb)[0]:
            x = sig[t]; ok = np.isfinite(x); wl[t] = 0.0; ws[t] = 0.0
            if ok.sum() >= 3:
                order = np.argsort(np.where(ok, x, np.nan)); order = order[:ok.sum()]      # ascending, NaN removed
                kk = min(k, ok.sum() // 2)
                ws[t, order[:kk]] = leg / kk; wl[t, order[-kk:]] = leg / kk
    elif signal == 'resid5':
        r5 = np.log(C / C.shift(5)); jb = list(C.columns).index('BTCUSDT'); res = np.full((n, S), np.nan)
        for j, s_ in enumerate(C.columns):
            if j == jb: continue
            beta = lr[s_].rolling(90).cov(lr['BTCUSDT']) / lr['BTCUSDT'].rolling(90).var()
            res[:, j] = (r5[s_] - beta * r5['BTCUSDT']).where(listed[s_]).values
        btc_perp = pc['BTCUSDT'].notna().values
        for t in np.nonzero(isreb)[0]:
            wl[t] = 0.0; ws[t] = 0.0; x = res[t]
            if btc_perp[t] and np.isfinite(x).any():
                j = int(np.nanargmax(x))
                if x[j] > 0: wl[t, j] = leg; ws[t, jb] = leg
    else:
        raise KeyError(signal)
    return Sleeve(name=name, dec_times=dec, mode='weight', wl=wl, ws=ws, band=0.02, cap=0.25)


def shk_sleeve(data, z=2.0, hold=3, stop=False, name='SHK'):
    """F-C up-shock continuation (feature T10): 1-day return > z * sigma30 -> long spot for `hold` days."""
    P = bars(data, '1d'); C = P['close']; lr = np.log(C).diff(); z1 = lr / lr.rolling(30).std().shift(1)
    el = (z1 > z).fillna(False).values
    sl = Sleeve(name=name, dec_times=P['dec'], el=el, xl=np.zeros_like(el), wl=vol_target(C), l_maxbars=hold, cap=0.25)
    if stop: sl.l_stop_px = P['low'].values
    return sl


def brd_sleeve(data, thr=0.75, entry='sma', name='BRD'):
    """F-D breadth / trend-quality overlay (features T26, T40, T14): long spot only while most coins are above SMA50."""
    P = bars(data, '1d'); C, Hh = P['close'], P['high']; s50 = C.rolling(50).mean()
    br = (C > s50).where(s50.notna()).mean(axis=1); ok = (br >= thr).values[:, None]
    up = (C > s50).values
    if entry == 'sma': ent = up
    elif entry.startswith('er'):
        e = float(entry[2:]); r30 = np.log(C / C.shift(30)); er = (C - C.shift(30)).abs() / C.diff().abs().rolling(30).sum()
        ent = ((er * np.sign(r30)) > e).values & up
    elif entry == 'brk20': ent = (C > Hh.rolling(20).max().shift(1)).values
    else: raise KeyError(entry)
    return Sleeve(name=name, dec_times=P['dec'], el=ent & ok, xl=~(up & ok), wl=vol_target(C), cap=0.25)


FAMILIES = {'TOM': tom_sleeve, 'CSMN': csmn_sleeve, 'SHK': shk_sleeve, 'BRD': brd_sleeve}
CONFIGS = {}
_i = 0
for bull in (False, True):
    for a, b in ((2, 3), (1, 3), (2, 2), (3, 3), (2, 5)):
        _i += 1; CONFIGS[f'TOM-{_i:02d}'] = ('TOM', dict(a=a, b=b, bull_only=bull))
_i = 0
for sig, k, reb in (('rel7', 1, 7), ('rel7', 2, 7), ('rel14', 1, 7), ('rel14', 2, 7), ('rel7', 1, 3), ('rel7', 2, 3), ('resid5', 1, 5), ('resid5', 1, 7)):
    _i += 1; CONFIGS[f'CSMN-{_i:02d}'] = ('CSMN', dict(signal=sig, k=k, reb=reb))
_i = 0
for z in (2.0, 2.5):
    for hold in (3, 5):
        for stop in (False, True):
            _i += 1; CONFIGS[f'SHK-{_i:02d}'] = ('SHK', dict(z=z, hold=hold, stop=stop))
_i = 0
for thr in (0.75, 1.0):
    for entry in ('sma', 'er0.2', 'er0.3', 'brk20'):
        _i += 1; CONFIGS[f'BRD-{_i:02d}'] = ('BRD', dict(thr=thr, entry=entry))


def build(cid, data, name=None):
    fam, kw = CONFIGS[cid]
    return FAMILIES[fam](data, name=name or cid, **kw)


# name -> (builder, kwargs); every entry is covered by the truncation-invariance test
BUILDERS = {'v12': (v12_sleeves, {})}
BUILDERS.update({cid: (FAMILIES[f], kw) for cid, (f, kw) in CONFIGS.items()})
