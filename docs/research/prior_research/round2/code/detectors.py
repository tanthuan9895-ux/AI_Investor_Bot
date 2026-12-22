"""Causal regime detectors (state at each daily close) + hindsight labels for diagnostics."""
from lib import *

DET = ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11', 'R12', 'R13']
DTYPE = {'R02': 'fast', 'R03': 'fast', 'R01': 'slow', 'R04': 'slow', 'R05': 'slow', 'R06': 'slow', 'R07': 'slow',
         'R08': '3state', 'R09': '3state', 'R10': '3state', 'R13': '3state', 'R11': 'breadth', 'R12': 'breadth'}


def _two(cond, valid):
    return np.where(valid, np.where(cond, 1, -1), 0)


def detector(P, name):
    """-> int array [d, s]: +1 bull, 0 neutral, -1 bear."""
    b = P.C['BTCUSDT']; nd = len(b)
    s50, s100, s200 = b.rolling(50).mean(), b.rolling(100).mean(), b.rolling(200).mean()
    v200 = s200.notna().values
    slope = (s200 > s200.shift(30)); vslope = s200.shift(30).notna().values
    r01 = _two((b > s200).values, v200)
    if name == 'NONE': st = np.ones(nd, int) * 9   # special: both sides allowed
    elif name == 'R01': st = r01
    elif name == 'R02': st = _two((b > s100).values, s100.notna().values)
    elif name == 'R03': st = _two((b > s50).values, s50.notna().values)
    elif name == 'R04': st = _two((s50 > s200).values, v200)
    elif name == 'R05': st = _two(slope.values, vslope)
    elif name == 'R06':
        st = np.zeros(nd, int); cur = 0; run = 0
        for i in range(nd):
            r = r01[i]
            if r == 0: continue
            if cur == 0: cur = r; run = 0
            elif r != cur:
                run += 1
                if run >= 5: cur = r; run = 0
            else: run = 0
            st[i] = cur
    elif name == 'R07':
        st = np.zeros(nd, int); cur = 0; bv = b.values; sv = s200.values
        for i in range(nd):
            if not v200[i]: continue
            if cur == 0: cur = 1 if bv[i] > sv[i] else -1
            elif bv[i] > 1.05 * sv[i]: cur = 1
            elif bv[i] < 0.95 * sv[i]: cur = -1
            st[i] = cur
    elif name == 'R08':
        up = (b > s200).values & (s50 > s200).values; dn = (b < s200).values & (s50 < s200).values
        st = np.where(v200, np.where(up, 1, np.where(dn, -1, 0)), 0)
    elif name == 'R09':
        up = (b > s200).values & slope.values; dn = (b < s200).values & (~slope.values)
        st = np.where(vslope, np.where(up, 1, np.where(dn, -1, 0)), 0)
    elif name == 'R10':
        dd = (b / b.rolling(365, min_periods=1).max() - 1).values
        st = np.where(dd > -0.25, 1, np.where(dd < -0.40, -1, 0))
    elif name == 'R11':
        s = P.sma(100); ok = s.notna().values; ab = (P.C > s).values & ok
        cnt = ok.sum(1); fr = np.where(cnt > 0, ab.sum(1) / np.maximum(cnt, 1), np.nan)
        st = np.where(cnt > 0, np.where(fr > 0.5, 1, np.where(fr < 0.5, -1, 0)), 0)
    elif name == 'R12':
        s = P.sma(200); ok = s.notna().values
        own = np.where((P.C > s).values, 1, -1)
        return np.where(ok, own, r01[:, None])
    elif name == 'R13':
        v = P.vol['BTCUSDT']; q = v.rolling(365, min_periods=120).quantile(0.8)
        hot = (v > q).values
        st = np.where(hot, 0, r01)
    else:
        raise KeyError(name)
    return np.repeat(st[:, None], len(SYMS), axis=1)


def hindsight(P, down=0.50, up=1.00):
    """BTC zig-zag labels (DIAGNOSTIC ONLY). Returns label array (+1 bull, -1 bear) and list of (turn day index, new regime)."""
    c = P.C['BTCUSDT'].values; n = len(c)
    lab = np.zeros(n, int); turns = []
    mode = 1; ext = 0; seg = 0  # ext: index of running extreme, seg: start of current segment
    for i in range(1, n):
        if mode == 1:
            if c[i] > c[ext]: ext = i
            elif c[i] <= c[ext] * (1 - down):
                lab[seg:ext + 1] = 1; turns.append((ext, -1)); seg = ext + 1; mode = -1; ext = i
        else:
            if c[i] < c[ext]: ext = i
            elif c[i] >= c[ext] * (1 + up):
                lab[seg:ext + 1] = -1; turns.append((ext, 1)); seg = ext + 1; mode = 1; ext = i
    # unfinished leg: confirmed part up to the running extreme keeps the current mode; after it = unknown (0)
    lab[seg:ext + 1] = mode
    return lab, turns


def diagnostics(P, name, lab, turns):
    st = detector(P, name)[:, 0] if name != 'R12' else detector(P, name)[:, 0]
    known = (lab != 0) & (np.arange(len(lab)) >= 230)
    agree = float(((st == lab) & known).sum() / known.sum())
    bull = known & (lab == 1); bear = known & (lab == -1)
    out = {'agree': round(100 * agree, 1), 'bull_recall': round(100 * float((st[bull] == 1).mean()), 1),
           'bear_recall': round(100 * float((st[bear] == -1).mean()), 1),
           'neutral_pct': round(100 * float((st[known] == 0).mean()), 1),
           'false_bear_in_bull': round(100 * float((st[bull] == -1).mean()), 1),
           'false_bull_in_bear': round(100 * float((st[bear] == 1).mean()), 1)}
    sw = int((np.diff(st[230:]) != 0).sum()); out['switches_per_yr'] = round(sw / ((len(st) - 230) / 365), 1)
    lags = []
    for (ti, new) in turns:
        if ti < 230: continue
        nxt = np.flatnonzero(st[ti + 1:] == new)
        # lag = days until detector first shows the new regime after having NOT shown it at the turn
        if st[ti] == new:
            # already (wrongly, at that moment) in the new regime before the turn: find the last switch into it
            lags.append(0)
        else:
            lags.append(int(nxt[0]) + 1 if len(nxt) else None)
    out['lags'] = lags
    return out
