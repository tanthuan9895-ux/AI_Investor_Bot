"""Round 8 (2026-12-30): "a trade every day and a profit every day?"  Shared code.

Three registered families (a fourth, grid / range trading, is NOT modelled: the engine fills market orders at the
next 1h open and cannot represent a ladder of resting limit orders honestly):

  CAR  funding carry, market neutral: long spot + short 1x USD-M perp of the same coin in equal units, funding is
       collected (or paid) every 8 h. Simulated by `carry_sim` below (the engine has no paired legs); prices, funding
       flows and cost constants are the engine's (`engine.Market`, `engine.COSTS`).
  IDS  intraday short in the bear regime: one short per coin per day at a fixed hour, closed the same day
       (stop / target / 23:00 UTC). Simulated by `engine.simulate` on hourly decision rows.
  SCP  small target, wide stop short ("scalp") in the bear regime, same engine.

Conventions: decisions use closed bars only; a daily decision made at 00:00 UTC is filled at the open of the 00:00
hour bar. Carry signals use funding events strictly BEFORE the decision time.
"""
import numpy as np
import pandas as pd
from data import SYMS, TS
from engine import Sleeve, COSTS
import strategies, stats
from r4_common import wilson

EVAL_START = TS('2019-09-11')          # first full day after the BTC funding history starts (ETH 2019-11, BNB 2020-02, SOL 2020-09)
W_SIDE = 0.48                          # carry: spot notional = perp notional = 48 % of equity in total (4 % buffer for costs)
BAND = 0.25                            # carry: both legs are resized when a leg weight is off target by more than 25 %
BEAR_2022 = (TS('2021-12-01'), TS('2023-01-01'))
DAY = pd.Timedelta(days=1)

