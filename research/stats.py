"""Metrics and statistics. Everything on daily returns unless stated. Seeds are explicit."""
from itertools import combinations
from statistics import NormalDist
import numpy as np
import pandas as pd

_N = NormalDist()
ANN = 365.0


def sharpe(r):
    r = np.asarray(r, float); sd = r.std(ddof=1)
    return float(r.mean() / sd * np.sqrt(ANN)) if sd > 0 else 0.0


def tstat(r):
    r = np.asarray(r, float); sd = r.std(ddof=1)
    return float(r.mean() / sd * np.sqrt(len(r))) if sd > 0 else 0.0


def nw_tstat(x, lag):
    """t-statistic of the mean with a Newey-West (Bartlett) variance."""
    x = np.asarray(x, float); x = x[np.isfinite(x)]; n = len(x)
    if n < 10: return 0.0, n
    u = x - x.mean(); v = (u * u).sum() / n
    for l in range(1, min(lag, n - 1) + 1):
        v += 2 * (1 - l / (lag + 1)) * (u[l:] * u[:-l]).sum() / n
    return (float(x.mean() / np.sqrt(v / n)) if v > 0 else 0.0), n


def pval_one_sided(t):
    return 1 - _N.cdf(t)


def pval_two_sided(t):
    return 2 * (1 - _N.cdf(abs(t)))


def maxdd(r):
    eq = np.cumprod(1 + np.asarray(r, float)); pk = np.maximum(np.maximum.accumulate(eq), 1.0)
    return float((eq / pk - 1).min())


def underwater_days(r):
    eq = np.cumprod(1 + np.asarray(r, float)); pk = np.maximum.accumulate(eq); best = cur = 0
    for u in eq < pk:
        cur = cur + 1 if u else 0; best = max(best, cur)
    return int(best)


def metrics(D, T=None, start=None, end=None, sleeve=None):
    d = D
    if start is not None: d = d[d.index >= start]
    if end is not None: d = d[d.index < end]
    r = d['ret'].values; n = len(r); yrs = n / ANN; net = float(np.prod(1 + r) - 1)
    neg = r[r < 0]
    m = {'days': n, 'net_pct': round(100 * net, 2), 'cagr_pct': round(100 * ((1 + net) ** (1 / yrs) - 1), 2) if net > -1 and yrs > 0 else -100.0,
         'sharpe': round(sharpe(r), 3), 't': round(tstat(r), 2),
         'sortino': round(float(r.mean() / np.sqrt((neg ** 2).sum() / n) * np.sqrt(ANN)), 2) if len(neg) else 0.0,
         'maxdd_pct': round(100 * maxdd(r), 2), 'underwater_days': underwater_days(r),
         'expo_long': round(float(d['wl'].mean()), 3), 'expo_short': round(float(d['ws'].mean()), 3),
         'time_in_mkt': round(float(((d['wl'] + d['ws']) > 1e-9).mean()), 3),
         'turnover_yr': round(float(d['to'].sum() / yrs), 2) if yrs > 0 else 0.0,
         'cost_pct_yr': round(100 * float(d['cost'].sum() / yrs), 2) if yrs > 0 else 0.0,
         'funding_pct': round(100 * float(d['fund'].sum()), 2),
         'long_pct': round(100 * float(d['pl'].sum()), 2), 'short_pct': round(100 * float(d['ps'].sum()), 2)}
    by = (1 + d['ret']).groupby(d.index.year).prod() - 1
    m['years'] = {int(k): round(100 * float(v), 1) for k, v in by.items()}
    m['pos_years'] = f"{int((by > 0).sum())}/{len(by)}"
    m['sym_pct'] = {c[2:5]: round(100 * float(d[c].sum()), 2) for c in d.columns if c.startswith('p_')}
    mo = (1 + d['ret']).groupby([d.index.year, d.index.month]).prod() - 1
    lnet = float(np.log1p(d['ret']).sum()); lmo = np.log1p(d['ret']).groupby([d.index.year, d.index.month]).sum()
    m['max_month_share'] = round(float(lmo.max() / lnet), 3) if lnet > 0 else None
    if T is not None:
        t = T
        if sleeve is not None: t = t[t.sleeve == sleeve]
        if start is not None: t = t[t.et >= start]
        if end is not None: t = t[t.et < end]
        m.update(trade_stats(t))
        tot = float(t.pnl.sum())
        m['max_trade_share'] = round(float(t.pnl.max() / tot), 3) if len(t) and tot > 0 else None
    return m


