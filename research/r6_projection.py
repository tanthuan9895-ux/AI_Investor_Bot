"""Round 6: descriptive price SCENARIOS (not forecasts) for BTC / ETH / SOL / BNB, months 2027-01 .. 2030-12.

    python research/r6_projection.py            # registers PROJ-R6-FULL (engine_check, no budget), runs, writes results/r6/

Three pieces, all from month-end closes of the frozen snapshot only:
  1. joint stationary block bootstrap of monthly log returns (three drift variants: RAW, SHRUNK, ZERO)
  2. halving-cycle analogs (relative paths of the 2016 and 2020 cycles from the same month-since-halving)
  3. calibration: the same bootstrap run from past anchor months with the data available then

Not a strategy trial: nothing is selected, no configuration is counted, N_cumulative is unchanged.
"""
import json, os, sys
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'results', 'r6')
LOOK = 'PROJ-R6-FULL'
COINS = ['BTC', 'ETH', 'SOL', 'BNB']
POOL3 = ['BTC', 'ETH', 'BNB']                    # joint history from 2017-12 (BNBUSDT listed 2017-11)
HALVINGS = ['2016-07', '2020-05', '2024-04']     # months of the halvings (2016-07-09, 2020-05-11, 2024-04-20)
NOW_DATE = '2026-12-28'
NOW = {'BTC': 47991.76, 'ETH': 1534.43, 'SOL': 58.34, 'BNB': 454.60}   # live DB, forming daily bar of 2026-12-28 (given by the coordinator)
START_MONTH = '2026-12'                          # NOW is treated as the 2026-12 month-end; first projected month 2027-01
HORIZON = 48
N_PATHS = 20000
BLOCK = 6                                        # mean block length in months (see acf() and the block sensitivity table)
SEED = 7
QS = [5, 10, 25, 50, 75, 90, 95]
VARIANTS = ['RAW', 'SHRUNK', 'ZERO']
SHRINK = 0.5                                     # SHRUNK: every coin drifts at SHRINK x the BTC historical mean log return
DAMP = None                                      # set in cycle_decay(): ratio of log trough-to-peak multiples of the last two BTC cycles
CAL_PATHS = 4000
CAL_MIN_POOL = 12                                # months of joint returns required before an anchor is scored
NCYC = {'BTC': 2, 'ETH': 2, 'SOL': 1, 'BNB': 2}     # past cycles with data at the same month-since-halving
CAL_JAN = ['2019-01', '2020-01', '2021-01', '2022-01', '2023-01', '2024-01', '2025-01']


# ------------------------------------------------------------------ data

def month_end_closes(daily_close):
    """daily_close: {coin: Series indexed by UTC day}. Month-end close of every month whose LAST calendar day is in the
    data (the forming month is dropped). Index: monthly PeriodIndex."""
    out = {}
    for c, s in daily_close.items():
        s = s.dropna().sort_index()
        idx = s.index.tz_localize(None) if s.index.tz is not None else s.index
        s = pd.Series(s.values, index=idx)
        last = s[(s.index + pd.Timedelta(days=1)).day == 1]          # bars of the last day of a month
        out[c] = pd.Series(last.values, index=last.index.to_period('M'))
    return pd.DataFrame(out).sort_index()


def load_snapshot():
    """Full history D+V+H of the frozen snapshot. Returns (monthly closes, daily closes, daily highs, manifest hash)."""
    sys.path.insert(0, HERE)
    import data, registry
    registry.prereg('engine_check', LOOK, round=6, phase='projection',
                    hypothesis='descriptive price scenario bands 2027-2030 for the owner; no strategy, no selection, no budget consumed',
                    spec={'paths': N_PATHS, 'block': BLOCK, 'seed': SEED, 'variants': VARIANTS, 'shrink': SHRINK, 'horizon': HORIZON})
    d = data.Data(upto='H', look_id=LOOK)
    cl = {c: d.bars('spot', c + 'USDT', '1d')['close'] for c in COINS}
    hi = {c: d.bars('spot', c + 'USDT', '1d')['high'] for c in COINS}
    return month_end_closes(cl), cl, hi, d.manifest_hash


