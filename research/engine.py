"""Research backtester: portfolio level, shared cash, 1h execution grid.

Conventions (RESEARCH_PLAN.md section 4):
  * A sleeve decides on closed bars of its own timeframe (4h or 1d). A decision made at bar close t is executed
    at the open of the first available 1h bar at or after t + delay_hours (delay 0 = next bar open).
  * Longs are spot. Shorts are a hypothetical 1x isolated USD-M perp, priced on perp 1h klines, allowed only once
    the perp is listed and funding history exists. Liquidation at entry * 1.95 with loss of the whole margin.
  * Stops / targets are checked on every 1h bar: gap through the stop at an open fills at the open; stop before
    target inside one bar. Hours missing from the data (exchange outages) cannot trade; the first bar after an
    outage is treated as a gap.
  * Costs per side = fee + spread/slippage (scenario) + square-root impact above the slippage allowance.
  * Funding (shorts): cash flow +units * rate * mark for events with entry < t <= exit.
  * One account: cash is shared by all sleeves in priority order; no leverage (spot is paid in full, a short
    reserves margin equal to its entry notional).
Equity is marked at every 00:00 UTC; statistics use those daily returns.
"""
from dataclasses import dataclass, field
import numpy as np
import pandas as pd
from data import SYMS, TF_H

EQUITY_USDT = 10_000.0
LIQ = 0.95
#           fee spot, fee perp, spread+slip per side, slippage allowance (impact is charged above it), impact k
COSTS = {
    'zero':   dict(fs=0.0, fp=0.0, ss=0.0, allow=0.0, k=0.0),
    'normal': dict(fs=0.0010, fp=0.0005, ss=0.0003, allow=0.0002, k=1.0),
    'cons':   dict(fs=0.0010, fp=0.0005, ss=0.00105, allow=0.00075, k=1.0),
    'stress': dict(fs=0.0015, fp=0.00075, ss=0.001575, allow=0.001125, k=1.5),
}


@dataclass
class Sleeve:
    """Signal arrays are [K decisions, S symbols], row k decided at dec_times[k] (a bar close)."""
    name: str
    dec_times: pd.DatetimeIndex
    mode: str = 'signal'                    # 'signal' or 'weight'
    el: np.ndarray = None; xl: np.ndarray = None; es: np.ndarray = None; xs: np.ndarray = None
    wl: np.ndarray = None; ws: np.ndarray = None           # entry notional as fraction of equity / target weights
    l_stop_px: np.ndarray = None; s_stop_px: np.ndarray = None     # absolute stop decided at the signal close
    l_stop_frac: float = None; s_stop_frac: float = None           # stop as fraction from the fill
    l_tgt_R: float = None; s_tgt_R: float = None
    l_maxbars: int = None; s_maxbars: int = None
    trim_cap: float = None                  # long notional > cap * equity at a decision close -> trimmed at next open
    rearm: bool = True
    min_stop_frac: float = 0.005
    trail_atr: np.ndarray = None; trail_mult: float = None; close_dec: np.ndarray = None   # chandelier from best close
    band: float = 0.0                       # weight mode: rebalance only if |target - current| > band
    cap: float = 0.25                       # hard cap of one position at entry
    hypo_short: bool = False                # DIAGNOSTIC: shorts on spot prices without funding
    meta: dict = field(default_factory=dict)


