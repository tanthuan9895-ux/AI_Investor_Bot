"""Round 7 (diagnostic, not a strategy trial): the frozen live strategy v12 with 2x and 3x leverage.

    python research/r7_leverage.py     # registers LEV-R7-V12 (engine_check, round 7, no budget), runs, writes results/r7/

Nothing is tuned: signals, sizing rule (min(25 %, 10 % / sigma30)), stops and exits are the frozen v12 of strategies.py.
Only the instrument and the notional multiplier change:

  * a leveraged long is an isolated-margin USD-M perp long with notional = L x (unleveraged v12 notional) and
    margin = notional / L (so the margin posted equals the cash the unleveraged strategy would have spent on spot);
    the 25 % per-coin cap and the daily trim cap scale with L (cap on notional = L x 25 % of equity);
  * prices: perp 1h klines (fills, marks to market), mark-price 1h klines (liquidation), stored funding rates
    (settled every 8h; a long pays units x rate x mark when the rate is positive);
  * liquidation (isolated): margin + unrealised pnl <= MMR x notional at the mark price, tested on every 1h
    mark-price low (long) / high (short). The whole remaining margin is lost (the residual maintenance margin is
    assumed to be consumed by the liquidation fee). Funding paid is taken from the isolated margin, funding received
    goes to the free balance. No margin is ever added to a position;
  * margin must be available: free balance = wallet - posted margins (unrealised profit of an isolated position is
    not usable); an entry that does not fit is scaled down or skipped, exactly as in engine.py;
  * no re-leveraging inside a trade: the effective leverage of a winning position falls, that of a losing one rises.

simulate_lev() is a port of engine.simulate() for one signal-mode sleeve; with spot longs and 1x shorts it reproduces
the engine (tests/test_r7.py), which ties every leveraged number to the benchmarked baseline.
Perp longs are observable only once perp klines and funding exist: the main window starts when all four perps are
listed (2020-09-15); a secondary window starts with the BTC perp (2019-09-11), each coin joining at its listing.
"""
import json, os, sys
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import registry, stats, strategies
from data import Data, TS, SYMS, D_END, V_END, H_END
from engine import Market, simulate, COSTS, EQUITY_USDT

OUT = os.path.join(HERE, 'results', 'r7')
LOOK = 'LEV-R7-V12'
ANCHOR_LAST_DAY = TS('2026-12-21')
# Maintenance-margin rate of the first notional tier (ASSUMPTION, Binance-like; see the report). Positions here are
# small (<= 0.75 x a 10k account), so only the first tier applies and the maintenance amount is zero.
MMR = {'BTCUSDT': 0.005, 'ETHUSDT': 0.005, 'SOLUSDT': 0.010, 'BNBUSDT': 0.010}
BOOT = dict(reps=5000, seed=7, mean_block=10)
TRADE_COLS = ['sleeve', 'sym', 'dir', 'et', 'xt', 'epx', 'xpx', 'pnl', 'fees', 'fund', 'reason', 'hours', 'risk',
              'inst', 'lev', 'mae', 'buf', 'margin_eq']

#                 long leverage per coin (BTC, ETH, SOL, BNB) / perp long? / short leverage
VARIANTS = {
    'BASE':  dict(ll=[1, 1, 1, 1], perp=[0, 0, 0, 0], ls=1, label='v12 as live: spot long 1x, perp short 1x'),
    'P1':    dict(ll=[1, 1, 1, 1], perp=[1, 1, 1, 1], ls=1, label='perp long 1x (instrument effect only), short 1x'),
    'L2':    dict(ll=[2, 2, 2, 2], perp=[1, 1, 1, 1], ls=1, label='long book 2x, short 1x'),
    'L3':    dict(ll=[3, 3, 3, 3], perp=[1, 1, 1, 1], ls=1, label='long book 3x, short 1x'),
    'L2B':   dict(ll=[2, 2, 2, 2], perp=[1, 1, 1, 1], ls=2, label='both books 2x'),
    'L3B':   dict(ll=[3, 3, 3, 3], perp=[1, 1, 1, 1], ls=3, label='both books 3x'),
    'L2BE':  dict(ll=[2, 2, 1, 1], perp=[1, 1, 0, 0], ls=1, label='2x on BTC+ETH longs only; SOL/BNB spot 1x, short 1x'),
    'L3BE':  dict(ll=[3, 3, 1, 1], perp=[1, 1, 0, 0], ls=1, label='3x on BTC+ETH longs only; SOL/BNB spot 1x, short 1x'),
}


