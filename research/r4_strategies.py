"""Round 4 (2026-12-28): selective, high-win-rate SHORT candidates. Research only; nothing here touches src/.

Four families, all 1x perp shorts inside the BTC bear regime (BTC daily close <= SMA(regime) of BTC), all sized
min(25 %, 10 % / sigma30) of equity like RS-1, every position has a stop fixed at entry:

  RSF  RS-1 (failed rally at the falling SMA50) plus ONE confluence filter or a filter score; target 2R or 1R
  EXH  exhaustion-of-rally shorts: fade an overbought counter-trend rally of a coin that is below its SMA100
  TRL  long-hold trend shorts: RS-1 entry or 20-day breakdown, no target, chandelier trailing stop
  M4H  daily bear state + 4h failed-rally trigger with a tight structural stop

Every feature is causal (rolling windows look backwards only). Row k of a sleeve is decided at dec_times[k]
(a bar close) and filled at the next 1h open by engine.simulate. tests/test_r4.py checks truncation invariance.
Each builder stores meta['state'] = the regime/state mask WITHOUT the entry trigger; the random-entry baseline
draws its entries from that mask.
"""
import numpy as np
import pandas as pd
from data import SYMS, TF_H
from engine import Sleeve
from strategies import bars, vol_target, atr

FILTERS = ('btc200', 'reject', 'volume', 'mtf4h', 'slope', 'lowvol')


def _regime(C, n):
    b = C['BTCUSDT']; s = b.rolling(n).mean()
    return (s.notna() & ~(b > s)).values[:, None]


def _daily_at(df_daily, dec_daily, dec_target):
    """Daily feature frame (row = daily bar) as known at each target decision time (last daily close <= t)."""
    x = df_daily.copy(); x.index = dec_daily
    return x.reindex(dec_target, method='ffill')


def _f4h_at_daily(data, P):
    """4h confirmation known at each daily close: last 4h close < 4h SMA50 and that SMA50 below its value 6 bars ago."""
    Q = bars(data, '4h'); c4 = Q['close']; s = c4.rolling(50).mean()
    ok = ((c4 < s) & (s < s.shift(6))).astype(float); ok.index = Q['dec']
    return ok.reindex(P['dec'], method='ffill').fillna(0.0).values > 0.5


def rsf_filters(data, P, s50):
    C, Hh, Ll, V = P['close'], P['high'], P['low'], P['volume']
    b = C['BTCUSDT']; a = atr(P, 14) / C
    rng_ = (Hh - Ll)
    return {
        'btc200': np.repeat((b < b.rolling(200).mean()).values[:, None], C.shape[1], axis=1),
        'reject': (((C - Ll) / rng_.where(rng_ > 0)) <= 1.0 / 3.0).values,
        'volume': (V > V.rolling(20).mean().shift(1)).values,
        'mtf4h': _f4h_at_daily(data, P),
        'slope': (s50 <= s50.shift(5) * 0.98).values,
        'lowvol': (a < a.rolling(100).median()).values,
    }


def rsf_sleeve(data, filt=None, score=None, tgt=2.0, sma=50, regime=100, stop_win=5, name='RSF'):
    """RS-1 entry (+ one filter, or at least `score` of the six filters). filt=None, score=None, tgt=2 is RS-1 itself."""
    P = bars(data, '1d'); C, Hh, Ll = P['close'], P['high'], P['low']
    sN = C.rolling(sma).mean(); bear = _regime(C, regime)
    base = ((sN < sN.shift(5)) & (Hh.rolling(3).max() >= sN) & (C < sN) & (C < Ll.shift(1))).values & bear
    ent = base
    if filt is not None or score is not None:
        F = rsf_filters(data, P, sN)
        if filt is not None: ent = ent & F[filt]
        if score is not None: ent = ent & (sum(F[f].astype(int) for f in FILTERS) >= score)
    sl = Sleeve(name=name, dec_times=P['dec'], cap=0.25, es=ent, xs=np.repeat(~bear, C.shape[1], axis=1), ws=vol_target(C),
                s_stop_px=Hh.rolling(stop_win).max().values, s_tgt_R=tgt, s_maxbars=15)
    sl.meta = {'state': bear & (C < sN).values, 'hold_bars': 8}
    return sl


def rsi(C, n):
    d = C.diff(); up = d.clip(lower=0).ewm(alpha=1.0 / n, adjust=False, min_periods=n).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1.0 / n, adjust=False, min_periods=n).mean()
    return 100 - 100 / (1 + up / dn.where(dn > 0))