# ------------------------------------------------------------------ bootstrap

def stationary_idx(n, T, n_paths, block, rng):
    """Politis-Romano stationary bootstrap indices [n_paths, T]: each step continues the block (next month, circular)
    with probability 1 - 1/block, otherwise jumps to a uniformly random month."""
    idx = np.empty((n_paths, T), dtype=np.int64)
    idx[:, 0] = rng.integers(0, n, n_paths)
    for t in range(1, T):
        jump = rng.random(n_paths) < 1.0 / block
        idx[:, t] = np.where(jump, rng.integers(0, n, n_paths), (idx[:, t - 1] + 1) % n)
    return idx


def log_returns(mc, cols, anchor):
    """Joint monthly log returns of `cols` using closes up to and including month `anchor` (nothing later)."""
    p = mc.loc[:pd.Period(anchor, 'M'), cols].dropna()
    return np.log(p).diff().dropna()


def simulate(lr, T, n_paths, block, seed):
    """Cumulative RAW log-return paths [n_paths, T, k] by joint (same months for every coin) stationary bootstrap."""
    rng = np.random.default_rng(seed)
    idx = stationary_idx(len(lr), T, n_paths, block, rng)
    return np.cumsum(lr.values[idx], axis=1)


def drift_targets(mu_raw, mu_btc):
    """Monthly log drift per variant. RAW keeps each coin's sample mean, SHRUNK gives every coin SHRINK x BTC's mean, ZERO none."""
    return {'RAW': mu_raw, 'SHRUNK': np.full_like(mu_raw, SHRINK * mu_btc), 'ZERO': np.zeros_like(mu_raw)}


def project(mc, anchor, start=None, horizon=HORIZON, n_paths=N_PATHS, block=BLOCK, seed=SEED):
    """Scenario paths from month `anchor` using ONLY closes up to `anchor`.
    start: {coin: price} (default: the anchor close). BTC / ETH / BNB come from the 3-coin pool (longest joint history),
    SOL from the 4-coin pool (months since SOL exists). Returns {variant: {coin: prices [n_paths, horizon]}}, info."""
    a = pd.Period(anchor, 'M')
    mc = mc.loc[:a]
    start = start or {c: float(mc.loc[a, c]) for c in mc.columns if pd.notna(mc.loc[a, c])}
    t = np.arange(1, horizon + 1)[None, :, None]
    out = {v: {} for v in VARIANTS}; info = {'anchor': str(a), 'pools': {}}
    for pool, report in ((POOL3, POOL3), (COINS, ['SOL'])):
        cols = [c for c in pool if c in mc.columns]
        if any(c not in cols for c in report):
            continue
        lr = log_returns(mc, cols, a)
        if len(lr) < 2:
            continue
        cum = simulate(lr, horizon, n_paths, block, seed)
        mu = lr.mean().values
        tg = drift_targets(mu, lr['BTC'].mean())
        info['pools']['+'.join(cols)] = {'first_return_month': str(lr.index[0]), 'last_return_month': str(lr.index[-1]), 'months': len(lr),
                                         'mean_log_ret_month': dict(zip(cols, np.round(mu, 5).tolist())),
                                         'sd_log_ret_month': dict(zip(cols, np.round(lr.std().values, 5).tolist()))}
        for v in VARIANTS:
            adj = cum + (tg[v] - mu)[None, None, :] * t
            for c in report:
                out[v][c] = start[c] * np.exp(adj[:, :, cols.index(c)])
    return out, info


def acf(lr, lags=12):
    def a(x, k):
        x = x - x.mean(); return float((x[k:] * x[:-k]).sum() / (x * x).sum())
    return {c: {'ret': [round(a(lr[c].values, k), 3) for k in range(1, lags + 1)],
                'abs': [round(a(np.abs(lr[c].values), k), 3) for k in range(1, lags + 1)]} for c in lr.columns}


# ------------------------------------------------------------------ halving-cycle analogs

def months_since(halving, month):
    return (pd.Period(month, 'M') - pd.Period(halving, 'M')).n


