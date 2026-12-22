"""Phases 1-2 descriptive statistics on tier D (no forward-return conditioning beyond the registered feature tests)."""
import json, os
import numpy as np, pandas as pd
from data import Data, SYMS, TS
from strategies import bars

HERE = os.path.dirname(os.path.abspath(__file__))


def acf(x, lag):
    x = x.dropna().values; x = x - x.mean()
    return float((x[lag:] * x[:-lag]).sum() / (x * x).sum())


def runs(state):
    s = state.dropna().astype(int); chg = (s != s.shift()).cumsum()
    g = s.groupby(chg).agg(['first', 'size'])
    return g


def main():
    d = Data('D'); out = {}
    for tf, ann in (('1d', 365), ('4h', 365 * 6)):
        P = bars(d, tf); C = P['close']; lr = np.log(C).diff(); rows = {}
        for s in SYMS:
            x = lr[s].dropna()
            rows[s[:3]] = {'bars': int(len(x)), 'ann_vol_pct': round(100 * float(x.std() * np.sqrt(ann)), 1), 'skew': round(float(x.skew()), 2),
                           'excess_kurt': round(float(x.kurt()), 1), 'median_abs_bps': round(1e4 * float(x.abs().median()), 0),
                           'acf_abs_1': round(acf(x.abs(), 1), 3), 'acf_abs_5': round(acf(x.abs(), 5), 3), 'acf_abs_20': round(acf(x.abs(), 20), 3),
                           'worst_bar_pct': round(100 * float(np.expm1(x.min())), 1), 'best_bar_pct': round(100 * float(np.expm1(x.max())), 1)}
        out[f'dist_{tf}'] = rows
    P = bars(d, '1d'); C = P['close']; lr = np.log(C).diff()
    out['yearly_return_pct'] = {s[:3]: {int(y): round(100 * float(np.expm1(v)), 0) for y, v in lr[s].groupby(lr.index.year).sum().items() if lr[s][lr.index.year == y].notna().sum() > 30} for s in SYMS}
    out['maxdd_pct'] = {s[:3]: round(100 * float((C[s] / C[s].cummax() - 1).min()), 1) for s in SYMS}
    com = lr.dropna(); out['corr_daily_common'] = {a[:3]: {b[:3]: round(float(com[a].corr(com[b])), 2) for b in SYMS} for a in SYMS}
    out['corr_by_year_avg_pairwise'] = {int(y): round(float((g.corr().values.sum() - g.shape[1]) / (g.shape[1] ** 2 - g.shape[1])), 2) for y, g in lr.groupby(lr.index.year) if g.dropna(axis=1, how='all').shape[1] > 1}
    # concentration: share of the total log return that came from the 10 best days
    out['top10_days_share_of_log_return'] = {s[:3]: round(float(lr[s].nlargest(10).sum() / lr[s].sum()), 2) for s in SYMS}
    out['days_above_sma50_pct'] = {s[:3]: round(100 * float((C[s] > C[s].rolling(50).mean())[C[s].rolling(50).mean().notna()].mean()), 1) for s in SYMS}
    # ---------------- regimes (causal definitions)
    b = C['BTCUSDT']; s100 = b.rolling(100).mean(); bull = (b > s100).where(s100.notna())
    g = runs(bull); reg = {}
    for st, nm in ((1, 'bull'), (0, 'bear')):
        z = g[g['first'] == st]['size']
        reg[nm] = {'episodes': int(len(z)), 'days_pct': round(100 * float(z.sum() / g['size'].sum()), 1), 'mean_days': round(float(z.mean()), 1),
                   'median_days': float(z.median()), 'episodes_le_5d': int((z <= 5).sum()), 'longest': int(z.max())}
    out['regime_btc_sma100'] = reg
    blr = lr['BTCUSDT']; v30 = blr.rolling(30).std(); hv = (v30 > v30.rolling(365, min_periods=180).median()).where(v30.rolling(365, min_periods=180).median().notna())
    st4 = (bull * 2 + hv).dropna().astype(int)     # 0 bear/lowvol 1 bear/highvol 2 bull/lowvol 3 bull/highvol
    names = ['bear_lowvol', 'bear_highvol', 'bull_lowvol', 'bull_highvol']
    out['regime4_days_pct'] = {names[k]: round(100 * float((st4 == k).mean()), 1) for k in range(4)}
    tm = pd.crosstab(st4.shift(1), st4, normalize='index')
    out['regime4_daily_transition'] = {names[int(i)]: {names[int(j)]: round(float(tm.loc[i, j]), 3) for j in tm.columns} for i in tm.index}
    out['regime4_mean_run_days'] = {names[k]: round(float(runs(st4 == k).query('first == 1')['size'].mean()), 1) for k in range(4)}
    # descriptive (not a test): mean daily log return by regime and coin, bps
    out['mean_daily_bps_by_regime_descriptive'] = {s[:3]: {names[k]: round(1e4 * float(lr[s].shift(-1)[st4.reindex(lr.index) == k].mean()), 1) for k in range(4)} for s in SYMS}
    # detection lag against hindsight turning points (zigzag 40 % on BTC daily closes) -- hindsight is used only to measure the lag
    piv = []; hi = lo = b.iloc[0]; hi_t = lo_t = b.index[0]; trend = 0
    for t, px in b.items():
        if px > hi: hi, hi_t = px, t
        if px < lo: lo, lo_t = px, t
        if trend >= 0 and px <= hi * 0.6:
            piv.append(('peak', hi_t, hi)); trend = -1; lo, lo_t = px, t
        elif trend <= 0 and px >= lo * 1.4 and (trend == -1 or lo_t > b.index[0]):
            piv.append(('trough', lo_t, lo)); trend = 1; hi, hi_t = px, t
    lagrows = []
    for kind, t, px in piv:
        want = 0 if kind == 'peak' else 1
        after = bull[bull.index > t]; hit = after[after == want]
        if len(hit):
            ft = hit.index[0]; lagrows.append({'turn': kind, 'date': str(t.date()), 'price': round(float(px)), 'regime_flip': str(ft.date()),
                                               'lag_days': int((ft - t).days), 'move_given_up_pct': round(100 * float(b[ft] / px - 1), 1)})
    out['regime_detection_lag_vs_hindsight'] = lagrows
    # vol clustering / predictability of volatility: correlation of sigma7 with the next 7 days' realised sigma
    s7 = lr.rolling(7).std(); out['vol_persistence_corr_sigma7_next7'] = {s[:3]: round(float(s7[s].corr(s7[s].shift(-7))), 2) for s in SYMS}
    json.dump(out, open(os.path.join(HERE, 'results', 'descriptive.json'), 'w'), indent=1)
    print(json.dumps(out, indent=0))


if __name__ == '__main__':
    main()
