"""Round 5: cycle-aware DCA (accumulation) research. Signals, frozen rules, contribution simulator, metrics.

Investor model (frozen in r5_freeze.py, entry FREEZE-R5):
  * Closed budget. The same external contribution arrives on every decision date for every strategy and for the
    plain-DCA benchmark (monthly: 1 unit on the pay day; weekly: 12 / 52.18 units every Monday). A rule can only
    shift WHEN that money is invested: money not invested waits in a cash reserve that earns 0; buying "more" is
    paid from the reserve and is capped by it. No outside top-ups, no leverage, spot only.
  * Signals are computed from CLOSED daily bars up to the day before the decision; orders fill at the open of the
    decision day at open * (1 +/- cost). cost = fee + spread/slippage per side (CONSERVATIVE 20.5 bps).
  * Action of a decision date = (m, q, s): sell fraction s of the coin holding into the reserve, then buy
    min(reserve, m * contribution + q * reserve).
  * A portfolio is a set of per-coin sub-accounts (weight w of every contribution, own reserve). A coin that is not
    listed yet gets no contribution; its share goes to the listed coins pro rata.
Nothing here imports src/ or touches a database.
"""
import numpy as np
import pandas as pd

SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']
TS = lambda s: pd.Timestamp(s, tz='UTC')
HALVINGS = [TS('2012-11-28'), TS('2016-07-09'), TS('2020-05-11'), TS('2024-04-20')]
COST = {'zero': 0.0, 'normal': 0.0013, 'cons': 0.00205, 'stress': 0.003075}       # per side, spot: fee + spread/slippage
START = TS('2018-04-01')                    # first pay day with a warm SMA200 (BTC history starts 2017-08-17)
END = TS('2026-12-22')                      # exclusive; last bar 2026-12-21 (end of tier H)
EPOCHS = {'E2 2018-04..2020-04': (TS('2018-04-01'), TS('2020-05-01')), 'E3 2020-05..2024-04': (TS('2020-05-01'), TS('2024-05-01')),
          'E4 2024-05..2026-12': (TS('2024-05-01'), END)}
TIERS = {'D': (START, TS('2023-01-01')), 'V': (TS('2023-01-01'), TS('2026-07-01')), 'H': (TS('2026-07-01'), END)}
WEEKS_PER_MONTH = 365.25 / 7 / 12
MIX = {'BTC': {'BTCUSDT': 1.0}, 'BE': {'BTCUSDT': 0.5, 'ETHUSDT': 0.5}, 'EW4': {s: 0.25 for s in SYMS}}


# ------------------------------------------------------------------ data and signals
def build_prices(opens, closes):
    """opens / closes: DataFrames [day, sym] on a regular daily grid (NaN before listing)."""
    P = {'days': opens.index, 'open': opens, 'close': closes}
    P['sig'] = {s: signals(closes[s]) for s in closes.columns}
    return P


def load(look_id):
    from data import Data
    d = Data('H', look_id=look_id)
    return build_prices(d.panel('spot', '1d', 'open'), d.panel('spot', '1d', 'close'))


def signals(close):
    """Signals known at the OPEN of each day: every price-based column uses closes up to the previous day."""
    c = close.astype(float)
    mm = (c / c.rolling(200, min_periods=200).mean()).shift(1)          # Mayer multiple
    dd = (1.0 - c / c.cummax()).shift(1)                                # drawdown from the running all-time high (of the data)
    k = np.full(len(c), np.nan)                                         # months since the last halving (calendar, known in advance)
    for h in HALVINGS:
        k = np.where(c.index >= h, (c.index - h).days / 30.4375, k)
    return pd.DataFrame({'mm': mm, 'dd': dd, 'k': k}, index=c.index)


# ------------------------------------------------------------------ rules -> action arrays (m, q, s) per day
def _tiers(x, bounds, vals, default=1.0):
    x = np.asarray(x, float); out = np.asarray(vals, float)[np.searchsorted(np.asarray(bounds, float), np.nan_to_num(x), side='right')]
    return np.where(np.isnan(x), default, out)