def trade_stats(t):
    if not len(t):
        return {'trades': 0}
    g = float(t.pnl[t.pnl > 0].sum()); b = float(-t.pnl[t.pnl < 0].sum())
    out = {'trades': int(len(t)), 'n_long': int((t.dir > 0).sum()), 'n_short': int((t.dir < 0).sum()),
           'pf': round(g / b, 3) if b > 0 else 99.0, 'win_pct': round(100 * float((t.pnl > 0).mean()), 1),
           'expectancy_pct_eq': round(100 * float(t.pnl.mean()), 4),
           'avg_win_pct_eq': round(100 * float(t.pnl[t.pnl > 0].mean()), 3) if (t.pnl > 0).any() else 0.0,
           'avg_loss_pct_eq': round(100 * float(t.pnl[t.pnl < 0].mean()), 3) if (t.pnl < 0).any() else 0.0,
           'avg_hold_h': round(float(t.hours.mean()), 1), 'fees_pct_eq': round(100 * float(t.fees.sum()), 2),
           'funding_pct_eq': round(100 * float(t.fund.sum()), 2),
           'trade_t': round(float(t.pnl.mean() / t.pnl.std(ddof=1) * np.sqrt(len(t))), 2) if len(t) > 2 and t.pnl.std() > 0 else 0.0}
    rr = t.dropna(subset=['risk']) if 'risk' in t else t.iloc[:0]
    rr = rr[rr.risk.astype(float) > 0] if len(rr) else rr
    if len(rr):
        w = None  # R multiple needs notional fraction; approximated by trade return on notional / stop distance, see engine
    for s, g_ in t.groupby('dir'):
        gg = float(g_.pnl[g_.pnl > 0].sum()); bb = float(-g_.pnl[g_.pnl < 0].sum())
        out['pf_long' if s > 0 else 'pf_short'] = round(gg / bb, 3) if bb > 0 else 99.0
    out['exit_reasons'] = {k: int(v) for k, v in t.reason.value_counts().items()}
    return out


# ------------------------------------------------------------------ bootstrap
def sb_indices(n, mean_block, reps, seed):
    """Stationary bootstrap (Politis-Romano) index matrix [reps, n]."""
    rng = np.random.default_rng(seed); p = 1.0 / mean_block
    start = rng.integers(0, n, size=(reps, n)); cont = rng.random((reps, n)) >= p
    idx = np.empty((reps, n), dtype=np.int64); idx[:, 0] = start[:, 0]
    for t in range(1, n):
        idx[:, t] = np.where(cont[:, t], (idx[:, t - 1] + 1) % n, start[:, t])
    return idx


def boot_sharpe_ci(r, mean_block=10, reps=5000, seed=7):
    r = np.asarray(r, float); idx = sb_indices(len(r), mean_block, reps, seed); x = r[idx]
    s = x.mean(axis=1) / x.std(axis=1, ddof=1) * np.sqrt(ANN)
    return [round(float(q), 3) for q in np.percentile(s, [2.5, 50, 97.5])], float((s <= 0).mean())


def paired_boot(r_new, r_base, mean_block=10, reps=5000, seed=7):
    """Paired stationary bootstrap of the Sharpe difference and of the mean log-return difference (new - base)."""
    a = np.asarray(r_new, float); b = np.asarray(r_base, float); idx = sb_indices(len(a), mean_block, reps, seed)
    xa, xb = a[idx], b[idx]
    ds = (xa.mean(1) / xa.std(1, ddof=1) - xb.mean(1) / xb.std(1, ddof=1)) * np.sqrt(ANN)
    dm = (np.log1p(xa).mean(1) - np.log1p(xb).mean(1)) * ANN
    return {'d_sharpe': round(sharpe(a) - sharpe(b), 3), 'd_sharpe_ci': [round(float(q), 3) for q in np.percentile(ds, [2.5, 97.5])],
            'p_no_gain_sharpe': float((ds <= 0).mean()), 'd_logret_ann': round(float((np.log1p(a).mean() - np.log1p(b).mean()) * ANN), 4),
            'p_no_gain_logret': float((dm <= 0).mean())}