# ------------------------------------------------------------------------------------------------------------------
# registered grid (28 configurations, 3 families) and 12 sensitivity perturbations of the three reference configurations
BTC, ALL4 = ['BTCUSDT'], list(SYMS)
CONFIGS = {
 'CAR-01': ('CAR', dict(coins=BTC, L=None, thr=0.0)),
 'CAR-02': ('CAR', dict(coins=ALL4, L=None, thr=0.0)),
 'CAR-03': ('CAR', dict(coins=BTC, L=7, thr=0.0)),
 'CAR-04': ('CAR', dict(coins=ALL4, L=7, thr=0.0)),
 'CAR-05': ('CAR', dict(coins=ALL4, L=3, thr=0.0)),
 'CAR-06': ('CAR', dict(coins=ALL4, L=30, thr=0.0)),
 'CAR-07': ('CAR', dict(coins=ALL4, L=7, thr=0.05)),
 'CAR-08': ('CAR', dict(coins=ALL4, L=7, thr=0.10)),
 'CAR-09': ('CAR', dict(coins=BTC, L=7, thr=0.05)),
 'CAR-10': ('CAR', dict(coins=['BTCUSDT', 'ETHUSDT'], L=7, thr=0.0)),
 'IDS-01': ('IDS', dict(entry_hour=0, cond='bear', stop_atr=1.0)),
 'IDS-02': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=1.0)),
 'IDS-03': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=0.5, tgt_R=2.0)),
 'IDS-04': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=1.0, tgt_R=1.0)),
 'IDS-05': ('IDS', dict(entry_hour=0, cond='bear_down_red', stop_atr=1.0)),
 'IDS-06': ('IDS', dict(entry_hour=0, cond='bear_down_green', stop_atr=1.0)),
 'IDS-07': ('IDS', dict(entry_hour=8, cond='bear_down_dayneg', stop_atr=1.0)),
 'IDS-08': ('IDS', dict(entry_hour=8, cond='bear_down_daypos', stop_atr=1.0)),
 'IDS-09': ('IDS', dict(entry_hour=13, cond='bear_down_dayneg', stop_atr=1.0)),
 'IDS-10': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=1.0, coins=BTC)),
 'SCP-01': ('SCP', dict(cond='bear_down', tgt_frac=0.005, stop_frac=0.03, hold_days=1)),
 'SCP-02': ('SCP', dict(cond='bear_down', tgt_frac=0.005, stop_frac=0.05, hold_days=1)),
 'SCP-03': ('SCP', dict(cond='bear_down', tgt_frac=0.010, stop_frac=0.05, hold_days=1)),
 'SCP-04': ('SCP', dict(cond='bear_down', tgt_frac=0.005, stop_frac=0.05, hold_days=5)),
 'SCP-05': ('SCP', dict(cond='bear_down', tgt_frac=0.005, stop_frac=0.10, hold_days=10)),
 'SCP-06': ('SCP', dict(cond='bear_down', tgt_frac=0.010, stop_frac=0.10, hold_days=10)),
 'SCP-07': ('SCP', dict(cond='bear_down', tgt_frac=0.005, stop_frac=0.25, hold_days=30)),
 'SCP-08': ('SCP', dict(cond='none', tgt_frac=0.005, stop_frac=0.10, hold_days=10)),
}
REFERENCE = {'CAR': 'CAR-04', 'IDS': 'IDS-02', 'SCP': 'SCP-04'}          # fixed before any run; perturbed below
PERTURB = {
 'CAR-04~L5': ('CAR', dict(coins=ALL4, L=5, thr=0.0)), 'CAR-04~L10': ('CAR', dict(coins=ALL4, L=10, thr=0.0)),
 'CAR-04~band15': ('CAR', dict(coins=ALL4, L=7, thr=0.0, band=0.15)), 'CAR-04~band35': ('CAR', dict(coins=ALL4, L=7, thr=0.0, band=0.35)),
 'IDS-02~atr075': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=0.75)), 'IDS-02~atr150': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=1.5)),
 'IDS-02~reg80': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=1.0, regime=80)), 'IDS-02~reg120': ('IDS', dict(entry_hour=0, cond='bear_down', stop_atr=1.0, regime=120)),
 'SCP-04~tgt04': ('SCP', dict(cond='bear_down', tgt_frac=0.004, stop_frac=0.05, hold_days=5)), 'SCP-04~tgt06': ('SCP', dict(cond='bear_down', tgt_frac=0.006, stop_frac=0.05, hold_days=5)),
 'SCP-04~stop4': ('SCP', dict(cond='bear_down', tgt_frac=0.005, stop_frac=0.04, hold_days=5)), 'SCP-04~stop6': ('SCP', dict(cond='bear_down', tgt_frac=0.005, stop_frac=0.06, hold_days=5)),
}
SCOPE = {'CAR': 'all', 'IDS': 'bear', 'SCP': 'bear'}                       # days on which the family is supposed to be active


# ------------------------------------------------------------------------------------------------------------------
# family CAR
def trailing_funding_ann(data, sym, days, L):
    """Annualised mean funding rate of `sym` over the L days before each timestamp in `days`, using only funding
    events with time < t (strictly). NaN until L full days of history exist."""
    f = data.funding(sym)
    if not len(f):
        return pd.Series(np.nan, index=days)
    cs = pd.Series(f.funding_rate.values.astype(float), index=pd.DatetimeIndex(f.funding_time)).cumsum()
    eps = pd.Timedelta(seconds=1)
    a = cs.asof(days - eps).values; b = cs.asof(days - L * DAY - eps).values
    first = f.funding_time.iloc[0]
    b = np.where((days - L * DAY) > first, b, np.nan)
    return pd.Series((a - b) / L * 365.0, index=days)


def carry_signal(data, coins=ALL4, L=None, thr=0.0, **_):
    """[decision time (00:00 UTC), SYMS] bool: hold the pair of that coin from this decision to the next.
    L=None: always on once funding history exists; otherwise on iff the trailing L-day funding (annualised) > thr."""
    days = data.panel('spot', '1d', 'close').index + DAY
    on = pd.DataFrame(False, index=days, columns=SYMS)
    for s in coins:
        f = data.funding(s)
        if not len(f):
            continue
        if L is None:
            on[s] = np.asarray(days > f.funding_time.iloc[0])
        else:
            on[s] = (trailing_funding_ann(data, s, days, L) > thr).values
    return on