def rule_actions(rule, p, sig):
    """Returns (m, q, s) arrays aligned with sig.index. Monthly units: q and s are per month."""
    n = len(sig); z = np.zeros(n)
    if rule == 'plain':
        return np.ones(n), z, z
    if rule == 'mayer':
        return _tiers(sig['mm'], p['bounds'], p['m']), z, z
    if rule == 'dd':
        return _tiers(sig['dd'], p['bounds'], p['m']), z, z
    if rule == 'halving':
        k = sig['k'].values % 48.0
        m = _tiers(k, p['bounds'], p['m'])
        s = np.where((k >= p['sell_from']) & (k < p['sell_to']), p['sell'], 0.0) if p.get('sell') else z
        q = np.where((k >= p['redeploy_from']) & (k < p['redeploy_to']), p['q'], 0.0) if p.get('q') else z
        return m, q, s
    if rule == 'combo':
        mm = sig['mm'].values; dd = sig['dd'].values; ok = ~(np.isnan(mm) | np.isnan(dd))
        deep = ok & ((mm < p['mm_deep']) | (dd >= p['dd_deep'])); cheap = ok & ~deep & ((mm < p['mm_cheap']) | (dd >= p['dd_cheap']))
        hot = ok & ~deep & ~cheap & (mm > p['mm_hot']); warm = ok & ~deep & ~cheap & ~hot & (mm > p['mm_warm']) & (dd < p['dd_warm'])
        m = np.select([deep, cheap, hot, warm], p['m'], 1.0)
        q = np.select([deep, cheap], [p['q'], p['q'] / 2.0], 0.0)
        return m, q, np.where(hot, p['sell'], 0.0)
    raise KeyError(rule)


_MAYER = {'bounds': [0.8, 1.0, 1.6, 2.4], 'm': [3, 2, 1, 0.5, 0]}
_MAYER2 = {'bounds': [1.0], 'm': [2, 0.5]}
_MAYERDIP = {'bounds': [1.0], 'm': [3, 0]}
_DD = {'bounds': [0.2, 0.4, 0.6], 'm': [0.5, 1, 2, 3]}
_DDDEEP = {'bounds': [0.5], 'm': [0.5, 3]}
_DDATH = {'bounds': [0.1, 0.4], 'm': [0, 1, 2]}
_HAL = {'bounds': [12, 24, 36], 'm': [1, 0, 3, 2]}
_HALMILD = {'bounds': [12, 24], 'm': [1, 0.5, 1.5]}
_HALTP = dict(_HAL, sell=0.05, sell_from=12, sell_to=18, q=1 / 6, redeploy_from=24, redeploy_to=36)
_CMB = {'mm_deep': 0.8, 'dd_deep': 0.6, 'mm_cheap': 1.0, 'dd_cheap': 0.4, 'mm_hot': 2.4, 'mm_warm': 1.6, 'dd_warm': 0.2,
        'm': [3, 2, 0, 0.5], 'q': 1 / 6, 'sell': 0.10}
_CMBNOSELL = dict(_CMB, q=0.0, sell=0.0)
_TPONLY = dict(_CMB, mm_deep=1.0, dd_deep=9.0, mm_cheap=-1.0, dd_cheap=9.0, mm_warm=99.0, m=[1, 1, 0, 1])


def _c(fam, rule, p, mix='BTC', freq='M', own=False, text=''):
    return {'family': fam, 'rule': rule, 'params': p, 'mix': mix, 'freq': freq, 'own_signal': own, 'text': text}


