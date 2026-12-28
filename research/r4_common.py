"""Round 4 shared measurement code: trade-level profile statistics exactly as frozen in FREEZE-R4."""
from statistics import NormalDist
import numpy as np
import pandas as pd
import stats
from data import TS

EVAL_START = TS('2019-09-10')
EPISODES = {'covid_2020': (TS('2020-02-15'), TS('2020-05-01')), 'mid_2021': (TS('2021-05-10'), TS('2021-08-01')),
            'bear_2022': (TS('2021-12-01'), TS('2023-01-01'))}
_Z = NormalDist().inv_cdf(0.975)


def wilson(k, n, z=_Z):
    """95 % Wilson score interval of a proportion k / n."""
    if n == 0:
        return (0.0, 1.0)
    p = k / n; den = 1 + z * z / n; c = (p + z * z / (2 * n)) / den
    h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return (float(max(0.0, c - h)), float(min(1.0, c + h)))


def max_consec_losses(t):
    if not len(t):
        return 0
    o = t.sort_values(['xt', 'et']); best = cur = 0
    for w in (o.pnl.values > 0):
        cur = 0 if w else cur + 1; best = max(best, cur)
    return int(best)


def bear_days(data, start, end, regime=100):
    """Number of days with BTC daily close <= SMA(regime) whose close falls inside [start, end)."""
    b = data.panel('spot', '1d', 'close')['BTCUSDT']; s = b.rolling(regime).mean()
    bear = (s.notna() & ~(b > s)); dec = bear.index + pd.Timedelta(days=1)
    return int(bear.values[(dec >= start) & (dec < end)].sum())


def window(t, start, end):
    return t[(t.et >= start) & (t.et < end)]


def profile(T, D, start, end, n_bear_days, episodes=None):
    """Frozen profile statistics of a short book inside [start, end). T: engine trades, D: engine daily frame."""
    t = window(T, start, end); d = D[(D.index >= start) & (D.index < end)]; r = d['ret'].values
    n = len(t); out = {'trades': int(n), 'bear_days': int(n_bear_days), 'bear_months': round(n_bear_days / 30.4375, 2)}
    out['trades_per_bear_month'] = round(n / (n_bear_days / 30.4375), 2) if n_bear_days > 0 else None
    out['net_pct'] = round(100 * float(np.prod(1 + r) - 1), 2); out['sharpe'] = round(stats.sharpe(r), 3) if len(r) > 2 else 0.0
    out['maxdd_pct'] = round(100 * stats.maxdd(r), 2) if len(r) else 0.0
    out['time_in_mkt'] = round(float((d['ws'] > 1e-9).mean()), 3) if len(d) else 0.0
    if n == 0:
        return out
    w = t.pnl > 0; k = int(w.sum()); lo, hi = wilson(k, n)
    g = float(t.pnl[w].sum()); b = float(-t.pnl[t.pnl < 0].sum())
    aw = float(t.pnl[w].mean()) if k else 0.0; al = float(t.pnl[~w].mean()) if k < n else 0.0
    out.update({'wins': k, 'win_pct': round(100 * k / n, 1), 'win_ci95': [round(100 * lo, 1), round(100 * hi, 1)],
                'pf': round(g / b, 3) if b > 0 else 99.0, 'pnl_sum_pct': round(100 * float(t.pnl.sum()), 3),
                'expectancy_pct_eq': round(100 * float(t.pnl.mean()), 4), 'avg_win_pct_eq': round(100 * aw, 3), 'avg_loss_pct_eq': round(100 * al, 3),
                'loss_to_win': round(abs(al) / aw, 3) if aw > 0 else None, 'worst_trade_pct_eq': round(100 * float(t.pnl.min()), 3),
                'best_trade_pct_eq': round(100 * float(t.pnl.max()), 3),
                'worst_price_move_pct': round(100 * float(((t.epx - t.xpx) / t.epx).min()), 2),
                'max_consec_losses': max_consec_losses(t), 'avg_hold_days': round(float(t.hours.mean()) / 24, 2),
                'liquidations': int((t.reason == 'liq').sum()), 'funding_pct_eq': round(100 * float(t.fund.sum()), 3),
                'fees_pct_eq': round(100 * float(t.fees.sum()), 3),
                'trade_t': round(float(t.pnl.mean() / t.pnl.std(ddof=1) * np.sqrt(n)), 2) if n > 2 and t.pnl.std() > 0 else 0.0,
                'exit_reasons': {a: int(v) for a, v in t.reason.value_counts().items()},
                'by_coin_pct': {s[:3]: round(100 * float(x.pnl.sum()), 3) for s, x in t.groupby('sym')},
                'by_coin_n': {s[:3]: int(len(x)) for s, x in t.groupby('sym')},
                'by_year': {int(y): [int(len(x)), round(100 * float(x.pnl.sum()), 3), round(100 * float((x.pnl > 0).mean()), 0)] for y, x in t.groupby(t.et.dt.year)}})
    tot = float(t.pnl.sum())
    out['max_trade_share'] = round(float(t.pnl.max() / tot), 3) if tot > 0 else None
    out['max_coin_share'] = round(float(max(x.pnl.sum() for _, x in t.groupby('sym')) / tot), 3) if tot > 0 else None
    wk = t.groupby(t.xt.dt.tz_localize(None).dt.to_period('W')).pnl.sum(); out['worst_week_pct_eq'] = round(100 * float(wk.min()), 3)
    if episodes:
        out['episodes'] = {}
        for name, (a, b_) in episodes.items():
            x = window(t, a, b_)
            out['episodes'][name] = {'trades': int(len(x)), 'pnl_pct': round(100 * float(x.pnl.sum()), 3),
                                     'wins': int((x.pnl > 0).sum())}
    return out


def profile_rules(p):
    """P1..P8 of FREEZE-R4 on a D profile. Returns dict of booleans (None when undefined)."""
    if p['trades'] == 0:
        return {k: False for k in ('P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8')}
    ep = p.get('episodes', {}); traded = [e for e in ep.values() if e['trades'] >= 1]
    return {'P1': p['trades'] >= 30,
            'P2': p['win_pct'] >= 60.0 and p['win_ci95'][0] >= 50.0,
            'P3': p['pf'] >= 1.5 and p['expectancy_pct_eq'] > 0,
            'P4': (p['loss_to_win'] is not None and p['loss_to_win'] <= 1.5) and p['worst_trade_pct_eq'] >= -2.5 and p['liquidations'] == 0,
            'P5': p['max_consec_losses'] <= 3,
            'P6': p['maxdd_pct'] >= -6.0,
            'P7': len(traded) >= 2 and all(e['pnl_pct'] > 0 for e in traded),
            'P8': p['trades_per_bear_month'] is not None and p['trades_per_bear_month'] <= 6.0}


def is_fail_D(p):
    return p['trades'] == 0 or p['win_pct'] < 50.0 or p['pf'] < 1.2 or p['pnl_sum_pct'] <= 0