def reality_check(R, bench=None, mean_block=10, reps=5000, seed=7):
    """White's Reality Check on mean daily excess returns. R: [T, N] strategy returns, bench: [T] or None (cash).
    Returns p-value of the best strategy's mean excess return."""
    R = np.asarray(R, float); d = R - (0.0 if bench is None else np.asarray(bench, float)[:, None])
    n = len(d); mu = d.mean(0); stat = np.sqrt(n) * mu.max()
    idx = sb_indices(n, mean_block, reps, seed)
    best = np.full(reps, -np.inf)
    for k in range(d.shape[1]):
        best = np.maximum(best, np.sqrt(n) * (d[idx, k].mean(1) - mu[k]))
    return {'best_index': int(mu.argmax()), 'stat': float(stat), 'p': float((best >= stat).mean()), 'n_strategies': int(d.shape[1])}


# ------------------------------------------------------------------ multiple testing
def holm(p):
    p = np.asarray(p, float); o = np.argsort(p); m = len(p); adj = np.empty(m); run = 0.0
    for r, i in enumerate(o):
        run = max(run, (m - r) * p[i]); adj[i] = min(1.0, run)
    return adj.tolist()


def bh(p, q=0.10):
    """Benjamini-Hochberg: returns (reject flags, adjusted p)."""
    p = np.asarray(p, float); m = len(p); o = np.argsort(p); adj = np.empty(m); run = 1.0
    for r in range(m - 1, -1, -1):
        i = o[r]; run = min(run, p[i] * m / (r + 1)); adj[i] = run
    return (adj <= q).tolist(), adj.tolist()


def psr(r, sr0_daily=0.0):
    r = np.asarray(r, float); T = len(r); sr = r.mean() / r.std(ddof=1); z = (r - r.mean()) / r.std(ddof=0)
    g3 = (z ** 3).mean(); g4 = (z ** 4).mean()
    den = np.sqrt(max(1e-12, 1 - g3 * sr + (g4 - 1) / 4 * sr ** 2))
    return _N.cdf((sr - sr0_daily) * np.sqrt(T - 1) / den)


def dsr(r, n_trials, var_sr_daily):
    """Deflated Sharpe ratio (Bailey & Lopez de Prado). var_sr_daily = variance of the trials' daily Sharpe ratios."""
    em = 0.5772156649
    sr0 = np.sqrt(var_sr_daily) * ((1 - em) * _N.inv_cdf(1 - 1 / n_trials) + em * _N.inv_cdf(1 - 1 / (n_trials * np.e)))
    return {'dsr': round(float(psr(r, sr0)), 4), 'sr0_ann': round(float(sr0 * np.sqrt(ANN)), 3), 'N': int(n_trials)}


def expected_max_z(n):
    em = 0.5772156649
    return (1 - em) * _N.inv_cdf(1 - 1 / n) + em * _N.inv_cdf(1 - 1 / (n * np.e))


def pbo_cscv(R, blocks=6, purge_days=0):
    """Probability of backtest overfitting by combinatorially symmetric CV. R: [T, N] daily returns of a grid.
    purge_days: rows dropped at both ends of every block (purge + embargo between train and test blocks)."""
    R = np.asarray(R, float); T, N = R.shape
    if N < 2: return None
    edges = np.linspace(0, T, blocks + 1).astype(int)
    segs = [np.arange(edges[b] + purge_days, edges[b + 1] - purge_days) for b in range(blocks)]
    logits = []; oos_best = []
    for tr in combinations(range(blocks), blocks // 2):
        te = [b for b in range(blocks) if b not in tr]
        a = R[np.concatenate([segs[b] for b in tr])]; c = R[np.concatenate([segs[b] for b in te])]
        sa = a.mean(0) / (a.std(0, ddof=1) + 1e-12); sc = c.mean(0) / (c.std(0, ddof=1) + 1e-12)
        k = int(sa.argmax()); rank = (sc < sc[k]).sum() + 0.5 * (sc == sc[k]).sum()
        w = min(max(rank / N, 1e-6), 1 - 1e-6)
        logits.append(np.log(w / (1 - w))); oos_best.append(sc[k] * np.sqrt(ANN))
    logits = np.array(logits)
    return {'pbo': round(float((logits <= 0).mean()), 3), 'splits': len(logits), 'median_oos_sharpe_of_is_best': round(float(np.median(oos_best)), 3)}