T_MM = 'Mayer multiple (BTC close / SMA200): <0.8 buy 3x, 0.8-1.0 2x, 1.0-1.6 1x, 1.6-2.4 0.5x, >2.4 nothing'
T_MM2 = 'BTC below SMA200 buy 2x, above 0.5x'
T_DIP = 'buy 3x only while BTC is below SMA200, otherwise save'
T_DD = 'BTC drawdown from ATH: <20 % buy 0.5x, 20-40 % 1x, 40-60 % 2x, >=60 % 3x'
T_DDD = 'BTC drawdown >=50 % buy 3x, otherwise 0.5x'
T_DDA = 'BTC within 10 % of ATH buy nothing, 10-40 % 1x, >=40 % 2x'
T_HAL = 'months after halving: 0-12 buy 1x, 12-24 nothing, 24-36 3x, 36-48 2x'
T_HALM = 'months after halving: 0-12 buy 1x, 12-24 0.5x, 24-48 1.5x'
T_HALTP = T_HAL + '; sell 5 % of holdings per month in months 12-18, redeploy 1/6 of reserve per month in months 24-36'
T_CMB = ('deep (Mayer<0.8 or DD>=60 %) 3x + 1/6 of reserve; cheap (Mayer<1 or DD>=40 %) 2x + 1/12 of reserve; hot (Mayer>2.4) buy nothing '
         'and sell 10 % of holdings per month; warm (Mayer>1.6 and DD<20 %) 0.5x; else 1x')
T_CMBN = 'same zones as CMB-01 but multipliers only (no selling, no reserve sweep)'
T_TP = 'plain 1x DCA; Mayer>2.4: stop buying and sell 10 % of holdings per month; Mayer<1: also redeploy 1/6 of reserve per month'

CONFIGS = {
 'MM-01': _c('MM', 'mayer', _MAYER, 'BTC', text=T_MM), 'MM-02': _c('MM', 'mayer', _MAYER, 'BE', text=T_MM),
 'MM-03': _c('MM', 'mayer', _MAYER2, 'BTC', text=T_MM2), 'MM-04': _c('MM', 'mayer', _MAYER2, 'BE', text=T_MM2),
 'MM-05': _c('MM', 'mayer', _MAYERDIP, 'BTC', text=T_DIP), 'MM-06': _c('MM', 'mayer', _MAYERDIP, 'BE', text=T_DIP),
 'MM-07': _c('MM', 'mayer', _MAYER, 'BTC', freq='W', text=T_MM + ' (weekly)'),
 'MM-08': _c('MM', 'mayer', _MAYER, 'BE', own=True, text=T_MM + ' (each coin on its own Mayer multiple)'),
 'MM-09': _c('MM', 'mayer', _MAYER, 'EW4', text=T_MM),
 'DD-01': _c('DD', 'dd', _DD, 'BTC', text=T_DD), 'DD-02': _c('DD', 'dd', _DD, 'BE', text=T_DD),
 'DD-03': _c('DD', 'dd', _DDDEEP, 'BTC', text=T_DDD), 'DD-04': _c('DD', 'dd', _DDDEEP, 'BE', text=T_DDD),
 'DD-05': _c('DD', 'dd', _DDATH, 'BTC', text=T_DDA), 'DD-06': _c('DD', 'dd', _DDATH, 'BE', text=T_DDA),
 'DD-07': _c('DD', 'dd', _DD, 'EW4', text=T_DD),
 'HAL-01': _c('HAL', 'halving', _HAL, 'BTC', text=T_HAL), 'HAL-02': _c('HAL', 'halving', _HAL, 'BE', text=T_HAL),
 'HAL-03': _c('HAL', 'halving', _HALMILD, 'BTC', text=T_HALM), 'HAL-04': _c('HAL', 'halving', _HALMILD, 'BE', text=T_HALM),
 'HAL-05': _c('HAL', 'halving', _HALTP, 'BTC', text=T_HALTP), 'HAL-06': _c('HAL', 'halving', _HALTP, 'BE', text=T_HALTP),
 'HAL-07': _c('HAL', 'halving', _HAL, 'EW4', text=T_HAL),
 'CMB-01': _c('CMB', 'combo', _CMB, 'BTC', text=T_CMB), 'CMB-02': _c('CMB', 'combo', _CMB, 'BE', text=T_CMB),
 'CMB-03': _c('CMB', 'combo', _CMBNOSELL, 'BTC', text=T_CMBN), 'CMB-04': _c('CMB', 'combo', _CMBNOSELL, 'BE', text=T_CMBN),
 'CMB-05': _c('CMB', 'combo', _TPONLY, 'BTC', text=T_TP), 'CMB-06': _c('CMB', 'combo', _TPONLY, 'BE', text=T_TP),
 'CMB-07': _c('CMB', 'combo', _CMB, 'EW4', text=T_CMB),
}