def mark_high(data, mkt):
    """Hourly mark-price high on the engine grid (perp last-price high where the mark kline is missing, i.e. before
    2019-12-23). Liquidation depends on the mark price; single bad prints of the last price must not count."""
    mh = data.panel('mark', '1h', 'high', mkt.syms).reindex(mkt.H).values.astype(float)
    return np.where(np.isfinite(mh), mh, mkt.PH)


def carry_sim(mkt, on, coins, scen='cons', band=BAND, delay_hours=0, start=None, end=None, w_side=W_SIDE, mark_hi=None):
    """Cash-and-carry account. For every coin in `coins` the slot weight is w_side / len(coins) per leg.
    Entry: buy u units spot at the spot 1h open, sell u units perp at the perp 1h open (equal units = delta neutral).
    Costs per leg and side: fee + spread/slippage of the scenario (spot 10 + 10.5 bps, perp 5 + 10.5 bps at 'cons');
    square-root impact is omitted (zero below the allowance for a 10 000 USDT account in these four markets).
    Funding: cash += units * rate * mark for events after the entry instant (engine convention; negative rate = we pay).
    Rebalance at a daily decision when |leg weight / target - 1| > band: both legs are resized together, which also
    stands for the transfer of collateral between the spot and the futures wallet (perp margin is reset to 1x).
    Equity = cash + spot value - perp liability, marked at 00:00 UTC on spot / perp closes, so the spot-perp basis
    moves the daily mark. info['max_mark_rise_since_sizing'] is the margin monitor: the largest rise of the mark price
    (mark_hi; perp high if not given) above the perp price of the last sizing; a 1x isolated short is liquidated near +95 %.
    Returns dict(daily, trades, info); daily has the engine's columns plus `active`."""
    H = mkt.H; nh = len(H); syms = mkt.syms; S = len(syms); cs = COSTS[scen]
    rs, rp = cs['fs'] + cs['ss'], cs['fp'] + cs['ss']
    w = np.array([w_side / len(coins) if s in coins else 0.0 for s in syms])
    i_start = 0 if start is None else int(np.searchsorted(H.values, np.datetime64(start.tz_convert(None))))
    i_end = nh if end is None else int(np.searchsorted(H.values, np.datetime64(end.tz_convert(None))))
    onv = on[syms].values; ii = mkt.hidx.reindex(on.index).values
    due = {int(i) + delay_hours: k for k, i in enumerate(ii) if np.isfinite(i) and i_start <= int(i) + delay_hours < i_end}
    O, PO, Cff, PCff, FU = mkt.O, mkt.PO, mkt.Cff, mkt.PCff, mkt.FU
    PH = mkt.PH if mark_hi is None else mark_hi
    fund_hours = set(np.nonzero(FU.any(axis=1))[0].tolist())
    visit = sorted(x for x in set(due) | fund_hours | set(np.nonzero(mkt.day_end)[0].tolist()) if i_start <= x < i_end)
    u = np.zeros(S); i0 = np.zeros(S, int); ref = np.zeros(S); seg0 = np.zeros(S, int)
    flow = np.zeros(S); fees = np.zeros(S); fnd = np.zeros(S); eE = np.ones(S)
    st = {'cash': 1.0, 'to': 0.0, 'cost': 0.0, 'fund': 0.0}
    info = {'skipped_no_price': 0, 'rebalances': 0, 'max_mark_rise_since_sizing': 0.0}
    days = []; eqs = []; tos = []; costs = []; funds = []; ws = []; trades = []

    def equity(i):
        return st['cash'] + float(np.nansum(u * (Cff[i] - PCff[i]))) if u.any() else st['cash']

    def excursion(j, i):
        seg = PH[seg0[j]:i + 1, j]
        if np.isfinite(seg).any():
            info['max_mark_rise_since_sizing'] = max(info['max_mark_rise_since_sizing'], float(np.nanmax(seg) / ref[j] - 1))

    def trade(j, i, du, E):
        ps, pp = O[i, j], PO[i, j]; q = abs(du)
        fee = q * ps * rs + q * pp * rp
        d = (-du * ps + du * pp) - fee                 # du > 0: pay for spot, receive the perp sale; du < 0: the reverse
        st['cash'] += d; flow[j] += d; fees[j] += fee
        st['to'] += q * (ps + pp) / E; st['cost'] += fee / E
        if u[j] > 0:
            excursion(j, i)
        u[j] += du; ref[j] = pp; seg0[j] = i

    for i in visit:
        if i in fund_hours and u.any():
            for j in range(S):
                if u[j] > 0 and i0[j] < i and FU[i, j] != 0.0:
                    fl = u[j] * FU[i, j]; st['cash'] += fl; flow[j] += fl; fnd[j] += fl; st['fund'] += fl
        k = due.get(i)
        if k is not None:
            E = equity(i - 1) if i > 0 else st['cash']
            for j in range(S):
                want = bool(onv[k, j]) and w[j] > 0 and bool(mkt.short_ok[i, j])
                if u[j] == 0 and not want:
                    continue
                if not (np.isfinite(O[i, j]) and np.isfinite(PO[i, j])):
                    info['skipped_no_price'] += 1
                    continue
                if u[j] > 0 and not want:
                    trade(j, i, -u[j], E); u[j] = 0.0
                    trades.append((syms[j], H[i0[j]], H[i], flow[j] / eE[j], fees[j] / eE[j], fnd[j] / eE[j], i - i0[j]))
                    flow[j] = fees[j] = fnd[j] = 0.0
                elif u[j] == 0:
                    i0[j] = i; eE[j] = E; trade(j, i, w[j] * E / O[i, j], E)
                elif abs(u[j] * O[i, j] / E / w[j] - 1) > band:
                    trade(j, i, w[j] * E / O[i, j] - u[j], E); info['rebalances'] += 1
        if mkt.day_end[i]:
            E = equity(i)
            days.append(H[i] + pd.Timedelta(hours=1) - DAY); eqs.append(E); tos.append(st['to']); costs.append(st['cost'])
            funds.append(st['fund']); ws.append(float(np.nansum(u * PCff[i])) / E if u.any() else 0.0)
            st['to'] = st['cost'] = st['fund'] = 0.0
    for j in range(S):
        if u[j] > 0:
            excursion(j, i_end - 1)
    eq = np.array(eqs); prev = np.concatenate([[1.0], eq[:-1]])
    D = pd.DataFrame({'eq': eq, 'ret': eq / prev - 1, 'to': tos, 'cost': np.array(costs), 'fund': np.array(funds) / prev,
                      'wl': ws, 'ws': ws}, index=pd.DatetimeIndex(days).floor('D'))
    D['active'] = (D['ws'] > 0) | (D['to'] > 0) | (D['fund'] != 0)
    T = pd.DataFrame(trades, columns=['sym', 'et', 'xt', 'pnl', 'fees', 'fund', 'hours'])
    T = T.astype({'pnl': float, 'fees': float, 'fund': float, 'hours': float})
    info['open_at_end'] = int((u > 0).sum())
    return {'daily': D, 'trades': T, 'info': info}