def exh_sleeve(data, trig='rsi', k=1.5, tgt=1.0, own=100, regime=100, maxbars=7, thr=1.0, name='EXH'):
    """Fade a counter-trend rally: BTC bear regime and the coin's close below its own SMA(own); trigger on the daily close:
    rsi    RSI(3) >= 85 * thr (capped at 97)
    bb     close > SMA20 + 2 * thr * std20
    streak three higher closes in a row and a 3-day gain >= 2 * thr * ATR14
    Stop = signal close + k * ATR14, target = tgt x stop distance, time exit after `maxbars` days, regime exit."""
    P = bars(data, '1d'); C = P['close']; A = atr(P, 14)
    bear = _regime(C, regime); st = bear & (C < C.rolling(own).mean()).values
    if trig == 'rsi': t = rsi(C, 3) >= min(97.0, 85.0 * thr)
    elif trig == 'bb': t = C > C.rolling(20).mean() + 2.0 * thr * C.rolling(20).std()
    elif trig == 'streak':
        up = C > C.shift(1); t = up & up.shift(1, fill_value=False) & up.shift(2, fill_value=False) & ((C - C.shift(3)) >= 2.0 * thr * A)
    else: raise KeyError(trig)
    sl = Sleeve(name=name, dec_times=P['dec'], cap=0.25, es=t.values & st, xs=np.repeat(~bear, C.shape[1], axis=1), ws=vol_target(C),
                s_stop_px=(C + k * A).values, s_tgt_R=tgt, s_maxbars=maxbars)
    sl.meta = {'state': st, 'hold_bars': 4}
    return sl


def trl_sleeve(data, entry='rs1', mult=3.0, btc200=False, regime=100, atr_n=14, maxbars=45, name='TRL'):
    """Long-hold trend short. entry rs1 = RS-1 trigger (initial stop 5-day high); brk = close below the lowest low of the prior
    20 days with close < SMA50 (initial stop close + mult * ATR). No target. Chandelier: stop = lowest close since entry +
    mult * ATR(atr_n), only ever lowered, updated at each daily close. Regime exit, time exit after `maxbars` days."""
    P = bars(data, '1d'); C, Hh, Ll = P['close'], P['high'], P['low']; A = atr(P, atr_n)
    s50 = C.rolling(50).mean(); bear = _regime(C, regime)
    if btc200:
        b = C['BTCUSDT']; bear = bear & (b < b.rolling(200).mean()).values[:, None]
    if entry == 'rs1':
        ent = ((s50 < s50.shift(5)) & (Hh.rolling(3).max() >= s50) & (C < s50) & (C < Ll.shift(1))).values
        stop = Hh.rolling(5).max().values
    elif entry == 'brk':
        ent = ((C < Ll.rolling(20).min().shift(1)) & (C < s50)).values; stop = (C + mult * A).values
    else: raise KeyError(entry)
    sl = Sleeve(name=name, dec_times=P['dec'], cap=0.25, es=ent & bear, xs=np.repeat(~bear, C.shape[1], axis=1), ws=vol_target(C),
                s_stop_px=stop, s_maxbars=maxbars, trail_atr=A.values, trail_mult=mult, close_dec=C.values)
    sl.meta = {'state': bear & (C < s50).values, 'hold_bars': 15}
    return sl