def mark_arrays(data, mkt):
    """Hourly mark-price low / high on the engine grid; perp last-price low / high where the mark kline is missing
    (mark klines start 2019-12-23; before that the last price is the only observable)."""
    g = lambda col: data.panel('mark', '1h', col, mkt.syms).reindex(mkt.H).values.astype(float)
    ml, mh = g('low'), g('high')
    return np.where(np.isfinite(ml), ml, mkt.PL), np.where(np.isfinite(mh), mh, mkt.PH)


def liq_price(sgn, units, entry, margin, mmr):
    """Isolated-margin liquidation mark price. sgn +1 long / -1 short.
    margin + sgn * units * (m - entry) = mmr * units * m   ->   m = (units * entry - sgn * margin) / (units * (1 - sgn * mmr))"""
    return (units * entry - sgn * margin) / (units * (1.0 - sgn * mmr))


class _Pos:
    __slots__ = ('units', 'entry', 'stop', 'tgt', 'k0', 'i0', 't0', 'eE', 'flow', 'fees', 'fund', 'resv', 'mfund', 'risk',
                 'perp', 'lev', 'mae', 'buf', 'm0')

    def __init__(self):
        self.units = 0.0; self.entry = 0.0; self.stop = None; self.tgt = None; self.k0 = 0; self.i0 = 0; self.t0 = None
        self.eE = 1.0; self.flow = 0.0; self.fees = 0.0; self.fund = 0.0; self.resv = 0.0; self.mfund = 0.0; self.risk = None
        self.perp = False; self.lev = 1.0; self.mae = 0.0; self.buf = np.inf; self.m0 = 0.0