def analog_paths(mc, start_month=START_MONTH, start=NOW, horizon=HORIZON, damp=1.0):
    """Relative paths of earlier cycles from the same month-since-halving as `start_month`.
    {coin: DataFrame[horizon rows, one column per past cycle (+ '_damped')]}; NaN where the past cycle has no data."""
    pos = months_since(HALVINGS[-1], start_month)
    out = {}
    for c in COINS:
        cols = {}
        for h in HALVINGS[:-1]:
            m0 = pd.Period(h, 'M') + pos
            if m0 not in mc.index or pd.isna(mc.loc[m0, c]):
                continue
            rel = np.array([np.log(mc.loc[m0 + k, c] / mc.loc[m0, c]) if (m0 + k) in mc.index and pd.notna(mc.loc[m0 + k, c]) else np.nan
                            for k in range(1, horizon + 1)])
            cols[f'cycle{h[:4]}'] = start[c] * np.exp(rel)
            cols[f'cycle{h[:4]}_damped'] = start[c] * np.exp(damp * rel)
        out[c] = pd.DataFrame(cols, index=pd.period_range(pd.Period(start_month, 'M') + 1, periods=horizon, freq='M'))
    return out, pos


def cycle_decay(daily_close):
    """BTC market-cycle peaks (highest daily close in fixed calendar windows) and the trough after each peak (lowest
    daily close before the next peak; for the last cycle: lowest close so far), and the decay of the multiples."""
    c = daily_close['BTC']; T = lambda x: pd.Timestamp(x, tz='UTC')
    win = [('2017-08-17', '2019-01-01'), ('2019-01-01', '2023-01-01'), ('2023-01-01', '2027-01-01')]
    peaks = [c[(c.index >= T(a)) & (c.index < T(b))].idxmax() for a, b in win]
    rows = []
    for i, pk in enumerate(peaks):
        s = c[(c.index > pk) & (c.index < (peaks[i + 1] if i + 1 < len(peaks) else c.index[-1] + pd.Timedelta(days=1)))]
        tr = s.idxmin()
        rows.append({'peak_date': str(pk.date()), 'peak_close': float(c[pk]), 'trough_after_peak_date': str(tr.date()), 'trough_close': float(c[tr]),
                     'drawdown_pct': round(100 * (c[tr] / c[pk] - 1), 1), 'months_halving_to_peak': None, 'final': i + 1 < len(peaks)})
    for r, h in zip(rows[1:], ('2020-05-11', '2024-04-20')):
        r['months_halving_to_peak'] = round((pd.Timestamp(r['peak_date']) - pd.Timestamp(h)).days / 30.44, 1)
    pp = [rows[1]['peak_close'] / rows[0]['peak_close'], rows[2]['peak_close'] / rows[1]['peak_close']]
    tp = [rows[1]['peak_close'] / rows[0]['trough_close'], rows[2]['peak_close'] / rows[1]['trough_close']]
    tt = [rows[1]['trough_close'] / rows[0]['trough_close'], rows[2]['trough_close'] / rows[1]['trough_close']]
    return {'cycles': rows, 'peak_to_peak_multiple': [round(x, 2) for x in pp], 'trough_to_peak_multiple': [round(x, 2) for x in tp],
            'trough_to_trough_multiple_note': 'third trough = lowest close so far after the 2025 peak (may not be final)',
            'trough_to_trough_multiple': [round(x, 2) for x in tt],
            'log_decay_trough_to_peak': round(float(np.log(tp[1]) / np.log(tp[0])), 3), 'log_decay_peak_to_peak': round(float(np.log(pp[1]) / np.log(pp[0])), 3),
            'note': 'the 2013 peak is not in the Binance data, so only ONE decay ratio per measure can be computed (n = 1)'}


# ------------------------------------------------------------------ calibration