# sensitivity perturbations of the first (BTC) configuration of every family; counted as trials, never selectable
PERTURB = {
 'MM-01~thr-10%': _c('MM', 'mayer', {'bounds': [0.72, 0.9, 1.44, 2.16], 'm': [3, 2, 1, 0.5, 0]}),
 'MM-01~thr+10%': _c('MM', 'mayer', {'bounds': [0.88, 1.1, 1.76, 2.64], 'm': [3, 2, 1, 0.5, 0]}),
 'MM-01~mild': _c('MM', 'mayer', {'bounds': [0.8, 1.0, 1.6, 2.4], 'm': [2, 1.5, 1, 0.75, 0.5]}),
 'MM-01~extreme': _c('MM', 'mayer', {'bounds': [0.8, 1.0, 1.6, 2.4], 'm': [4, 2.5, 1, 0.25, 0]}),
 'DD-01~thr-5pt': _c('DD', 'dd', {'bounds': [0.15, 0.35, 0.55], 'm': [0.5, 1, 2, 3]}),
 'DD-01~thr+5pt': _c('DD', 'dd', {'bounds': [0.25, 0.45, 0.65], 'm': [0.5, 1, 2, 3]}),
 'DD-01~mild': _c('DD', 'dd', {'bounds': [0.2, 0.4, 0.6], 'm': [0.75, 1, 1.5, 2]}),
 'DD-01~extreme': _c('DD', 'dd', {'bounds': [0.2, 0.4, 0.6], 'm': [0.25, 1, 2.5, 4]}),
 'HAL-01~-3m': _c('HAL', 'halving', {'bounds': [9, 21, 33], 'm': [1, 0, 3, 2]}),
 'HAL-01~+3m': _c('HAL', 'halving', {'bounds': [15, 27, 39], 'm': [1, 0, 3, 2]}),
 'HAL-01~mild': _c('HAL', 'halving', {'bounds': [12, 24, 36], 'm': [1, 0.5, 2, 1.5]}),
 'HAL-01~extreme': _c('HAL', 'halving', {'bounds': [12, 24, 36], 'm': [1, 0, 4, 2.5]}),
 'CMB-01~thr-': _c('CMB', 'combo', dict(_CMB, mm_deep=0.72, mm_cheap=0.9, mm_hot=2.16, mm_warm=1.44, dd_deep=0.55, dd_cheap=0.35, dd_warm=0.15)),
 'CMB-01~thr+': _c('CMB', 'combo', dict(_CMB, mm_deep=0.88, mm_cheap=1.1, mm_hot=2.64, mm_warm=1.76, dd_deep=0.65, dd_cheap=0.45, dd_warm=0.25)),
 'CMB-01~sell5%': _c('CMB', 'combo', dict(_CMB, sell=0.05)),
 'CMB-01~sell20%': _c('CMB', 'combo', dict(_CMB, sell=0.20)),
}
REPRESENTATIVE = {'MM': 'MM-01', 'DD': 'DD-01', 'HAL': 'HAL-01', 'CMB': 'CMB-01'}


def plain(cfg):
    """The plain-DCA benchmark of a configuration: same mix, same frequency, always 1x."""
    return _c('BENCH', 'plain', {}, cfg['mix'], cfg['freq'])


# ------------------------------------------------------------------ simulator
def decision_index(days, freq, start, end, payday=1):
    d = days
    mask = (d >= start) & (d < end) & ((d.day == payday) if freq == 'M' else (d.weekday == 0))
    return np.flatnonzero(mask)