class Market:
    """Hourly arrays for the engine. Built once from a Data object (which enforces the tier)."""
    def __init__(self, data, syms=SYMS):
        self.syms = list(syms); S = len(self.syms)
        so = data.panel('spot', '1h', 'open', syms); self.H = so.index
        g = lambda kind, col: data.panel(kind, '1h', col, syms).reindex(self.H).values.astype(float)
        self.O, self.Hi, self.Lo, self.C = so.values.astype(float), g('spot', 'high'), g('spot', 'low'), g('spot', 'close')
        self.PO, self.PH, self.PL, self.PC = g('perp', 'open'), g('perp', 'high'), g('perp', 'low'), g('perp', 'close')
        MO = g('mark', 'open')
        ff = lambda a: pd.DataFrame(a).ffill().values
        self.Cff, self.PCff = ff(self.C), ff(self.PC)
        nh = len(self.H)
        # causal impact inputs: sigma and mean quote volume of the 20 one-hour bars closed before the fill
        def imp(close, qv):
            lr = np.log(pd.DataFrame(close)).diff()
            sig = lr.rolling(20, min_periods=10).std().shift(1).values
            v = pd.DataFrame(qv).rolling(20, min_periods=10).mean().shift(1).values
            return sig, v
        self.sig_s, self.qv_s = imp(self.C, g('spot', 'quote_volume'))
        self.sig_p, self.qv_p = imp(self.PC, g('perp', 'quote_volume'))
        # funding flow per short unit at the hour whose open time equals the funding time
        self.FU = np.zeros((nh, S)); self.fund_start = [None] * S; self.fund_mark_src = {}
        hidx = pd.Series(np.arange(nh), index=self.H)
        for j, s in enumerate(self.syms):
            f = data.funding(s)
            if not len(f):
                continue
            self.fund_start[j] = f.funding_time.iloc[0]
            ii = hidx.reindex(f.funding_time).values
            ok = np.isfinite(ii); ii = ii[ok].astype(int)
            rate = f.funding_rate.values[ok].astype(float); mk = f.mark_price.values[ok].astype(float)
            m1 = MO[ii, j]; m2 = self.PO[ii, j]; m3 = self.Cff[np.maximum(ii - 1, 0), j]
            src = np.where(np.isfinite(mk), 0, np.where(np.isfinite(m1), 1, np.where(np.isfinite(m2), 2, 3)))
            px = np.where(src == 0, mk, np.where(src == 1, m1, np.where(src == 2, m2, m3)))
            np.add.at(self.FU[:, j], ii, rate * px)
            self.fund_mark_src[s] = {n: int((src == c).sum()) for c, n in enumerate(['event_mark', 'mark_kline', 'perp_open', 'spot_close'])}
        self.short_ok = np.zeros((nh, S), bool)
        for j in range(S):
            if self.fund_start[j] is not None:
                self.short_ok[:, j] = np.isfinite(self.PO[:, j]) & (self.H >= self.fund_start[j])
        self.day_end = np.zeros(nh, bool)
        self.day_end[:-1] = (self.H[1:].hour == 0); self.day_end[-1] = True
        self.hidx = hidx


class _Pos:
    __slots__ = ('units', 'entry', 'stop', 'tgt', 'k0', 'i0', 't0', 'eE', 'flow', 'fees', 'fund', 'best', 'resv', 'risk')

    def __init__(self):
        self.units = 0.0; self.entry = 0.0; self.stop = None; self.tgt = None; self.k0 = 0; self.i0 = 0; self.t0 = None
        self.eE = 1.0; self.flow = 0.0; self.fees = 0.0; self.fund = 0.0; self.best = None; self.resv = 0.0; self.risk = None