# ------------------------------------------------------------------------------------------------------------------
# families IDS and SCP (engine sleeves on hourly decision rows)
def bear_by_day(data, regime=100):
    """Series [day (00:00 UTC)] bool: the bear regime known at the open of that day (BTC previous daily close <= SMA)."""
    b = data.panel('spot', '1d', 'close')['BTCUSDT']; s = b.rolling(regime).mean()
    bear = (s.notna() & ~(b > s)); bear.index = bear.index + DAY
    return bear


def intraday_sleeve(data, entry_hour=0, cond='bear_down', stop_atr=None, stop_frac=None, tgt_R=None, tgt_frac=None,
                    hold_days=1, regime=100, coins=ALL4, name='R8'):
    """Short at the open of the `entry_hour` UTC bar of every day on which the state holds, sized min(25 %, 10 % / sigma30).
    State (all from the last CLOSED daily bar): 'bear' = BTC close <= SMA(regime); '_down' = coin close < its SMA50 and
    SMA50 below its value 5 days earlier; '_red' / '_green' = that daily candle closed below / above its open;
    '_dayneg' / '_daypos' = the coin is below / above today's 00:00 open at the decision hour (closed 1h bars only).
    Exit: stop (stop_atr x daily ATR14 above the signal close, or stop_frac from the fill), optional target, and at the
    latest the open of the 23:00 UTC bar of the hold_days-th day."""
    C1 = data.panel('spot', '1h', 'close'); O1 = data.panel('spot', '1h', 'open')
    dec = C1.index + pd.Timedelta(hours=1)
    P = strategies.bars(data, '1d'); C, Op = P['close'], P['open']
    s50 = C.rolling(50).mean(); b = C['BTCUSDT']; sr = b.rolling(regime).mean()

    def to_h(df):                       # a daily value becomes known at the daily close and is valid for the next 24 decisions
        x = df.astype(float).copy(); x.index = x.index + DAY
        return x.reindex(dec).ffill(limit=23)

    ones = pd.DataFrame(1.0, index=C.index, columns=C.columns)
    state = ones.copy()
    if cond.startswith('bear'):
        state = state.mul((sr.notna() & ~(b > sr)).astype(float), axis=0)
    if '_down' in cond:
        state = state * ((C < s50) & (s50 < s50.shift(5))).astype(float)
    if '_red' in cond:
        state = state * (C < Op).astype(float)
    if '_green' in cond:
        state = state * (C > Op).astype(float)
    trig = (to_h(state) > 0.5).values & np.asarray(dec.hour == entry_hour)[:, None]
    if '_day' in cond:
        day_open = O1.where(np.repeat(np.asarray(O1.index.hour == 0)[:, None], O1.shape[1], axis=1)).ffill(limit=23)
        sofar = (C1 / day_open - 1).values
        trig = trig & ((sofar < 0) if '_dayneg' in cond else (sofar > 0))
    trig = trig & np.array([s in coins for s in C.columns])[None, :]
    tw = to_h(pd.DataFrame(strategies.vol_target(C), index=C.index, columns=C.columns)).values
    sl = Sleeve(name=name, dec_times=dec, es=trig, ws=tw, cap=0.25, rearm=False, s_maxbars=24 * hold_days - 1 - entry_hour,
                meta={'cond': cond, 'entry_hour': entry_hour})
    if stop_atr is not None:
        sl.s_stop_px = C1.values + stop_atr * to_h(strategies.atr(P)).values
        sl.s_tgt_R = tgt_R
    else:
        sl.s_stop_frac = stop_frac
        sl.s_tgt_R = tgt_R if tgt_R is not None else (tgt_frac / stop_frac if tgt_frac is not None else None)
    return sl