def simulate_lev(mkt, sl, ML, MH, lev_long=1.0, long_perp=True, lev_short=1.0, scen='cons', delay_hours=0, start=None,
                 end=None, mmr=None, require_perp=False, cost_mult=1.0):
    """One signal-mode sleeve in one account. Longs: spot (long_perp False, leverage must be 1) or isolated perp with
    leverage lev_long (scalar or per symbol). Shorts: isolated perp with leverage lev_short.
    require_perp: a spot long may only be opened once the coin's perp is listed (like-for-like baseline in the
    staggered window). Returns dict(daily, trades, liqs, info) with the columns of engine.simulate plus extras."""
    H = mkt.H; nh = len(H); S = len(mkt.syms); cs = COSTS[scen]
    fs, fp, ss, allow, kimp = cs['fs'] * cost_mult, cs['fp'] * cost_mult, cs['ss'] * cost_mult, cs['allow'] * cost_mult, cs['k']
    LL = np.broadcast_to(np.asarray(lev_long, float), (S,)).copy(); LP = np.broadcast_to(np.asarray(long_perp, bool), (S,)).copy()
    assert np.all(LP | (LL == 1.0)), 'a spot long cannot be leveraged'
    LS = float(lev_short)
    mm = np.array([(mmr or MMR).get(s, 0.01) for s in mkt.syms])
    i_start = 0 if start is None else int(np.searchsorted(H.values, np.datetime64(start.tz_convert(None))))
    i_end = nh if end is None else int(np.searchsorted(H.values, np.datetime64(end.tz_convert(None))))
    due = {}
    for k, i in enumerate(mkt.hidx.reindex(sl.dec_times).values):
        if np.isfinite(i):
            i = int(i) + delay_hours
            if i_start <= i < i_end:
                due.setdefault(i, []).append(k)
    pos = {}                                # (book, j) -> _Pos ; book 0 = long, 1 = short
    armL = np.ones(S, bool); armS = np.ones(S, bool)
    cash = 1.0                              # wallet: posted margins are part of it, unrealised perp pnl is not
    cum = np.zeros((2, S))
    days = []; eqs = []; cums = []; rows = []
    trades = []; liqs = []; pending = []
    info = {'cash_limited': 0, 'skipped_no_cash': 0, 'liquidations': 0, 'deferred_fills': 0, 'loss_floored': 0, 'min_free_frac': 1.0}
    acc = {'to': 0.0, 'cost': 0.0, 'fundL': 0.0, 'fundS': 0.0}
    O, Cff, PO, PH, PL, PCff, FU = mkt.O, mkt.Cff, mkt.PO, mkt.PH, mkt.PL, mkt.PCff, mkt.FU
    fund_hours = set(np.nonzero(FU.any(axis=1))[0].tolist())

    def value(p, b, j, i_close):
        """contribution of an open position to equity beyond the wallet"""
        if p.perp:
            return (1 if b == 0 else -1) * p.units * (PCff[i_close, j] - p.entry)
        return p.units * Cff[i_close, j]

    def equity(i_close):
        return cash + sum(value(p, b, j, i_close) for (b, j), p in pos.items())

    def rate(i, j, perp, notional_frac, E):
        r = (fp if perp else fs) + ss
        if kimp > 0:
            sig = (mkt.sig_p if perp else mkt.sig_s)[i, j]; qv = (mkt.qv_p if perp else mkt.qv_s)[i, j]
            if not (np.isfinite(sig) and np.isfinite(qv) and qv > 0):
                sig, qv = mkt.sig_s[i, j], mkt.qv_s[i, j]
            if np.isfinite(sig) and np.isfinite(qv) and qv > 0:
                r += max(0.0, kimp * sig * np.sqrt(abs(notional_frac) * E * EQUITY_USDT / qv) - allow)
        return r

    def avail():
        return cash - sum(p.resv + p.mfund for p in pos.values() if p.perp)      # wallet minus the margins still posted

    def record(book, j, i, p, xpx, reason):
        cum[book, j] += p.flow
        trades.append((sl.name, mkt.syms[j], 1 if book == 0 else -1, p.t0, H[i], p.entry, xpx, p.flow / p.eE, p.fees / p.eE,
                       p.fund / p.eE, reason, i - p.i0, p.risk, 'perp' if p.perp else 'spot', p.lev, p.mae,
                       p.buf if np.isfinite(p.buf) else None, p.m0 / p.eE))
        del pos[(book, j)]

    def trade(book, j, i, du, px, E, reason=None):
        """du > 0 opens / adds, du < 0 reduces. Returns executed du."""
        nonlocal cash
        key = (book, j); p = pos.get(key)
        perp = bool(book == 1 or LP[j]); lev = LS if book == 1 else LL[j]
        if du > 0:
            r = rate(i, j, perp, du * px / E, E)
            need = du * px * (1.0 / lev + r) if perp else du * px * (1 + r)
            av = avail()
            if need > av:
                if av < 0.1 * need:
                    info['skipped_no_cash'] += 1
                    return 0.0
                du *= av / need * 0.9999; info['cash_limited'] += 1
            fee = du * px * r
            if p is None:
                p = pos[key] = _Pos(); p.i0 = i; p.t0 = H[i]; p.eE = E; p.perp = perp; p.lev = lev
            if perp:
                cash -= fee; p.flow -= fee; p.resv += du * px / lev; p.m0 += du * px / lev
            else:
                cash -= du * px + fee; p.flow -= du * px + fee
            p.entry = (p.entry * p.units + px * du) / (p.units + du); p.units += du; p.fees += fee
        else:
            du = -min(-du, p.units); q = -du
            r = rate(i, j, p.perp, q * px / E, E); fee = q * px * r
            if p.perp:
                share = q / p.units; real = (1 if book == 0 else -1) * q * (px - p.entry)
                floor = -(p.resv + p.mfund) * share                 # isolated: a position cannot lose more than its margin
                if real < floor:
                    real = floor; info['loss_floored'] += 1
                cash += real - fee; p.flow += real - fee
                p.resv *= 1 - share; p.mfund *= 1 - share
            else:
                cash += q * px - fee; p.flow += q * px - fee
            p.units -= q; p.fees += fee
            if p.units <= 1e-15:
                record(book, j, i, p, px, reason or 'sig')
        acc['to'] += abs(du) * px / E; acc['cost'] += fee / E
        return du

    def liquidate(book, j, i, lp, E):
        nonlocal cash
        p = pos[(book, j)]; loss = p.resv + p.mfund          # remaining isolated margin, lost in full
        cash -= loss; p.flow -= loss
        liqs.append({'time': H[i], 'sym': mkt.syms[j], 'dir': 1 if book == 0 else -1, 'lev': p.lev, 'entry_time': p.t0,
                     'entry': p.entry, 'liq_price': lp, 'margin_lost_pct_eq': 100 * loss / E, 'trade_pnl_pct_entry_eq': 100 * p.flow / p.eE})
        info['liquidations'] += 1
        record(book, j, i, p, lp, 'liq')

    def decide(k, j, i, E):
        pl_ = pos.get((0, j)); ps_ = pos.get((1, j))
        el = sl.el is not None and bool(sl.el[k, j]); es = sl.es is not None and bool(sl.es[k, j])
        xl = sl.xl is not None and bool(sl.xl[k, j]); xs = sl.xs is not None and bool(sl.xs[k, j])
        if not el: armL[j] = True
        if not es: armS[j] = True
        if pl_ is not None:
            px = (PO if pl_.perp else O)[i, j]
            if not np.isfinite(px):
                return False
            reason = 'sig' if xl else ('time' if (sl.l_maxbars is not None and k - pl_.k0 >= sl.l_maxbars) else None)
            if reason:
                trade(0, j, i, -pl_.units, px, E, reason)
                if reason != 'sig' and sl.rearm: armL[j] = False
                pl_ = None
            elif sl.trim_cap is not None:
                ref = (PCff if pl_.perp else Cff)[i - 1, j]; capn = sl.trim_cap * pl_.lev
                if pl_.units * ref / E > capn:
                    trade(0, j, i, -(pl_.units - capn * E / ref), px, E, 'trim')
        if ps_ is not None:
            px = PO[i, j]
            if not np.isfinite(px):
                return False
            reason = 'sig' if xs else ('time' if (sl.s_maxbars is not None and k - ps_.k0 >= sl.s_maxbars) else None)
            if reason:
                trade(1, j, i, -ps_.units, px, E, reason)
                if reason != 'sig' and sl.rearm: armS[j] = False
                ps_ = None
        if pl_ is None and ps_ is None:
            book = None
            l_ok = mkt.short_ok[i, j] if (LP[j] or require_perp) else True
            if el and armL[j] and not xl and sl.wl is not None and np.isfinite(sl.wl[k, j]) and sl.wl[k, j] > 0 and l_ok:
                book = 0
            elif es and armS[j] and not xs and sl.ws is not None and np.isfinite(sl.ws[k, j]) and sl.ws[k, j] > 0 and mkt.short_ok[i, j]:
                book = 1
            if book is not None:
                perp = book == 1 or LP[j]
                px = (PO if perp else O)[i, j]
                if not np.isfinite(px):
                    return False
                f = min((sl.wl if book == 0 else sl.ws)[k, j], sl.cap) * (LL[j] if book == 0 else LS)
                du = trade(book, j, i, f * E / px, px, E)
                if du > 0:
                    p = pos[(book, j)]; p.k0 = k
                    sgn = 1 if book == 0 else -1
                    spx = sl.l_stop_px if book == 0 else sl.s_stop_px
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
        return True

    for i in range(i_start, i_end):
        d = due.get(i)
        if not (d or pending or pos or mkt.day_end[i]):
            continue
        # 1. funding: a short receives units * rate * mark, a perp long pays it (rate > 0)
        if i in fund_hours:
            for (b, j), p in pos.items():
                if p.perp and p.i0 < i and FU[i, j] != 0.0:
                    fl = (1 if b == 1 else -1) * p.units * FU[i, j]
                    cash += fl; p.flow += fl; p.fund += fl
                    if fl < 0: p.mfund += fl                      # paid out of the isolated margin
                    acc['fundS' if b == 1 else 'fundL'] += fl
        # 2. decisions at this open
        if d or pending:
            E = equity(i - 1) if i > 0 else cash
            todo = pending + [(k, j) for k in (d or []) for j in range(S)]
            if d and pending:
                todo = [(k, j) for k in d for j in range(S)]      # a newer decision supersedes every deferred one
            pending = []
            for (k, j) in todo:
                if not decide(k, j, i, E):
                    pending.append((k, j)); info['deferred_fills'] += 1
            if pos:
                info['min_free_frac'] = min(info['min_free_frac'], avail() / E)
        # 3. intrabar: liquidation (mark price), stops / targets (last price)
        if pos:
            for key in list(pos.keys()):
                b, j = key; p = pos[key]
                if not p.perp:
                    if not np.isfinite(O[i, j]) or (p.stop is None and p.tgt is None):
                        continue
                    o = O[i, j]
                    if p.stop is not None and o <= p.stop: xp, rs = o, 'stop'
                    elif p.stop is not None and mkt.Lo[i, j] <= p.stop: xp, rs = p.stop, 'stop'
                    elif p.tgt is not None and mkt.Hi[i, j] >= p.tgt: xp, rs = p.tgt, 'tgt'
                    else: continue
                else:
                    o = PO[i, j]
                    if not np.isfinite(o):
                        continue
                    sgn = 1 if b == 0 else -1
                    lq = liq_price(sgn, p.units, p.entry, p.resv + p.mfund, mm[j])
                    Eh = None
                    if b == 0:
                        lo_m = min(ML[i, j], o) if np.isfinite(ML[i, j]) else o
                        p.mae = min(p.mae, lo_m / p.entry - 1)
                        if lq > 0: p.buf = min(p.buf, lo_m / lq - 1)
                        st = p.stop if p.stop is not None else -np.inf
                        if lo_m <= lq and (st < lq or o <= lq):
                            liquidate(0, j, i, lq, equity(i - 1) if i > 0 else cash); armL[j] = False
                            continue
                        if o <= st: xp, rs = o, 'stop'
                        elif PL[i, j] <= st: xp, rs = st, 'stop'
                        elif p.tgt is not None and PH[i, j] >= p.tgt: xp, rs = p.tgt, 'tgt'
                        else: continue
                    else:
                        hi_m = max(MH[i, j], o) if np.isfinite(MH[i, j]) else o
                        p.mae = min(p.mae, 1 - hi_m / p.entry); p.buf = min(p.buf, lq / hi_m - 1)
                        st = p.stop if p.stop is not None else np.inf
                        if hi_m >= lq and (st > lq or o >= lq):
                            liquidate(1, j, i, lq, equity(i - 1) if i > 0 else cash); armS[j] = False
                            continue
                        if o >= st: xp, rs = o, 'stop'
                        elif PH[i, j] >= st: xp, rs = st, 'stop'
                        elif p.tgt is not None and PL[i, j] <= p.tgt: xp, rs = p.tgt, 'tgt'
                        else: continue
                Eh = equity(i - 1) if i > 0 else cash
                trade(b, j, i, -p.units, xp, Eh, rs)
                if sl.rearm:
                    (armL if b == 0 else armS)[j] = False
        # 4. daily mark
        if mkt.day_end[i]:
            E = equity(i); c = cum.copy(); wl = ws = mg = 0.0
            for (b, j), p in pos.items():
                c[b, j] += p.flow + value(p, b, j, i)
                n = p.units * (PCff if p.perp else Cff)[i, j]
                if b == 0: wl += n / E
                else: ws += n / E
                if p.perp: mg += (p.resv + p.mfund) / E
            days.append(H[i] + pd.Timedelta(hours=1) - pd.Timedelta(days=1)); eqs.append(E); cums.append(c)
            rows.append((wl, ws, mg, acc['to'], acc['cost'], acc['fundL'], acc['fundS']))
            acc = {k_: 0.0 for k_ in acc}

    idx = pd.DatetimeIndex(days).floor('D'); eq = np.array(eqs); prev = np.concatenate([[1.0], eq[:-1]])
    rows = np.array(rows).reshape(len(eq), 7)
    D = pd.DataFrame({'eq': eq, 'ret': eq / prev - 1, 'to': rows[:, 3], 'cost': rows[:, 4]}, index=idx)
    D['fund'] = (rows[:, 5] + rows[:, 6]) / prev; D['fundL'] = rows[:, 5] / prev; D['fundS'] = rows[:, 6] / prev
    cums = np.array(cums).reshape(len(eq), 2, S)
    dc = np.diff(np.concatenate([np.zeros((1, 2, S)), cums]), axis=0) / prev[:, None, None]
    for j, s in enumerate(mkt.syms):
        D[f'p_{s}'] = dc[:, :, j].sum(axis=1)
    D['pl'] = dc[:, 0, :].sum(axis=1); D['ps'] = dc[:, 1, :].sum(axis=1)
    D['wl'] = rows[:, 0]; D['ws'] = rows[:, 1]; D['margin'] = rows[:, 2]
    T = pd.DataFrame(trades, columns=TRADE_COLS)
    info['open_at_end'] = len(pos)
    return {'daily': D, 'trades': T, 'liqs': pd.DataFrame(liqs), 'info': info}