def simulate(mkt, sleeves, scen='cons', delay_hours=0, start=None, end=None, impact=True, cost_mult=1.0):
    """Run all sleeves in one account. Returns dict(daily=DataFrame, trades=DataFrame, info=dict)."""
    H = mkt.H; nh = len(H); S = len(mkt.syms); cs = COSTS[scen]
    fs, fp, ss, allow, kimp = (cs['fs'] * cost_mult, cs['fp'] * cost_mult, cs['ss'] * cost_mult, cs['allow'] * cost_mult,
                               cs['k'] if impact else 0.0)
    i_start = 0 if start is None else int(np.searchsorted(H.values, np.datetime64(start.tz_convert(None))))
    i_end = nh if end is None else int(np.searchsorted(H.values, np.datetime64(end.tz_convert(None))))
    # decision row due at each hour
    due = {}
    for a, sl in enumerate(sleeves):
        ii = mkt.hidx.reindex(sl.dec_times).values
        for k, i in enumerate(ii):
            if np.isfinite(i):
                i = int(i) + delay_hours
                if i_start <= i < i_end:
                    due.setdefault(i, []).append((a, k))
    nsl = len(sleeves)
    pos = {}                                # (a, book, j) -> _Pos ; book 0 = long spot, 1 = short perp
    armL = np.ones((nsl, S), bool); armS = np.ones((nsl, S), bool)
    cash = 1.0
    cum = np.zeros((nsl, 2, S))             # realised pnl of closed positions
    days = []; eqs = []; cums = []; wls = []; wss = []; tos = []; costs_paid = []; funds = []
    trades = []; pending = []; info = {'cash_limited': 0, 'skipped_no_cash': 0, 'liquidations': 0, 'deferred_fills': 0}
    to_day = 0.0; cost_day = 0.0; fund_day = 0.0
    O, Hi, Lo, Cff, PO, PH, PL, PCff, FU = mkt.O, mkt.Hi, mkt.Lo, mkt.Cff, mkt.PO, mkt.PH, mkt.PL, mkt.PCff, mkt.FU
    fund_hours = set(np.nonzero(FU.any(axis=1))[0].tolist())

    def px_arrays(a, book):
        if book == 0 or sleeves[a].hypo_short:
            return O, Hi, Lo, Cff
        return PO, PH, PL, PCff

    def equity(i_close):
        e = cash
        for (a, b, j), p in pos.items():
            if b == 0:
                e += p.units * Cff[i_close, j]
            else:
                e -= p.units * px_arrays(a, 1)[3][i_close, j]
        return e

    def rate(i, j, book, notional_frac, E):
        fee = fs if book == 0 else fp
        r = fee + ss
        if kimp > 0:
            sig = (mkt.sig_s if book == 0 else mkt.sig_p)[i, j]; qv = (mkt.qv_s if book == 0 else mkt.qv_p)[i, j]
            if not (np.isfinite(sig) and np.isfinite(qv) and qv > 0):
                sig, qv = mkt.sig_s[i, j], mkt.qv_s[i, j]
            if np.isfinite(sig) and np.isfinite(qv) and qv > 0:
                im = kimp * sig * np.sqrt(abs(notional_frac) * E * EQUITY_USDT / qv)
                r += max(0.0, im - allow)
        return r

    def avail():
        return cash - sum(p.resv for (a, b, j), p in pos.items() if b == 1)

    def trade(a, book, j, i, du, px, E, reason=None):
        """du > 0 increases the position (buy spot / sell perp), du < 0 reduces it. Returns executed du."""
        nonlocal cash, to_day, cost_day
        key = (a, book, j); p = pos.get(key)
        if du > 0:
            r = rate(i, j, book, du * px / E, E)
            need = du * px * (1 + r) if book == 0 else du * px * (1 + r)
            av = avail()
            if need > av:
                if av < 0.1 * need:
                    info['skipped_no_cash'] += 1
                    return 0.0
                du *= av / need * 0.9999; info['cash_limited'] += 1
            fee = du * px * r
            if p is None:
                p = pos[key] = _Pos(); p.i0 = i; p.t0 = H[i]; p.eE = E
            if book == 0:
                cash -= du * px + fee; p.flow -= du * px + fee
            else:
                cash += du * px - fee; p.flow += du * px - fee; p.resv += 2 * du * px
            p.entry = (p.entry * p.units + px * du) / (p.units + du); p.units += du; p.fees += fee
        else:
            du = -min(-du, p.units); q = -du
            r = rate(i, j, book, q * px / E, E); fee = q * px * r
            if book == 0:
                cash += q * px - fee; p.flow += q * px - fee
            else:
                cash -= q * px + fee; p.flow -= q * px + fee; p.resv *= (p.units - q) / p.units if p.units > q else 0.0
            p.units -= q; p.fees += fee
            if p.units <= 1e-15:
                cum[a, book, j] += p.flow
                trades.append((sleeves[a].name, mkt.syms[j], 1 if book == 0 else -1, p.t0, H[i], p.entry, px, p.flow / p.eE,
                               p.fees / p.eE, p.fund / p.eE, reason or 'sig', (i - p.i0), p.risk))
                del pos[key]
        to_day += abs(du) * px / E; cost_day += fee / E
        return du

    def liquidate(a, j, i):
        nonlocal cash
        key = (a, 1, j); p = pos[key]
        loss_px = p.entry * 2.0               # whole margin lost
        cash -= p.units * loss_px; p.flow -= p.units * loss_px
        cum[a, 1, j] += p.flow
        trades.append((sleeves[a].name, mkt.syms[j], -1, p.t0, H[i], p.entry, loss_px, p.flow / p.eE, p.fees / p.eE, p.fund / p.eE,
                       'liq', i - p.i0, p.risk))
        del pos[key]; info['liquidations'] += 1

    def decide(a, k, j, i, E):
        """Apply decision row k of sleeve a to symbol j at the open of hour i. Returns False if it must be deferred."""
        sl = sleeves[a]
        if sl.mode == 'weight':
            ok = True
            for book, W in ((0, sl.wl), (1, sl.ws)):
                if W is None or not np.isfinite(W[k, j]):
                    continue
                Oa = px_arrays(a, book)[0]; px = Oa[i, j]
                p = pos.get((a, book, j)); cur = p.units if p else 0.0
                tgt_w = min(max(W[k, j], 0.0), sl.cap)
                if book == 1 and not (sl.hypo_short or mkt.short_ok[i, j]):
                    tgt_w = 0.0
                if not np.isfinite(px):
                    if cur > 0 or tgt_w > 0:
                        ok = False
                    continue
                cur_w = cur * px / E
                if (tgt_w == 0 and cur > 0) or abs(tgt_w - cur_w) > sl.band:
                    du = tgt_w * E / px - cur
                    if abs(du) * px / E > 1e-6:
                        trade(a, book, j, i, du, px, E, 'reb')
            return ok
        pl_ = pos.get((a, 0, j)); ps_ = pos.get((a, 1, j))
        SOa = px_arrays(a, 1)[0]
        el = sl.el is not None and bool(sl.el[k, j]); es = sl.es is not None and bool(sl.es[k, j])
        xl = sl.xl is not None and bool(sl.xl[k, j]); xs = sl.xs is not None and bool(sl.xs[k, j])
        if not el: armL[a, j] = True
        if not es: armS[a, j] = True
        if pl_ is not None:
            px = O[i, j]
            if not np.isfinite(px):
                return False
            reason = 'sig' if xl else ('time' if (sl.l_maxbars is not None and k - pl_.k0 >= sl.l_maxbars) else None)
            if reason:
                trade(a, 0, j, i, -pl_.units, px, E, reason)
                if reason != 'sig' and sl.rearm: armL[a, j] = False
                pl_ = None
            else:
                if sl.trim_cap is not None and pl_.units * Cff[i - 1, j] / E > sl.trim_cap:
                    trade(a, 0, j, i, -(pl_.units - sl.trim_cap * E / Cff[i - 1, j]), px, E, 'trim')
                if sl.trail_mult is not None and np.isfinite(sl.trail_atr[k, j]):
                    c = sl.close_dec[k, j]; pl_.best = c if pl_.best is None else max(pl_.best, c)
                    ns = pl_.best - sl.trail_mult * sl.trail_atr[k, j]
                    pl_.stop = ns if pl_.stop is None else max(pl_.stop, ns)
        if ps_ is not None:
            px = SOa[i, j]
            if not np.isfinite(px):
                return False
            reason = 'sig' if xs else ('time' if (sl.s_maxbars is not None and k - ps_.k0 >= sl.s_maxbars) else None)
            if reason:
                trade(a, 1, j, i, -ps_.units, px, E, reason)
                if reason != 'sig' and sl.rearm: armS[a, j] = False
                ps_ = None
            elif sl.trail_mult is not None and np.isfinite(sl.trail_atr[k, j]):
                c = sl.close_dec[k, j]; ps_.best = c if ps_.best is None else min(ps_.best, c)
                ns = ps_.best + sl.trail_mult * sl.trail_atr[k, j]
                ps_.stop = ns if ps_.stop is None else min(ps_.stop, ns)
        if pl_ is None and ps_ is None:
            book = None
            if el and armL[a, j] and not xl and sl.wl is not None and np.isfinite(sl.wl[k, j]) and sl.wl[k, j] > 0:
                book = 0
            elif (es and armS[a, j] and not xs and sl.ws is not None and np.isfinite(sl.ws[k, j]) and sl.ws[k, j] > 0
                  and (sl.hypo_short or mkt.short_ok[i, j])):
                book = 1
            if book is not None:
                px = (O if book == 0 else SOa)[i, j]
                if not np.isfinite(px):
                    return False
                f = min((sl.wl if book == 0 else sl.ws)[k, j], sl.cap)
                du = trade(a, book, j, i, f * E / px, px, E)
                if du > 0:
                    p = pos[(a, book, j)]; p.k0 = k
                    sgn = 1 if book == 0 else -1
                    spx = (sl.l_stop_px if book == 0 else sl.s_stop_px)
                    sfr = sl.l_stop_frac if book == 0 else sl.s_stop_frac
                    stop = None
                    if sfr is not None: stop = px * (1 - sgn * sfr)
                    if spx is not None and np.isfinite(spx[k, j]):
                        lvl = spx[k, j]
                        lvl = min(lvl, px * (1 - sl.min_stop_frac)) if book == 0 else max(lvl, px * (1 + sl.min_stop_frac))
                        stop = lvl if stop is None else (max(stop, lvl) if book == 0 else min(stop, lvl))
                    p.stop = stop
                    tR = sl.l_tgt_R if book == 0 else sl.s_tgt_R
                    if stop is not None:
                        p.risk = abs(px - stop) / px
                        if tR is not None: p.tgt = px + sgn * tR * abs(px - stop)
                    if sl.trail_mult is not None: p.best = px
        return True

    for i in range(i_start, i_end):
        d = due.get(i)
        if not (d or pending or pos or mkt.day_end[i]):
            continue
        # 1. funding for shorts opened before this instant
        if i in fund_hours:
            for (a, b, j), p in pos.items():
                if b == 1 and p.i0 < i and FU[i, j] != 0.0 and not sleeves[a].hypo_short:
                    fl = p.units * FU[i, j]; cash += fl; p.flow += fl; p.fund += fl; fund_day += fl
        # 2. decisions (market orders at this open), then deferred ones
        if d or pending:
            E = equity(i - 1) if i > 0 else cash
            todo = pending + [(a, k, j) for (a, k) in (d or []) for j in range(S)]
            if d and pending:           # a newer decision of the same sleeve/symbol supersedes a deferred one
                newer = {(a, j) for (a, k) in d for j in range(S)}
                todo = [t for t in pending if (t[0], t[2]) not in newer] + [(a, k, j) for (a, k) in d for j in range(S)]
            pending = []
            todo.sort(key=lambda t: t[0])
            for (a, k, j) in todo:
                if not decide(a, k, j, i, E):
                    pending.append((a, k, j)); info['deferred_fills'] += 1
        # 3. intrabar stops / targets / liquidation
        if pos:
            for key in list(pos.keys()):
                a, b, j = key; p = pos[key]
                Oa, Ha, La, _ = px_arrays(a, b)
                o = Oa[i, j]
                if not np.isfinite(o):
                    continue
                if b == 0:
                    if p.stop is None and p.tgt is None:
                        continue
                    if p.stop is not None and o <= p.stop: xp, rs = o, 'stop'
                    elif p.stop is not None and La[i, j] <= p.stop: xp, rs = p.stop, 'stop'
                    elif p.tgt is not None and Ha[i, j] >= p.tgt: xp, rs = p.tgt, 'tgt'
                    else: continue
                else:
                    liq = p.entry * (1 + LIQ); st = p.stop if p.stop is not None else np.inf
                    if o >= st: xp, rs = o, 'stop'
                    elif Ha[i, j] >= min(st, liq):
                        if st <= liq: xp, rs = st, 'stop'
                        else:
                            liquidate(a, j, i); armS[a, j] = False
                            continue
                    elif p.tgt is not None and La[i, j] <= p.tgt: xp, rs = p.tgt, 'tgt'
                    else: continue
                Eh = equity(i - 1) if i > 0 else cash
                trade(a, b, j, i, -p.units, xp, Eh, rs)
                if sleeves[a].rearm:
                    (armL if b == 0 else armS)[a, j] = False
        # 4. daily mark
        if mkt.day_end[i]:
            E = equity(i)
            c = cum.copy(); wl = np.zeros(nsl); ws = np.zeros(nsl)
            for (a, b, j), p in pos.items():
                if b == 0:
                    v = p.units * Cff[i, j]; c[a, 0, j] += p.flow + v; wl[a] += v / E
                else:
                    v = p.units * px_arrays(a, 1)[3][i, j]; c[a, 1, j] += p.flow - v; ws[a] += v / E
            days.append(H[i] + pd.Timedelta(hours=1) - pd.Timedelta(days=1)); eqs.append(E); cums.append(c)
            wls.append(wl); wss.append(ws); tos.append(to_day); costs_paid.append(cost_day); funds.append(fund_day)
            to_day = 0.0; cost_day = 0.0; fund_day = 0.0

    idx = pd.DatetimeIndex(days).floor('D'); eq = np.array(eqs); prev = np.concatenate([[1.0], eq[:-1]])
    D = pd.DataFrame({'eq': eq, 'ret': eq / prev - 1, 'to': tos, 'cost': costs_paid}, index=idx)
    D['fund'] = np.array(funds) / prev
    cums = np.array(cums); dc = np.diff(np.concatenate([np.zeros((1,) + cums.shape[1:]), cums]), axis=0) / prev[:, None, None, None]
    wls = np.array(wls); wss = np.array(wss)
    for a, sl in enumerate(sleeves):
        D[f'pl_{sl.name}'] = dc[:, a, 0, :].sum(axis=1); D[f'ps_{sl.name}'] = dc[:, a, 1, :].sum(axis=1)
        D[f'wl_{sl.name}'] = wls[:, a]; D[f'ws_{sl.name}'] = wss[:, a]
    for j, s in enumerate(mkt.syms):
        D[f'p_{s}'] = dc[:, :, :, j].sum(axis=(1, 2))
    D['pl'] = dc[:, :, 0, :].sum(axis=(1, 2)); D['ps'] = dc[:, :, 1, :].sum(axis=(1, 2))
    D['wl'] = wls.sum(axis=1); D['ws'] = wss.sum(axis=1)
    T = pd.DataFrame(trades, columns=['sleeve', 'sym', 'dir', 'et', 'xt', 'epx', 'xpx', 'pnl', 'fees', 'fund', 'reason', 'hours', 'risk'])
    info['open_at_end'] = len(pos)
    return {'daily': D, 'trades': T, 'info': info}