def ids_sleeve(data, name='IDS', **kw):
    return intraday_sleeve(data, name=name, **kw)


def scp_sleeve(data, name='SCP', **kw):
    return intraday_sleeve(data, name=name, entry_hour=0, **kw)


FAMILIES = {'IDS': ids_sleeve, 'SCP': scp_sleeve}
BUILDERS = {'IDS-02': (ids_sleeve, CONFIGS['IDS-02'][1]), 'IDS-03': (ids_sleeve, CONFIGS['IDS-03'][1]), 'IDS-05': (ids_sleeve, CONFIGS['IDS-05'][1]),
            'IDS-06': (ids_sleeve, CONFIGS['IDS-06'][1]), 'IDS-07': (ids_sleeve, CONFIGS['IDS-07'][1]), 'IDS-08': (ids_sleeve, CONFIGS['IDS-08'][1]),
            'IDS-09': (ids_sleeve, CONFIGS['IDS-09'][1]), 'IDS-10': (ids_sleeve, CONFIGS['IDS-10'][1]),
            'SCP-01': (scp_sleeve, CONFIGS['SCP-01'][1]), 'SCP-05': (scp_sleeve, CONFIGS['SCP-05'][1]), 'SCP-08': (scp_sleeve, CONFIGS['SCP-08'][1])}