def calibrate(mc, anchors, horizons=(12, 24, 48), n_paths=CAL_PATHS, block=BLOCK):
    """For every anchor month-start 'YYYY-MM' (anchor close = previous month-end): bands from data up to the anchor only,
    compared with the realised close h months later. One row per anchor / coin / horizon / variant."""
    rows = []
    for a in anchors:
        am = pd.Period(a, 'M') - 1
        if am not in mc.index:
            continue
        sims, info = project(mc, am, horizon=max(horizons), n_paths=n_paths, block=block, seed=SEED + am.ordinal)
        npool = {c: info['pools'][k]['months'] for k in info['pools'] for c in (['SOL'] if k.count('+') == 3 else POOL3)}
        for v in VARIANTS:
            for c, P in sims[v].items():
                if npool[c] < CAL_MIN_POOL:
                    continue
                for h in horizons:
                    if (am + h) not in mc.index or pd.isna(mc.loc[am + h, c]):
                        continue
                    real = float(mc.loc[am + h, c]); q = np.percentile(P[:, h - 1], [10, 25, 50, 75, 90])
                    rows.append({'anchor': a, 'coin': c, 'h': h, 'variant': v, 'pool_months': npool[c], 'anchor_close': float(mc.loc[am, c]), 'realised': real,
                                 'p10': q[0], 'p25': q[1], 'p50': q[2], 'p75': q[3], 'p90': q[4],
                                 'pit': float((P[:, h - 1] < real).mean()),
                                 'pos': 'below_p10' if real < q[0] else 'above_p90' if real > q[4] else 'inside'})
    return pd.DataFrame(rows)


def coverage(cal):
    g = cal.groupby(['variant', 'h'])
    t = g.apply(lambda d: pd.Series({'n': str(len(d)), 'inside_10_90_pct': round(100 * (d.pos == 'inside').mean(), 1),
                                     'below_p10_pct': round(100 * (d.pos == 'below_p10').mean(), 1), 'above_p90_pct': round(100 * (d.pos == 'above_p90').mean(), 1),
                                     'inside_25_75_pct': round(100 * ((d.realised >= d.p25) & (d.realised <= d.p75)).mean(), 1),
                                     'above_median_pct': round(100 * (d.realised > d.p50).mean(), 1)}), include_groups=False)
    return t.reset_index()


# ------------------------------------------------------------------ output helpers

def sig(x, n=3):
    if x is None or not np.isfinite(x):
        return ''
    if x == 0:
        return '0'
    d = n - 1 - int(np.floor(np.log10(abs(x))))
    v = round(x, d)
    return f'{v:,.0f}' if d <= 0 else f'{v:,.{d}f}'


def md_table(head, rows):
    return '\n'.join(['| ' + ' | '.join(head) + ' |', '|' + '---|' * len(head)] + ['| ' + ' | '.join(str(x) for x in r) + ' |' for r in rows])