def config_actions(P, cfg):
    """{sym: (m, q, s) daily arrays}. Weekly configurations convert the monthly q and s to per-week rates."""
    out = {}
    for sym in MIX[cfg['mix']]:
        m, q, s = rule_actions(cfg['rule'], cfg['params'], P['sig'][sym if cfg['own_signal'] else 'BTCUSDT'])
        if cfg['freq'] == 'W':
            q = 1 - (1 - q) ** (1 / WEEKS_PER_MONTH); s = 1 - (1 - s) ** (1 / WEEKS_PER_MONTH)
        out[sym] = (m, q, s)
    return out


def simulate(P, cfg, start=START, end=END, cost=COST['cons'], payday=1, actions=None, override=None, log=None):
    """Runs one investor from `start` (first decision date on or after it) to `end` (exclusive).
    actions: optional {sym: (m, q, s)} daily arrays replacing the rule (random-timing baselines).
    override: optional {decision ordinal: (m, q, s)} (single-month neutralisation).
    Returns daily arrays from the first day of the window: value V (at the close), contribution CF (arrives at the open),
    cash reserve, and the per-decision log if a list is passed."""
    days = P['days']; a = int(np.searchsorted(days, start)); b = int(np.searchsorted(days, end)); n = b - a
    dec = decision_index(days, cfg['freq'], start, end, payday)
    base = 1.0 if cfg['freq'] == 'M' else 1.0 / WEEKS_PER_MONTH
    mix = MIX[cfg['mix']]; syms = list(mix); act = actions or config_actions(P, cfg)
    O = {s: P['open'][s].values for s in syms}; Cl = np.nan_to_num(np.column_stack([P['close'][s].values[a:b] for s in syms]))
    dU = np.zeros((n, len(syms))); dC = np.zeros(n); CF = np.zeros(n)
    units = np.zeros(len(syms)); cash = np.zeros(len(syms))
    for j, i in enumerate(dec):
        live = [np.isfinite(O[s][i]) for s in syms]; wsum = sum(mix[s] for s, l in zip(syms, live) if l)
        for c, s in enumerate(syms):
            if not live[c]:
                continue
            contrib = base * mix[s] / wsum; px = O[s][i]
            m, q, sell = (act[s][0][i], act[s][1][i], act[s][2][i]) if not (override and j in override) else override[j]
            cash0 = cash[c]; cash[c] += contrib; sold = bought = 0.0
            if sell > 0 and units[c] > 0:
                sold = units[c] * sell; units[c] -= sold; cash[c] += sold * px * (1 - cost); dU[i - a, c] -= sold
            buy = min(cash[c], m * contrib + q * cash[c])
            if buy > 0:
                bought = buy / (px * (1 + cost)); units[c] += bought; cash[c] -= buy; dU[i - a, c] += bought
            CF[i - a] += contrib; dC[i - a] += cash[c] - cash0
            if log is not None:
                log.append({'day': days[i], 'sym': s, 'contrib': contrib, 'm': float(m), 'q': float(q), 'sell': float(sell), 'px': px,
                            'buy_usdt': buy if buy > 0 else 0.0, 'sold_units': sold, 'units': units[c], 'cash': cash[c]})
    U = np.cumsum(dU, axis=0); cashp = np.cumsum(dC)
    return {'days': days[a:b], 'V': (U * Cl).sum(axis=1) + cashp, 'CF': CF, 'cash': cashp, 'n_dec': len(dec)}