def m4h_sleeve(data, trig='sma', tgt=1.5, sma4=50, stop_win=12, regime=100, maxbars=42, name='M4H'):
    """Daily state (last closed daily bar): BTC bear regime, coin close < SMA50d, SMA50d falling over 5 days.
    4h trigger at a 4h close:
    sma   highest high of the last 6 4h bars >= 4h SMA(sma4), close < that SMA and close < previous 4h low
    rsi   4h RSI(14) was >= 65 within the last 6 bars, close < 4h SMA20 and close < previous 4h low
    Stop = highest high of the last `stop_win` 4h bars (>= 0.5 % above the fill), target = tgt x stop distance,
    time exit after `maxbars` 4h bars, daily state exit only through the regime (BTC above SMA(regime))."""
    P = bars(data, '1d'); C = P['close']; Q = bars(data, '4h'); c4, h4, l4 = Q['close'], Q['high'], Q['low']
    s50 = C.rolling(50).mean(); bear_d = _regime(C, regime)
    st_d = pd.DataFrame(bear_d & ((C < s50) & (s50 < s50.shift(5))).values, index=C.index, columns=C.columns).astype(float)
    bear4 = _daily_at(pd.DataFrame(np.repeat(bear_d, C.shape[1], axis=1), index=C.index, columns=C.columns).astype(float), P['dec'], Q['dec']).fillna(0.0).values > 0.5
    st4 = _daily_at(st_d, P['dec'], Q['dec']).fillna(0.0).values > 0.5
    tw4 = _daily_at(pd.DataFrame(vol_target(C), index=C.index, columns=C.columns), P['dec'], Q['dec']).values
    if trig == 'sma':
        s = c4.rolling(sma4).mean(); t = (h4.rolling(6).max() >= s) & (c4 < s) & (c4 < l4.shift(1))
    elif trig == 'rsi':
        r = rsi(c4, 14); t = (r.rolling(6).max() >= 65) & (c4 < c4.rolling(20).mean()) & (c4 < l4.shift(1))
    else: raise KeyError(trig)
    sl = Sleeve(name=name, dec_times=Q['dec'], cap=0.25, es=t.values & st4, xs=~bear4, ws=tw4,
                s_stop_px=h4.rolling(stop_win).max().values, s_tgt_R=tgt, s_maxbars=maxbars)
    sl.meta = {'state': st4, 'hold_bars': 12}
    return sl


FAMILIES = {'RSF': rsf_sleeve, 'EXH': exh_sleeve, 'TRL': trl_sleeve, 'M4H': m4h_sleeve}
TF = {'RSF': '1d', 'EXH': '1d', 'TRL': '1d', 'M4H': '4h'}
CONFIGS = {}
_i = 0
for _t in (2.0, 1.0):
    for _f in FILTERS:
        _i += 1; CONFIGS[f'RSF-{_i:02d}'] = ('RSF', dict(filt=_f, tgt=_t))
CONFIGS['RSF-13'] = ('RSF', dict(tgt=1.0))
CONFIGS['RSF-14'] = ('RSF', dict(score=2, tgt=2.0))
CONFIGS['RSF-15'] = ('RSF', dict(score=2, tgt=1.0))
CONFIGS['RSF-16'] = ('RSF', dict(score=3, tgt=1.0))
_i = 0
for _tr in ('rsi', 'bb', 'streak'):
    for _k, _t in ((1.5, 1.0), (2.5, 1.0), (1.5, 1.5)):
        _i += 1; CONFIGS[f'EXH-{_i:02d}'] = ('EXH', dict(trig=_tr, k=_k, tgt=_t))
_i = 0
for _e in ('rs1', 'brk'):
    for _m, _b in ((3.0, False), (4.5, False), (3.0, True)):
        _i += 1; CONFIGS[f'TRL-{_i:02d}'] = ('TRL', dict(entry=_e, mult=_m, btc200=_b))
_i = 0
for _tr in ('sma', 'rsi'):
    for _t in (1.0, 1.5, 2.0):
        _i += 1; CONFIGS[f'M4H-{_i:02d}'] = ('M4H', dict(trig=_tr, tgt=_t))

# Sensitivity perturbations (registered in FREEZE-R4, never selectable): parameter -> the two neighbour values.
PERTURB = {
    'RSF': {'sma': (40, 60), 'regime': (80, 120), 'stop_win': (3, 7)},
    'EXH': {'own': (80, 120), 'thr': (0.9, 1.1), 'maxbars': (5, 10)},
    'TRL': {'mult': 'x0.8/x1.2', 'atr_n': (10, 20), 'regime': (80, 120)},
    'M4H': {'sma4': (40, 60), 'stop_win': (8, 18), 'regime': (80, 120)},
}


def perturbations(cid):
    fam, kw = CONFIGS[cid]; out = {}
    for p, vals in PERTURB[fam].items():
        if vals == 'x0.8/x1.2': vals = (round(kw['mult'] * 0.8, 2), round(kw['mult'] * 1.2, 2))
        for v in vals:
            out[f'{cid}~{p}={v}'] = (fam, {**kw, p: v})
    return out


def build(cid, data, name=None, **over):
    fam, kw = CONFIGS[cid]
    return FAMILIES[fam](data, name=name or cid, **{**kw, **over})


BUILDERS = {cid: (FAMILIES[f], kw) for cid, (f, kw) in CONFIGS.items()}
BUILDERS['RSF-REF'] = (rsf_sleeve, {})