# ------------------------------------------------------------------------------------------------ measurements
def window_metrics(r, start=None, end=None):
    """stats.metrics on a window plus the leverage-specific numbers (worst month / trade, liquidations, funding per year)."""
    D, T = r['daily'], r['trades']
    m = stats.metrics(D, T, start=start, end=end)
    d = D
    if start is not None: d = d[d.index >= start]
    if end is not None: d = d[d.index < end]
    t = T
    if start is not None: t = t[t.et >= start]
    if end is not None: t = t[t.et < end]
    yrs = len(d) / stats.ANN
    mo = (1 + d['ret']).groupby([d.index.year, d.index.month]).prod() - 1
    keep = ('days', 'net_pct', 'cagr_pct', 'sharpe', 'sortino', 'maxdd_pct', 'underwater_days', 'expo_long', 'expo_short',
            'turnover_yr', 'cost_pct_yr', 'years', 'pos_years', 'trades', 'n_long', 'n_short', 'pf', 'win_pct', 'sym_pct')
    o = {k: m[k] for k in keep if k in m}
    o['vol_pct'] = round(100 * float(d['ret'].std(ddof=1) * np.sqrt(stats.ANN)), 1)
    o['worst_month_pct'] = round(100 * float(mo.min()), 1); o['worst_month'] = '%d-%02d' % mo.idxmin()
    o['worst_day_pct'] = round(100 * float(d['ret'].min()), 1)
    o['worst_trade_pct_eq'] = round(100 * float(t.pnl.min()), 2) if len(t) else None
    o['liquidations'] = int((t.reason == 'liq').sum()) if len(t) else 0
    for c, k in (('fundL', 'funding_long_pct_yr'), ('fundS', 'funding_short_pct_yr')):
        o[k] = round(100 * float(d[c].sum() / yrs), 2) if c in d and yrs > 0 else None
    o['funding_pct_yr'] = round(100 * float(d['fund'].sum() / yrs), 2) if yrs > 0 else None
    o['max_long_notional_x'] = round(float(d['wl'].max()), 2)
    if 'margin' in d: o['max_margin_frac'] = round(float(d['margin'].max()), 2)
    return o