def lump_sum(P, cfg, start=START, end=END, cost=COST['cons']):
    """Benchmark: the whole amount that plain DCA contributes over the window is invested at the first open."""
    days = P['days']; a = int(np.searchsorted(days, start)); b = int(np.searchsorted(days, end))
    dec = decision_index(days, cfg['freq'], start, end); total = len(dec) * (1.0 if cfg['freq'] == 'M' else 1.0 / WEEKS_PER_MONTH)
    mix = MIX[cfg['mix']]; i = dec[0]; live = {s: w for s, w in mix.items() if np.isfinite(P['open'][s].values[i])}; ws = sum(live.values())
    V = np.zeros(b - a)
    for s, w in live.items():
        V[i - a:] += total * w / ws / (P['open'][s].values[i] * (1 + cost)) * P['close'][s].values[i:b]
    CF = np.zeros(b - a); CF[i - a] = total
    return {'days': days[a:b], 'V': V, 'CF': CF, 'cash': np.zeros(b - a), 'n_dec': 1}


# ------------------------------------------------------------------ metrics for contribution-based investing
def xirr(cf, v_end):
    """Annualised money-weighted return. cf[t] is paid in at the open of day t; v_end is the value at the last close."""
    cf = np.asarray(cf, float); n = len(cf); t = np.flatnonzero(cf)
    if len(t) == 0 or v_end <= 0:
        return float('nan')
    yrs = (n - t) / 365.25; amt = cf[t]
    f = lambda r: float((amt * (1 + r) ** yrs).sum() - v_end)
    lo, hi = -0.9999, 1.0
    while f(hi) < 0 and hi < 1e6:
        hi *= 2
    for _ in range(200):
        mid = (lo + hi) / 2
        if f(mid) < 0: lo = mid
        else: hi = mid
    return (lo + hi) / 2


def twr(V, CF):
    """Daily time-weighted returns of the whole pot (coins + reserve); 0 before the first contribution."""
    V = np.asarray(V, float); CF = np.asarray(CF, float); prev = np.concatenate([[0.0], V[:-1]]) + CF
    return np.where(prev > 0, V / np.where(prev > 0, prev, 1.0) - 1.0, 0.0)


def maxdd(r):
    eq = np.cumprod(1 + np.asarray(r, float)); return float((eq / np.maximum.accumulate(eq) - 1).min()) if len(eq) else 0.0


def worst_12m(V, CF):
    """Worst rolling 365-day modified-Dietz return (gain / time-weighted capital at work)."""
    V = np.asarray(V, float); CF = np.asarray(CF, float); n = len(V)
    if n <= 365:
        return float('nan')
    t = np.arange(n); c1 = np.cumsum(CF); c2 = np.cumsum(CF * t); i = np.arange(365, n); j = i - 365
    flow = c1[i] - c1[j]; wflow = (i * flow - (c2[i] - c2[j])) / 365.0
    den = V[j] + wflow; ok = den > 0
    return float(((V[i] - V[j] - flow)[ok] / den[ok]).min()) if ok.any() else float('nan')


def path_metrics(V, CF, days=None):
    V = np.asarray(V, float); CF = np.asarray(CF, float); K = np.cumsum(CF); first = int(np.flatnonzero(CF)[0]) if CF.any() else 0
    V, CF, K = V[first:], CF[first:], K[first:]; ratio = V / K; under = V < K
    run = best = 0
    for u in under:
        run = run + 1 if u else 0; best = max(best, run)
    r = twr(V, CF); i = int(ratio.argmin())
    out = {'contributed': float(K[-1]), 'final_value': float(V[-1]), 'multiple': float(V[-1] / K[-1]), 'irr_pct': 100 * xirr(CF, V[-1]),
           'maxdd_twr_pct': 100 * maxdd(r), 'min_value_to_contrib': float(ratio.min()), 'max_shortfall': float((K - V).max()),
           'underwater_share_pct': 100 * float(under.mean()), 'underwater_longest_days': int(best), 'worst_12m_pct': 100 * worst_12m(V, CF),
           'years': len(V) / 365.25}
    if days is not None:
        out['min_ratio_day'] = str(days[first:][i].date())
    return out


def window(res, a, b):
    d = res['days']; i = int(np.searchsorted(d, a)); j = int(np.searchsorted(d, b))
    return res['V'][i:j], res['CF'][i:j], d[i:j]


def month_starts(a, b):
    return list(pd.date_range(a, b, freq='MS', tz='UTC'))