def with_active(D):
    D = D.copy(); D['active'] = (D['to'] > 0) | (D['ws'] > 0) | (D['wl'] > 0) | (D['ret'] != 0)
    return D


# ------------------------------------------------------------------------------------------------------------------
# frozen day-level measurement
def losing_streak(r, active):
    """Longest run of losing ACTIVE days; flat or inactive days neither extend nor break a run."""
    best = cur = 0
    for x, a in zip(r, active):
        if not a or x == 0:
            continue
        cur = cur + 1 if x < 0 else 0; best = max(best, cur)
    return int(best)


def _worst_period(d, freq):
    if not len(d):
        return 0.0
    g = (1 + d['ret']).groupby(d.index.tz_localize(None).to_period(freq)).prod() - 1
    return float(g.min())


def day_profile(D, start, end, scope_days=None, mask=None):
    """Day-level statistics inside [start, end). scope_days: Series[day] bool (days on which the rule is meant to act);
    mask: Series[day] bool restricting the measured days (e.g. bear days only; drawdown is then not meaningful)."""
    d = D[(D.index >= start) & (D.index < end)]
    if mask is not None:
        d = d[mask.reindex(d.index).fillna(False).values.astype(bool)]
    r = d['ret'].values; act = d['active'].values.astype(bool); n = len(d); na = int(act.sum())
    ra = r[act]; pos = int((ra > 0).sum()); neg = int((ra < 0).sum())
    out = {'days': n, 'active_days': na, 'active_share_pct': round(100 * na / n, 1) if n else 0.0}
    if scope_days is not None:
        sc = scope_days.reindex(d.index).fillna(False).values.astype(bool)
        out['scope_days'] = int(sc.sum()); out['active_share_of_scope_pct'] = round(100 * float((act & sc).sum()) / float(sc.sum()), 1) if sc.sum() else 0.0
    if n == 0 or na == 0:
        out.update({'pos_days': 0, 'pos_share_pct': 0.0, 'net_pct': 0.0})
        return out
    lo, hi = wilson(pos, na); net = float(np.prod(1 + r) - 1); yrs = n / 365.0
    g = float(ra[ra > 0].sum()); b = float(-ra[ra < 0].sum()); mw = float(ra[ra > 0].mean()) if pos else 0.0
    out.update({'pos_days': pos, 'neg_days': neg, 'flat_active_days': na - pos - neg,
                'pos_share_pct': round(100 * pos / na, 1), 'pos_share_ci95': [round(100 * lo, 1), round(100 * hi, 1)],
                'net_pct': round(100 * net, 3), 'ann_pct': round(100 * ((1 + net) ** (1 / yrs) - 1), 3) if net > -1 else -100.0,
                'avg_day_bps': round(1e4 * float(r.mean()), 3), 'avg_active_day_bps': round(1e4 * float(ra.mean()), 3),
                'median_active_day_bps': round(1e4 * float(np.median(ra)), 3),
                'avg_win_day_bps': round(1e4 * mw, 3), 'avg_loss_day_bps': round(1e4 * float(ra[ra < 0].mean()), 3) if neg else 0.0,
                'day_pf': round(g / b, 3) if b > 0 else 99.0,
                'worst_day_pct': round(100 * float(r.min()), 3), 'best_day_pct': round(100 * float(r.max()), 3),
                'worst_day': str(d.index[int(r.argmin())])[:10],
                'worst_day_in_avg_win_days': round(float(-r.min() / mw), 1) if mw > 0 and r.min() < 0 else 0.0,
                'worst_week_pct': round(100 * _worst_period(d, 'W'), 3), 'worst_month_pct': round(100 * _worst_period(d, 'M'), 3),
                'maxdd_pct': round(100 * stats.maxdd(r), 3), 'losing_streak_days': losing_streak(r, act),
                'sharpe': round(stats.sharpe(r), 3), 'underwater_days': stats.underwater_days(r),
                'funding_pct': round(100 * float(d['fund'].sum()), 3), 'cost_pct': round(100 * float(d['cost'].sum()), 3),
                'fund_neg_day_share_pct': round(100 * float((d['fund'].values[act] < 0).mean()), 1),
                'fund_pos_day_share_pct': round(100 * float((d['fund'].values[act] > 0).mean()), 1)})
    return out