def analog_summary(A):
    """median / min / max over the available analog paths per month (log scale median = geometric)."""
    v = np.log(A.values.astype(float))
    with np.errstate(all='ignore'):
        return pd.DataFrame({'analog_median': np.exp(np.nanmedian(v, axis=1)), 'analog_min': np.exp(np.nanmin(v, axis=1)), 'analog_max': np.exp(np.nanmax(v, axis=1)),
                             'analog_cycles': (~np.isnan(v)).sum(axis=1) // 2}, index=A.index)


def main():
    import registry
    os.makedirs(OUT, exist_ok=True)
    mc, dcl, dhi, mh = load_snapshot()
    last_full = mc.index[-1]
    ath = {c: {'high': float(dhi[c].max()), 'date': str(dhi[c].idxmax().date()), 'max_close': float(dcl[c].max())} for c in COINS}
    snap_last = {c: float(dcl[c].iloc[-1]) for c in COINS}
    decay = cycle_decay(dcl)
    damp = decay['log_decay_trough_to_peak']
    months = pd.period_range(pd.Period(START_MONTH, 'M') + 1, periods=HORIZON, freq='M')
    assert str(months[0]) == '2027-01' and str(months[-1]) == '2030-12'

    # 1. bands: return pool = full months up to the last full month of the snapshot; start = price now (treated as 2026-12 month-end)
    sims, info = project(mc, last_full, start=NOW)
    lr3 = log_returns(mc, POOL3, last_full); lr4 = log_returns(mc, COINS, last_full)
    # cross-check: start at the last full month close of the snapshot, one extra step (2026-12), same months reported
    sims_x, _ = project(mc, last_full, horizon=HORIZON + 1)
    # 2. analogs
    A, pos = analog_paths(mc, damp=damp)
    AS = {c: analog_summary(A[c]) for c in COINS}

    ye = [i for i, m in enumerate(months) if m.month == 12]
    summary = {'look': LOOK, 'data_manifest_hash': mh, 'snapshot_last_daily_bar': str(dcl['BTC'].index[-1].date()), 'last_full_month': str(last_full),
               'last_full_month_close': {c: float(mc.loc[last_full, c]) for c in COINS}, 'snapshot_last_close': snap_last,
               'price_now': NOW, 'price_now_date': NOW_DATE, 'ath': ath,
               'drawdown_from_ath_pct_now': {c: round(100 * (NOW[c] / ath[c]['high'] - 1), 1) for c in COINS},
               'settings': {'paths': N_PATHS, 'mean_block_months': BLOCK, 'seed': SEED, 'horizon_months': HORIZON, 'shrink': SHRINK,
                            'shrunk_drift_log_per_month': round(SHRINK * float(lr3['BTC'].mean()), 5)},
               'pools': info['pools'], 'acf_pool3': acf(lr3), 'acf_pool4_SOL': acf(lr4[['SOL']]),
               'corr_pool4': lr4.corr().round(2).to_dict(), 'cycle_decay': decay, 'analog': {'months_since_halving_at_start': pos, 'damp': damp},
               'year_end': {}, 'year_end_crosscheck_snapshot_anchor': {}, 'block_sensitivity': {}}

    for c in COINS:
        df = pd.DataFrame({'month': [str(m) for m in months]})
        for v in VARIANTS:
            q = np.percentile(sims[v][c], QS, axis=0)
            for i, p in enumerate(QS):
                df[f'{v}_p{p}'] = q[i]
        for k in AS[c].columns:
            df[k] = AS[c][k].values
        for k in A[c].columns:
            df[k] = A[c][k].values
        df.to_csv(os.path.join(OUT, f'monthly_{c}.csv'), index=False, float_format='%.6g')
        summary['year_end'][c] = {}; summary['year_end_crosscheck_snapshot_anchor'][c] = {}
        for i in ye:
            y = str(months[i].year); summary['year_end'][c][y] = {}
            for v in VARIANTS:
                P = sims[v][c]; x = P[:, i]; q = np.percentile(x, QS)
                summary['year_end'][c][y][v] = {**{f'p{p}': float(q[j]) for j, p in enumerate(QS)},
                                                'p_above_now': round(float((x > NOW[c]).mean()), 3), 'p_above_ath': round(float((x > ath[c]['high']).mean()), 3),
                                                'p_below_half_now': round(float((x < 0.5 * NOW[c]).mean()), 3),
                                                'p_any_month_end_above_ath_by_then': round(float((P[:, :i + 1].max(axis=1) > ath[c]['high']).mean()), 3),
                                                'p_any_month_end_below_half_now_by_then': round(float((P[:, :i + 1].min(axis=1) < 0.5 * NOW[c]).mean()), 3)}
            a = AS[c].iloc[i]
            summary['year_end'][c][y]['analog'] = {'median': float(a.analog_median), 'min': float(a.analog_min), 'max': float(a.analog_max), 'cycles': int(a.analog_cycles),
                                                   'paths': {k: (None if pd.isna(A[c][k].iloc[i]) else float(A[c][k].iloc[i])) for k in A[c].columns}}
            xq = np.percentile(sims_x['SHRUNK'][c][:, i + 1], [10, 50, 90])
            summary['year_end_crosscheck_snapshot_anchor'][c][y] = {'p10': float(xq[0]), 'p50': float(xq[1]), 'p90': float(xq[2])}

    for b in (3, 12):
        sb, _ = project(mc, last_full, start=NOW, block=b)
        summary['block_sensitivity'][str(b)] = {c: {str(months[i].year): [float(z) for z in np.percentile(sb['SHRUNK'][c][:, i], [10, 50, 90])] for i in ye} for c in COINS}

    # 3. calibration
    all_anchors = [str(m) for m in mc.index[1:] + 1]
    cal_jan = calibrate(mc, CAL_JAN); cal_all = calibrate(mc, all_anchors)
    cal_jan.to_csv(os.path.join(OUT, 'calibration_january_anchors.csv'), index=False, float_format='%.6g')
    cal_all.to_csv(os.path.join(OUT, 'calibration_all_anchors.csv'), index=False, float_format='%.6g')
    cov_jan = coverage(cal_jan); cov_all = coverage(cal_all)
    cov_coin = cal_all.groupby(['variant', 'h', 'coin']).apply(lambda d: pd.Series({'n': str(len(d)), 'inside_10_90_pct': round(100 * (d.pos == 'inside').mean(), 1),
                'below_p10_pct': round(100 * (d.pos == 'below_p10').mean(), 1), 'above_p90_pct': round(100 * (d.pos == 'above_p90').mean(), 1)}), include_groups=False).reset_index()
    summary['calibration'] = {'january_anchors': cov_jan.to_dict('records'), 'all_monthly_anchors': cov_all.to_dict('records'), 'all_monthly_anchors_by_coin': cov_coin.to_dict('records'),
                              'note': 'nominal: 80 % inside, 10 % below, 10 % above. Monthly anchors overlap heavily (12 / 24-month windows), coins move together: '
                                      'the effective number of independent observations is a handful, not n.'}
    with open(os.path.join(OUT, 'summary.json'), 'w') as f:
        json.dump(summary, f, indent=1)

    # tables for the report
    T = []
    T += ['## T1 year-end (SHRUNK = reference; ZERO and RAW alongside)', '']
    rows = []
    for c in COINS:
        for y, d in summary['year_end'][c].items():
            s, z, r, a = d['SHRUNK'], d['ZERO'], d['RAW'], d['analog']
            rows.append([c, y, sig(s['p10']), sig(s['p50']), sig(s['p90']), f"{100 * s['p_above_now']:.0f} %", f"{100 * s['p_above_ath']:.0f} %", f"{100 * s['p_below_half_now']:.0f} %",
                         f"{sig(z['p10'])} / {sig(z['p50'])} / {sig(z['p90'])}", f"{100 * z['p_above_now']:.0f} % / {100 * z['p_above_ath']:.0f} %",
                         f"{sig(r['p10'])} / {sig(r['p50'])} / {sig(r['p90'])}", ('n/a' if a['cycles'] == 0 else f"{sig(a['min'])} – {sig(a['max'])}" + ('' if a['cycles'] == NCYC[c] else ' (1 cycle)')), sig(a['median']) or 'n/a'])
    T += [md_table(['coin', 'year-end', 'P10', 'median', 'P90', 'P(> today)', 'P(> ATH)', 'P(< half of today)', 'ZERO P10 / med / P90', 'ZERO P(> today) / P(> ATH)',
                    'RAW P10 / med / P90', 'analog range', 'analog median'], rows), '']
    T += ['## T2 probability that any month-end close up to that year-end is above the ATH / below half of today (SHRUNK | ZERO)', '']
    T += [md_table(['coin', 'year-end', 'ever > ATH (SHRUNK)', 'ever < half of today (SHRUNK)', 'ever > ATH (ZERO)', 'ever < half of today (ZERO)'],
                   [[c, y, f"{100 * d['SHRUNK']['p_any_month_end_above_ath_by_then']:.0f} %", f"{100 * d['SHRUNK']['p_any_month_end_below_half_now_by_then']:.0f} %",
                     f"{100 * d['ZERO']['p_any_month_end_above_ath_by_then']:.0f} %", f"{100 * d['ZERO']['p_any_month_end_below_half_now_by_then']:.0f} %"]
                    for c in COINS for y, d in summary['year_end'][c].items()]), '']
    for c in COINS:
        df = pd.read_csv(os.path.join(OUT, f'monthly_{c}.csv'))
        T += [f'## T3 monthly {c} (price now {NOW[c]:,.2f}; SHRUNK bands, ZERO P10 / P90 alongside)', '']
        T += [md_table(['month', 'P10', 'P25', 'median', 'P75', 'P90', 'ZERO P10', 'ZERO P90', 'analog median', 'analog min – max'],
                       [[r.month, sig(r.SHRUNK_p10), sig(r.SHRUNK_p25), sig(r.SHRUNK_p50), sig(r.SHRUNK_p75), sig(r.SHRUNK_p90), sig(r.ZERO_p10), sig(r.ZERO_p90),
                         'n/a' if r.analog_cycles == 0 else sig(r.analog_median) + ('*' if r.analog_cycles < NCYC[c] else ''),
                         'n/a' if r.analog_cycles == 0 else f'{sig(r.analog_min)} – {sig(r.analog_max)}'] for r in df.itertuples()]), '']
    T += ['## T4 calibration, January anchors', '', md_table(list(cov_jan.columns), cov_jan.values.tolist()), '',
          '## T5 calibration, every monthly anchor (overlapping)', '', md_table(list(cov_all.columns), cov_all.values.tolist()), '',
          '## T6 calibration by coin, every monthly anchor', '', md_table(list(cov_coin.columns), cov_coin.values.tolist()), '']
    d = cal_jan[cal_jan.variant == 'SHRUNK']
    T += ['## T7 January anchors in detail (SHRUNK)', '', md_table(['anchor', 'coin', 'months ahead', 'history (months)', 'start price', 'P10', 'median', 'P90', 'realised', 'where'],
          [[r.anchor, r.coin, r.h, r.pool_months, sig(r.anchor_close), sig(r.p10), sig(r.p50), sig(r.p90), sig(r.realised), r.pos] for r in d.itertuples()]), '']
    T += ['## T8 block-length sensitivity, SHRUNK year-end P10 / median / P90', '',
          md_table(['coin', 'year-end', 'block 3', 'block 6 (used)', 'block 12'],
                   [[c, y, ' / '.join(sig(z) for z in summary['block_sensitivity']['3'][c][y]),
                     ' / '.join(sig(summary['year_end'][c][y]['SHRUNK'][k]) for k in ('p10', 'p50', 'p90')),
                     ' / '.join(sig(z) for z in summary['block_sensitivity']['12'][c][y])] for c in COINS for y in summary['year_end'][c]]), '']
    T += ['## T9 cross-check: start at the last full month close of the snapshot (' + str(last_full) + '), SHRUNK P10 / median / P90', '',
          md_table(['coin', 'start'] + [str(months[i].year) for i in ye],
                   [[c, sig(mc.loc[last_full, c], 5)] + [' / '.join(sig(summary['year_end_crosscheck_snapshot_anchor'][c][str(months[i].year)][k]) for k in ('p10', 'p50', 'p90')) for i in ye]
                    for c in COINS]), '']
    T += ['## T10 analog paths at year-end', '',
          md_table(['coin', 'year-end', '2016 cycle', '2016 damped', '2020 cycle', '2020 damped'],
                   [[c, y] + [sig(d['analog']['paths'].get(k)) if d['analog']['paths'].get(k) is not None else 'n/a' for k in ('cycle2016', 'cycle2016_damped', 'cycle2020', 'cycle2020_damped')]
                    for c in COINS for y, d in summary['year_end'][c].items()]), '']
    with open(os.path.join(OUT, 'tables.md'), 'w') as f:
        f.write('\n'.join(T))
    registry.result(LOOK, round=6, tier='D+V+H', data_manifest_hash=mh,
                    summary={'last_full_month': str(last_full), 'year_end_2030_SHRUNK_p10_p50_p90': {c: [round(summary['year_end'][c]['2030']['SHRUNK'][k], 2) for k in ('p10', 'p50', 'p90')] for c in COINS},
                             'calibration_all_anchors': summary['calibration']['all_monthly_anchors']})
    print(json.dumps({k: summary[k] for k in ('last_full_month', 'pools', 'cycle_decay', 'analog', 'ath')}, indent=1))
    print(open(os.path.join(OUT, 'tables.md')).read())


if __name__ == '__main__':
    main()