def boot_risk(r, horizon=None, mean_block=10, reps=5000, seed=7, demean=False):
    """Stationary bootstrap of daily returns: distribution of the maximum drawdown and of terminal wealth over
    `horizon` days (default: sample length). demean=True removes the average daily return (no-edge world)."""
    r = np.asarray(r, float)
    if demean: r = r - r.mean()
    n = len(r); h = n if horizon is None else int(horizon)
    idx = stats.sb_indices(n, mean_block, reps, seed)
    if h <= n: idx = idx[:, :h]
    else: idx = np.concatenate([idx, stats.sb_indices(n, mean_block, reps, seed + 1)], axis=1)[:, :h]
    eq = np.cumprod(1 + np.maximum(r[idx], -0.999999), axis=1)
    pk = np.maximum(np.maximum.accumulate(eq, axis=1), 1.0); dd = (eq / pk - 1).min(axis=1); tw = eq[:, -1]
    q = lambda x, ps: [round(float(v), 3) for v in np.percentile(x, ps)]
    return {'horizon_days': h, 'mean_block': mean_block, 'reps': reps, 'demeaned': bool(demean),
            'maxdd_pct_p50_p75_p90_p95_p99': [round(-100 * v, 1) for v in np.percentile(-dd, [50, 75, 90, 95, 99])],
            'p_dd_ge_30': round(float((dd <= -0.30).mean()), 4), 'p_dd_ge_50': round(float((dd <= -0.50).mean()), 4),
            'p_dd_ge_80': round(float((dd <= -0.80).mean()), 4),
            'terminal_x_p5_p25_p50_p75_p95': q(tw, [5, 25, 50, 75, 95]), 'p_loss': round(float((tw < 1).mean()), 4),
            'cagr_pct_p5_p50_p95': [round(100 * float(v ** (stats.ANN / h) - 1), 1) for v in np.percentile(tw, [5, 50, 95])]}