def trade_profile(T, start, end):
    t = T[(T.et >= start) & (T.et < end)]; n = len(t)
    if n == 0:
        return {'trades': 0}
    w = t.pnl > 0; g = float(t.pnl[w].sum()); b = float(-t.pnl[t.pnl < 0].sum()); o = t.sort_values(['xt', 'et'])
    best = cur = 0
    for x in (o.pnl.values > 0):
        cur = 0 if x else cur + 1; best = max(best, cur)
    out = {'trades': int(n), 'win_pct': round(100 * float(w.mean()), 1), 'pf': round(g / b, 3) if b > 0 else 99.0,
           'pnl_sum_pct': round(100 * float(t.pnl.sum()), 3), 'avg_win_pct_eq': round(100 * float(t.pnl[w].mean()), 4) if w.any() else 0.0,
           'avg_loss_pct_eq': round(100 * float(t.pnl[~w].mean()), 4) if (~w).any() else 0.0,
           'worst_trade_pct_eq': round(100 * float(t.pnl.min()), 3), 'max_consec_losses': int(best),
           'avg_hold_h': round(float(t.hours.mean()), 1), 'fees_pct_eq': round(100 * float(t.fees.sum()), 3),
           'funding_pct_eq': round(100 * float(t.fund.sum()), 3)}
    if 'reason' in t:
        out['exit_reasons'] = {k: int(v) for k, v in t.reason.value_counts().items()}
    return out


def eval_rules(pD, pBear, robust, pV, pH):
    """FREEZE-R8 rules. pD / pBear / pV / pH: day_profile dicts (tier D, bear 2022 episode, tier V, tier H);
    robust: {'stress': profile, 'delay1h': profile} on D. Returns (rules dict, status)."""
    g = lambda p, k, dflt=0.0: p.get(k, dflt)
    has = pD.get('active_days', 0) > 0
    R = {
     'E0_every_day': has and g(pD, 'pos_share_pct') >= 100.0,
     'D1_activity': g(pD, 'active_share_of_scope_pct') >= 50.0,
     'D2_pos_days': has and g(pD, 'pos_share_pct') >= 60.0 and pD['pos_share_ci95'][0] >= 55.0,
     'D3_profit': has and g(pD, 'net_pct') > 0 and g(pD, 'day_pf') >= 1.3 and pD.get('boot_p_sharpe_le_0', 1.0) < 0.05,
     'D4_tail': has and g(pD, 'worst_day_pct') >= -1.5 and g(pD, 'worst_month_pct') >= -3.0 and g(pD, 'maxdd_pct') >= -6.0
                and g(pD, 'worst_day_in_avg_win_days', 99.0) <= 15.0,
     'D5_streak': has and g(pD, 'losing_streak_days', 99) <= 7,
     'D6_cost_delay': all(g(p, 'net_pct') > 0 and g(p, 'pos_share_pct') >= 55.0 for p in robust.values()) and len(robust) > 0,
     'D7_bear_2022': g(pBear, 'net_pct') > 0 and g(pBear, 'pos_share_pct') >= 55.0,
     'V1_validation': (g(pV, 'net_pct') > 0 and g(pV, 'pos_share_pct') >= 55.0 and g(pV, 'worst_day_pct', -99.0) >= -1.5 and g(pV, 'maxdd_pct', -99.0) >= -6.0
                       and (g(pH, 'active_days', 0) < 20 or g(pH, 'net_pct') >= 0)),
    }
    fail = (not has) or g(pD, 'net_pct') <= 0 or g(pD, 'pos_share_pct') < 50.0 or g(pD, 'day_pf') < 1.1 or g(pV, 'net_pct') <= 0
    need = [k for k in R if k != 'E0_every_day']
    status = 'FAIL' if fail else ('PASS' if all(R[k] for k in need) else 'INCONCLUSIVE')
    return {k: bool(v) for k, v in R.items()}, status
