"""Family builders. Each returns kwargs for lib.sim."""
from lib import *
from detectors import detector


def _gate(P, det):
    st = detector(P, det)
    if det == 'NONE':
        return np.ones(st.shape, bool), np.ones(st.shape, bool)
    return st == 1, st == -1


def long_module(P, det, mod):
    """-> (el, xl, twl, extra)"""
    bull, _ = _gate(P, det); C = P.C; tw = P.tw(); extra = {}
    if mod == 'L0':      # ungated F1b-01
        up = (C > P.sma(50)).values; return up, ~up, tw, extra
    if mod == 'L1': st = np.ones(bull.shape, bool)
    elif mod in ('L2', 'L3', 'L4'):
        st = (C > P.sma({'L2': 20, 'L3': 50, 'L4': 100}[mod])).values
    elif mod == 'L5':
        ent = (C > P.H.rolling(20).max().shift(1)).values & bull
        ex = (C <= P.sma(50)).values | ~bull
        return ent, ex, tw, extra
    elif mod == 'L6':
        ent = (C <= C.rolling(5).min().shift(1)).values & (C > P.sma(100)).values & bull
        ex = (C > P.sma(10)).values | ~bull
        return ent, ex, tw, {'l_maxdays': 10}
    elif mod == 'L7':
        st = np.ones(bull.shape, bool); tw = np.where(np.isfinite(tw), 0.25, np.nan)
    else: raise KeyError(mod)
    el = st & bull
    return el, ~el, tw, extra


def short_module(P, det, mod):
    """-> (es, xs, tws, extra)"""
    _, bear = _gate(P, det); C = P.C; tw = P.tw(); extra = {}
    if mod == 'S1':
        es = bear.copy(); return es, ~es, tw, extra
    if mod.startswith('S2'):      # S2-<L>
        L = int(mod.split('-')[1]); es = (C < P.sma(L)).values & bear; return es, ~es, tw, extra
    if mod.startswith('S3'):      # S3-<N>
        N = int(mod.split('-')[1])
        ent = (C < P.L.rolling(N).min().shift(1)).values & bear
        ex = (C > P.sma(20)).values | ~bear
        return ent, ex, tw, extra
    if mod.startswith('S4'):      # S4-<L>-<T|M>
        _, L, X = mod.split('-'); L = int(L); s = P.sma(L)
        ent = ((s < s.shift(5)) & (P.H.rolling(3).max() >= s) & (C < s) & (C < P.L.shift(1))).values & bear
        stop_px = P.H.rolling(5).max().values
        extra = {'s_stop_px': stop_px}
        if X == 'T':
            extra.update(s_tgt_mult=2.0, s_maxdays=15); ex = ~bear
        else:
            ex = (C > s).values | ~bear
        return ent, ex, tw, extra
    raise KeyError(mod)


def build(P, det_l=None, lmod=None, det_s=None, smod=None, **over):
    kw = {}
    nd, nsy = P.C.shape; Z = np.zeros((nd, nsy), bool)
    if lmod is not None:
        el, xl, twl, ex = long_module(P, det_l, lmod); kw.update(el=el, xl=xl, twl=twl, **ex)
    else:
        kw.update(el=Z, xl=Z, twl=P.tw())
    if smod is not None:
        es, xs, tws, ex = short_module(P, det_s, smod); kw.update(es=es, xs=xs, tws=tws, **ex)
    kw.update(over)
    return kw


def run(P, tid, fam, spec, start=T0, end=None, scens=('cons', 'norm', 'stress'), save=True, **over):
    """Run one trial on panel P, summarise on [start, end)."""
    end = end or P.end
    kw = build(P, **spec, **over); res = {'id': tid, 'family': fam, 'spec': spec}
    for sc in scens:
        D, ep, nliq = sim(P, scen=sc, **kw)
        res[sc] = summarize(D, ep, start, end); res[sc]['nliq'] = nliq
        if sc == 'cons' and save:
            D[(D.index >= start) & (D.index < end)].to_csv(f'{RES}/daily_{tid}.csv')
            ep.to_csv(f'{RES}/ep_{tid}.csv', index=False)
    return res


def line(r):
    c = r['cons']
    return (f"{r['id']:<22} net={c['net']:>8} cagr={c['cagr']:>6} dd={c['dd']:>6} sh={c['sh']:>5} pf={c.get('pf', 0):>5} n={c['n']:>3}(S{c['nS']}) "
            f"posY={c['posy']} | L={c['L_sum']:>6}/{c['L_sh']:>5} S={c['S_sum']:>6}/{c['S_sh']:>5} fund={c['fund_sum']:>5} "
            f"| norm={r['norm']['sh']} str={r['stress']['sh']} | {c['years']}")