def run_variant(mkt, sl, ML, MH, v, **kw):
    s = VARIANTS[v]
    return simulate_lev(mkt, sl, ML, MH, lev_long=s['ll'], long_perp=[bool(x) for x in s['perp']], lev_short=s['ls'], **kw)


def common_start(mkt):
    """first 00:00 UTC at which every coin has perp klines and funding history"""
    first = [mkt.H[np.argmax(mkt.short_ok[:, j])] for j in range(len(mkt.syms))]
    return max(first).ceil('D'), min(first).ceil('D')


def mae_table(T):
    """Adverse excursion of the 1x perp longs on the mark price: how many trades would have reached a liquidation level."""
    t = T[(T.dir > 0) & (T.inst == 'perp')]; out = {'n_long_trades': int(len(t)), 'worst_mae_pct': round(100 * float(t.mae.min()), 1)}
    for L in (2, 3, 4, 5, 7, 10):
        thr = {s: -(1 - (1 - 1.0 / L) / (1 - MMR[s])) for s in SYMS}       # liquidation distance from entry, no funding
        hit = t[[row.mae <= thr[row.sym] for row in t.itertuples()]] if len(t) else t
        out[f'{L}x'] = {'liq_distance_pct_btc': round(100 * thr['BTCUSDT'], 1), 'trades_reaching_it': int(len(hit)),
                        'by_coin': {k[:3]: int(v) for k, v in hit.sym.value_counts().items()}}
    for q in (0.5, 0.9, 0.99):
        out[f'mae_pct_q{int(q * 100)}'] = round(100 * float(t.mae.quantile(1 - q)), 1)
    return out


def closest(T, n=5):
    """the trades that came closest to their liquidation price (buf = worst mark price / liquidation price - 1; < 0 = liquidated)"""
    t = T[T.buf.notna()]; o = {}
    for nm, g in (('long', t[t.dir > 0]), ('short', t[t.dir < 0])):
        if len(g):
            g = g.assign(buf=g.buf.astype(float)).sort_values('buf')
            o[nm] = {'n': int(len(g)), 'trades_within_10pct': int((g.buf < 0.10).sum()), 'liquidated': int((g.reason == 'liq').sum()),
                     'closest': [{'sym': r.sym[:3], 'entry': str(r.et)[:10], 'exit': str(r.xt)[:10], 'buffer_pct': round(100 * r.buf, 1),
                                  'mae_pct': round(100 * r.mae, 1), 'pnl_pct_eq': round(100 * r.pnl, 2), 'exit_reason': r.reason}
                                 for r in g.head(n).itertuples()]}
    return o


def main():
    registry.prereg('engine_check', LOOK, phase=12, round=7,
                    hypothesis='diagnostic: frozen v12 with 2x / 3x isolated-margin perp leverage (funding, liquidation, costs); '
                               'no parameter search, no selection, counts against no budget')
    os.makedirs(OUT, exist_ok=True)
    d = Data('H', look_id=LOOK); mkt = Market(d); ML, MH = mark_arrays(d, mkt)
    assert mkt.H[-1] < H_END and d.end == H_END
    t_all, t_btc = common_start(mkt)
    WIN = {'FULL': (t_all, H_END), 'D': (t_all, D_END), 'V': (D_END, V_END), 'H': (V_END, H_END)}
    sleeve = lambda trim=True: _sl(d, trim)
    out = {'look': LOOK, 'manifest_hash': d.manifest_hash, 'window_start': str(t_all.date()), 'window_start_staggered': str(t_btc.date()),
           'last_day': None, 'mmr': MMR, 'boot': BOOT, 'variants': {k: v['label'] for k, v in VARIANTS.items()}, 'runs': {}, 'info': {}}
    daily = {}; liq_rows = []; keepT = {}; keepS = {}

    def do(tag, v, **kw):
        r = run_variant(mkt, kw.pop('sl'), ML, MH, v, **kw)
        out['runs'].setdefault(tag, {})[v] = {w: window_metrics(r, a, b) for w, (a, b) in WIN.items() if kw.get('start', t_all) == t_all} \
            or {'FULL': window_metrics(r)}
        out['info'].setdefault(tag, {})[v] = r['info']
        if len(r['liqs']):
            x = r['liqs'].copy(); x.insert(0, 'run', tag); x.insert(1, 'variant', v); liq_rows.append(x)
        print(tag, v, {w: (m['cagr_pct'], m['sharpe'], m['maxdd_pct'], m['liquidations']) for w, m in out['runs'][tag][v].items()}, r['info'], flush=True)
        return r

    # engine baseline (the benchmarked code path) on the same window: must agree with BASE of simulate_lev
    eb = simulate(mkt, [sleeve()], scen='cons', start=t_all)
    for v in VARIANTS:
        r = do('cons', v, sl=sleeve(), scen='cons', start=t_all)
        daily[v] = r['daily']['ret']; keepT[v] = r['trades']
        if v == 'BASE':
            out['engine_reconciliation_max_abs_daily_ret_diff'] = float(np.abs(r['daily']['ret'].values - eb['daily']['ret'].values).max())
            out['last_day'] = str(r['daily'].index[-1].date())
            assert r['daily'].index[-1] <= ANCHOR_LAST_DAY
        do('normal', v, sl=sleeve(), scen='normal', start=t_all)
        do('stress', v, sl=sleeve(), scen='stress', start=t_all)
        do('cons_no_trim_delay_1h', v, sl=sleeve(False), scen='cons', delay_hours=1, start=t_all)
        keepS[v] = do('staggered_from_2019', v, sl=sleeve(), scen='cons', start=t_btc, require_perp=True)['trades']
    out['mae_1x_perp_longs'] = mae_table(keepT['P1'])
    out['closest_to_liquidation'] = {v: closest(keepT[v]) for v in ('L2', 'L3', 'L2B', 'L3B')}
    out['closest_to_liquidation_staggered'] = {v: closest(keepS[v]) for v in ('L2', 'L3', 'L2B', 'L3B')}
    # bootstrap of the conservative full-window daily returns
    out['bootstrap'] = {}
    for v, r in daily.items():
        b = {}
        for nm, kw in {'sample_len': {}, '4y': {'horizon': 1461}, '4y_block30': {'horizon': 1461, 'mean_block': 30},
                       '4y_no_edge': {'horizon': 1461, 'demean': True}}.items():
            kk = dict(BOOT); kk.update(kw); b[nm] = boot_risk(r.values, **kk)
        out['bootstrap'][v] = b
    out['paired_vs_base'] = {v: stats.paired_boot(daily[v].values, daily['BASE'].values) for v in VARIANTS if v != 'BASE'}
    pd.DataFrame(daily).round(8).to_csv(os.path.join(OUT, 'daily_returns_cons.csv'), index_label='day')
    (pd.concat(liq_rows) if liq_rows else pd.DataFrame(columns=['run', 'variant'])).to_csv(os.path.join(OUT, 'liquidations.csv'), index=False)
    for v in ('P1', 'L2', 'L3', 'L3B'):
        keepT[v].round(6).to_csv(os.path.join(OUT, f'trades_{v}_cons.csv'), index=False)
    json.dump(out, open(os.path.join(OUT, 'summary.json'), 'w'), indent=1, default=str)
    open(os.path.join(OUT, 'tables.md'), 'w').write(tables(out))
    registry.result(LOOK, round=7, data_manifest_hash=d.manifest_hash,
                    summary={v: {w: {k: m[k] for k in ('cagr_pct', 'sharpe', 'maxdd_pct', 'liquidations')} for w, m in o.items()}
                             for v, o in out['runs']['cons'].items()})
    return out


def _sl(d, trim=True):
    s = strategies.v12_sleeves(d)
    if not trim: s.trim_cap = None
    return s


def tables(out):
    L = []; V = list(out['variants'])
    hdr = '| variant | CAGR % | total % | Sharpe | vol % | max DD % | underwater d | worst month % | worst trade % eq | liq. | funding long %/yr | funding short %/yr | costs %/yr | max long notional x |'
    sep = '|' + '---|' * 14
    def row(v, m):
        return (f"| {v} | {m['cagr_pct']} | {m['net_pct']} | {m['sharpe']} | {m['vol_pct']} | {m['maxdd_pct']} | {m['underwater_days']} | "
                f"{m['worst_month_pct']} ({m['worst_month']}) | {m['worst_trade_pct_eq']} | {m['liquidations']} | {m['funding_long_pct_yr']} | "
                f"{m['funding_short_pct_yr']} | {m['cost_pct_yr']} | {m['max_long_notional_x']} |")
    L.append('Variants: ' + '; '.join(f'**{k}** = {v}' for k, v in out['variants'].items()) + '\n')
    for tag in ('cons', 'normal', 'stress', 'cons_no_trim_delay_1h'):
        for w in ('FULL', 'D', 'V', 'H'):
            L += [f"\n### {tag} / window {w}\n", hdr, sep] + [row(v, out['runs'][tag][v][w]) for v in V]
    L += [f"\n### staggered window from {out['window_start_staggered']} (conservative; a coin joins when its perp is listed)\n", hdr, sep]
    L += [row(v, out['runs']['staggered_from_2019'][v]['FULL']) for v in V]
    ys = sorted({y for v in V for y in out['runs']['cons'][v]['FULL']['years']})
    L += ['\n### per-year return % (conservative)\n', '| variant | ' + ' | '.join(str(y) for y in ys) + ' |', '|' + '---|' * (len(ys) + 1)]
    L += [f"| {v} | " + ' | '.join(str(out['runs']['cons'][v]['FULL']['years'].get(y, '')) for y in ys) + ' |' for v in V]
    L += ['\n### per-year return %, no trim + 1h delay (closest to the live bot)\n', '| variant | ' + ' | '.join(str(y) for y in ys) + ' |', '|' + '---|' * (len(ys) + 1)]
    L += [f"| {v} | " + ' | '.join(str(out['runs']['cons_no_trim_delay_1h'][v]['FULL']['years'].get(y, '')) for y in ys) + ' |' for v in V]
    for nm in ('sample_len', '4y', '4y_block30', '4y_no_edge'):
        L += [f'\n### bootstrap {nm} (conservative daily returns, {out["boot"]["reps"]} paths)\n',
              '| variant | max DD % p50 / p75 / p90 / p95 / p99 | P(DD>=30%) | P(DD>=50%) | P(DD>=80%) | terminal x p5 / p25 / p50 / p75 / p95 | P(loss) | CAGR % p5 / p50 / p95 |', '|' + '---|' * 8]
        for v in V:
            b = out['bootstrap'][v][nm]
            L.append(f"| {v} | {' / '.join(map(str, b['maxdd_pct_p50_p75_p90_p95_p99']))} | {b['p_dd_ge_30']} | {b['p_dd_ge_50']} | {b['p_dd_ge_80']} | "
                     f"{' / '.join(map(str, b['terminal_x_p5_p25_p50_p75_p95']))} | {b['p_loss']} | {' / '.join(map(str, b['cagr_pct_p5_p50_p95']))} |")
    return '\n'.join(L) + '\n'


if __name__ == '__main__':
    main()
