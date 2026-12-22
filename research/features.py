"""Phases 1-3: registered feature-level tests on tier D only (<= 40), plus descriptive statistics.

python research/features.py prereg   # writes the 40 pre-registrations (no data touched)
python research/features.py run      # runs them on tier D, BH-FDR 10 %, writes results/feature_tests.json
"""
import json, math, os, sys
import numpy as np, pandas as pd
import registry, stats
from data import Data, SYMS, TF_H, TS
from strategies import bars

HERE = os.path.dirname(os.path.abspath(__file__))
ALTS = ['ETHUSDT', 'SOLUSDT', 'BNBUSDT']
# id: (timeframe, horizon in bars, hypothesised sign, kind, description)
TESTS = {
 'T01': ('1d', 7, +1, 'ts', 'momentum: 30-day log return'),
 'T02': ('1d', 7, +1, 'ts', 'momentum: 90-day log return'),
 'T03': ('1d', 7, +1, 'ts', 'trend: close / SMA50 - 1'),
 'T04': ('4h', 6, +1, 'ts', 'momentum 4h: 42-bar (7 d) log return'),
 'T05': ('4h', 6, +1, 'ts', 'momentum 4h: 6-bar (1 d) log return'),
 'T06': ('1d', 1, -1, 'ts', 'reversal: 1-day log return'),
 'T07': ('4h', 1, -1, 'ts', 'reversal 4h: 1-bar log return'),
 'T08': ('1d', 3, -1, 'ts', 'reversal: 3-day log return'),
 'T09': ('1d', 3, +1, 'ts', 'down-shock: 1-day return < -2 sigma30 (event), bounce'),
 'T10': ('1d', 3, +1, 'ts', 'up-shock: 1-day return > +2 sigma30 (event), continuation'),
 'T11': ('4h', 6, +1, 'ts', 'down-shock 4h: bar return < -2.5 sigma(180 bars) (event), bounce'),
 'T12': ('1d', 7, -1, 'ts', 'volatility ratio sigma7 / sigma90'),
 'T13': ('1d', 7, +1, 'ts', 'range compression (7-d range < 0.6 x its 180-d median) x sign(close - SMA50)'),
 'T14': ('1d', 7, +1, 'ts', 'breakout: close > highest high of prior 20 days (event)'),
 'T15': ('1d', 7, -1, 'ts', 'breakdown: close < lowest low of prior 20 days (event)'),
 'T16': ('4h', 6, +1, 'ts', 'breakout 4h: close > highest high of prior 30 bars (event)'),
 'T17': ('1d', 5, -1, 'ts', 'failed breakout: 20-d breakout in the last 3 days and close back below the pre-breakout high (event)'),
 'T18': ('1d', 5, +1, 'ts', 'pullback in uptrend: close > SMA100 and 3-d return < -1 sigma (event)'),
 'T19': ('4h', 6, +1, 'ts', 'cross-timeframe pullback: last daily close > SMA50(1d) and RSI14(4h) < 30 (event)'),
 'T20': ('1d', 5, -1, 'ts', 'bear rally: close < SMA100 and 3-d return > +1 sigma (event)'),
 'T21': ('4h', 1, +1, 'alts', 'lead-lag 4h: BTC 1-bar return minus own 1-bar return (alts catch up)'),
 'T22': ('1d', 7, +1, 'cs', 'cross-sectional momentum: 30-d return minus cross-coin mean -> relative return'),
 'T23': ('1d', 7, -1, 'cs', 'cross-sectional reversal: 7-d return minus cross-coin mean -> relative return'),
 'T24': ('1d', 7, +1, 'ethbtc', 'ETH/BTC ratio vs its SMA50 -> ETH minus BTC forward return'),
 'T25': ('1d', 5, -1, 'altrel', 'residual reversal: alt 5-d return minus beta90 x BTC 5-d return -> alt minus BTC forward return'),
 'T26': ('1d', 7, +1, 'ts', 'breadth: fraction of listed coins above SMA50 (market level)'),
 'T27': ('4h', 6, +1, 'ts', 'cross-timeframe agreement: sign(6-bar return) where it agrees with the daily SMA50 trend, else 0'),
 'T28': ('1d', 3, +1, 'ts', 'volume-confirmed move: sign(1-d return) x clip(volume / 20-d mean - 1, -1, 3)'),
 'T29': ('1d', 3, +1, 'ts', 'capitulation volume: down day with volume > 2 x 20-d mean (event)'),
 'T30': ('4h', 6, +1, 'ts', 'perp taker-buy imbalance: 6-bar mean of taker-buy share - 0.5 (perp era)'),
 'T31': ('1d', 7, -1, 'ts', 'funding level: mean of the last 9 published funding rates'),
 'T32': ('1d', 7, -1, 'ts', 'funding z-score: 9-event mean vs its own trailing 90-day mean and std'),
 'T33': ('1d', 7, -1, 'ts', 'basis: 3-day mean of perp close / spot close - 1'),
 'T34': ('1d', 7, -1, 'cs', 'cross-sectional funding: 9-event mean minus cross-coin mean -> relative return'),
 'T35': ('1d', 1, -1, 'ts', 'calendar: next day is Saturday or Sunday (event)'),
 'T36': ('4h', 1, +1, 'ts', 'calendar 4h: next bar is the 20:00-24:00 UTC bar (event)'),
 'T37': ('1d', 1, +1, 'ts', 'calendar: next day is one of the last 2 or first 3 days of a month (event)'),
 'T38': ('1d', 7, -1, 'ts', 'regime: BTC close <= SMA100 (market level, event)'),
 'T39': ('1d', 30, +1, 'ts', 'drawdown depth: close / 365-d high - 1 (deeper = lower forward return)'),
 'T40': ('1d', 7, +1, 'ts', 'trend quality: 30-d efficiency ratio x sign(30-d return)'),
}


def prereg():
    for k, (tf, h, sign, kind, desc) in TESTS.items():
        registry.prereg('feature_test', k, phase=3, hypothesis=desc, spec={'tf': tf, 'horizon_bars': h, 'hyp_sign': sign, 'kind': kind},
                        tier='D', method='FREEZE-1 statistics.feature_tests; forward return winsorised per coin at 1/99 %; first 7 days per coin dropped')
    print(registry.counters())


def rsi(C, n=14):
    d = C.diff(); up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    return 100 - 100 / (1 + up / dn)


def daily_to_4h(dser, idx4):
    """Value of a daily series known at each 4h bar close: the daily bar that closed at or before that instant."""
    known_at = dser.copy(); known_at.index = dser.index + pd.Timedelta(days=1)
    return known_at.reindex(known_at.index.union(idx4 + pd.Timedelta(hours=4))).ffill().reindex(idx4 + pd.Timedelta(hours=4)).set_axis(idx4)


def funding_mean(data, idx, tf, n=9):
    out = {}
    close_t = pd.DataFrame({'t': idx + pd.Timedelta(hours=TF_H[tf])})
    for s in SYMS:
        f = data.funding(s); ff = pd.DataFrame({'t': f.funding_time, 'm': f.funding_rate.rolling(n).mean()})
        out[s] = pd.merge_asof(close_t, ff, on='t')['m'].values
    return pd.DataFrame(out, index=idx)


def build_features(data):
    P1 = bars(data, '1d'); P4 = bars(data, '4h'); F = {}
    C, H, L, V = P1['close'], P1['high'], P1['low'], P1['volume']
    lr = np.log(C).diff(); s30 = lr.rolling(30).std(); r3 = np.log(C / C.shift(3))
    sma50, sma100 = C.rolling(50).mean(), C.rolling(100).mean()
    F['T01'] = np.log(C / C.shift(30)); F['T02'] = np.log(C / C.shift(90)); F['T03'] = C / sma50 - 1
    C4, H4 = P4['close'], P4['high']; lr4 = np.log(C4).diff()
    F['T04'] = np.log(C4 / C4.shift(42)); F['T05'] = np.log(C4 / C4.shift(6))
    F['T06'] = lr; F['T07'] = lr4; F['T08'] = r3
    z1 = lr / s30.shift(1)
    F['T09'] = (z1 < -2).astype(float).where(z1.notna()); F['T10'] = (z1 > 2).astype(float).where(z1.notna())
    z4 = lr4 / lr4.rolling(180).std().shift(1); F['T11'] = (z4 < -2.5).astype(float).where(z4.notna())
    F['T12'] = lr.rolling(7).std() / lr.rolling(90).std()
    rng7 = (H.rolling(7).max() - L.rolling(7).min()) / C; comp = rng7 < 0.6 * rng7.rolling(180).median()
    F['T13'] = (comp.astype(float) * np.sign(C - sma50)).where(rng7.rolling(180).median().notna() & sma50.notna())
    hh20, ll20 = H.rolling(20).max(), L.rolling(20).min()
    B = C > hh20.shift(1)
    F['T14'] = B.astype(float).where(hh20.shift(1).notna()); F['T15'] = (C < ll20.shift(1)).astype(float).where(ll20.shift(1).notna())
    F['T16'] = (C4 > H4.rolling(30).max().shift(1)).astype(float).where(H4.rolling(30).max().shift(1).notna())
    F['T17'] = ((B.shift(1, fill_value=False) | B.shift(2, fill_value=False) | B.shift(3, fill_value=False)) & (C < hh20.shift(4))).astype(float).where(hh20.shift(4).notna())
    zz3 = r3 / (s30 * math.sqrt(3))
    F['T18'] = ((C > sma100) & (zz3 < -1)).astype(float).where(sma100.notna() & zz3.notna())
    F['T20'] = ((C < sma100) & (zz3 > 1)).astype(float).where(sma100.notna() & zz3.notna())
    up_d = (C > sma50).astype(float).where(sma50.notna())
    up4 = pd.DataFrame({s: daily_to_4h(up_d[s], C4.index) for s in SYMS})
    r4 = rsi(C4); F['T19'] = ((up4 == 1) & (r4 < 30)).astype(float).where(up4.notna() & r4.notna())
    F['T21'] = pd.DataFrame({s: lr4['BTCUSDT'] - lr4[s] for s in ALTS})
    r30, r7 = np.log(C / C.shift(30)), np.log(C / C.shift(7))
    F['T22'] = r30.sub(r30.mean(axis=1), axis=0).where(r30.notna().sum(axis=1) >= 3)
    F['T23'] = r7.sub(r7.mean(axis=1), axis=0).where(r7.notna().sum(axis=1) >= 3)
    ratio = C['ETHUSDT'] / C['BTCUSDT']; F['T24'] = pd.DataFrame({'ETHUSDT': ratio / ratio.rolling(50).mean() - 1})
    r5 = np.log(C / C.shift(5)); beta = pd.DataFrame({s: lr[s].rolling(90).cov(lr['BTCUSDT']) / lr['BTCUSDT'].rolling(90).var() for s in ALTS})
    F['T25'] = pd.DataFrame({s: r5[s] - beta[s] * r5['BTCUSDT'] for s in ALTS})
    above = (C > sma50).where(sma50.notna()); br = above.mean(axis=1)
    F['T26'] = pd.DataFrame({s: br.where(C[s].notna()) for s in SYMS})
    sg = np.sign(np.log(C4 / C4.shift(6))); tr4 = up4 * 2 - 1
    F['T27'] = sg.where(sg == tr4, 0.0).where(sg.notna() & tr4.notna())
    vr = V / V.rolling(20).mean().shift(1)
    F['T28'] = np.sign(lr) * (vr - 1).clip(-1, 3); F['T29'] = ((lr < 0) & (vr > 2)).astype(float).where(vr.notna() & lr.notna())
    pq = data.panel('perp', '4h', 'quote_volume'); pt = data.panel('perp', '4h', 'taker_buy_quote')
    F['T30'] = ((pt / pq).where(pq > 0) - 0.5).rolling(6).mean().reindex(C4.index)
    f9 = funding_mean(data, C.index, '1d'); F['T31'] = f9
    F['T32'] = (f9 - f9.rolling(90).mean()) / f9.rolling(90).std()
    pc = data.panel('perp', '1d', 'close').reindex(C.index); F['T33'] = (pc / C - 1).rolling(3).mean()
    F['T34'] = f9.sub(f9.mean(axis=1), axis=0).where(f9.notna().sum(axis=1) >= 3)
    nxt = C.index + pd.Timedelta(days=1); one = pd.DataFrame(1.0, index=C.index, columns=SYMS).where(C.notna())
    F['T35'] = one.mul(pd.Series(nxt.dayofweek >= 5, index=C.index).astype(float), axis=0)
    F['T36'] = pd.DataFrame(1.0, index=C4.index, columns=SYMS).where(C4.notna()).mul(pd.Series((C4.index + pd.Timedelta(hours=4)).hour == 20, index=C4.index).astype(float), axis=0)
    tom = (nxt.day <= 3) | ((nxt + pd.Timedelta(days=2)).month != nxt.month)
    F['T37'] = one.mul(pd.Series(tom, index=C.index).astype(float), axis=0)
    b = C['BTCUSDT']; b100 = b.rolling(100).mean(); bear = (~(b > b100)).astype(float).where(b100.notna())
    F['T38'] = pd.DataFrame({s: bear.where(C[s].notna()) for s in SYMS})
    F['T39'] = C / C.rolling(365, min_periods=180).max() - 1
    er = (C - C.shift(30)).abs() / C.diff().abs().rolling(30).sum(); F['T40'] = er * np.sign(r30)
    return F, P1, P4


def fwd(P, h):
    O = P['open']
    return np.log(O.shift(-(h + 1)) / O.shift(-1))


def run_test(tid, S, P, tf, h, kind):
    Fw = fwd(P, h)
    if kind == 'cs':
        Fw = Fw.sub(Fw.mean(axis=1), axis=0).where(Fw.notna().sum(axis=1) >= 3)
    elif kind == 'ethbtc':
        Fw = pd.DataFrame({'ETHUSDT': Fw['ETHUSDT'] - Fw['BTCUSDT']})
    elif kind in ('altrel',):
        Fw = pd.DataFrame({s: Fw[s] - Fw['BTCUSDT'] for s in ALTS})
    elif kind == 'alts':
        Fw = Fw[ALTS]
    S = S.reindex(Fw.index)[list(Fw.columns)].astype(float).copy()
    bpd = 24 // TF_H[tf]
    for s in S.columns:                      # drop the listing week
        fv = P['close'][s].first_valid_index()
        if fv is not None:
            S.loc[S.index < fv + pd.Timedelta(days=7), s] = np.nan
    ok = S.notna() & Fw.notna(); S = S.where(ok); Fw = Fw.where(ok)
    lo, hi = Fw.quantile(0.01), Fw.quantile(0.99); Fc = Fw.clip(lo, hi, axis=1)
    z = (S - S.mean()) / S.std(); Fd = Fc - Fc.mean()
    x = (z * Fd).mean(axis=1, skipna=True).dropna()
    lag = int(math.ceil(1.5 * h)); t, n = stats.nw_tstat(x.values, lag)
    res = {'id': tid, 'tf': tf, 'h': h, 'n_bars': int(n), 'n_obs': int(ok.values.sum()), 't': round(t, 3), 'p': stats.pval_two_sided(t),
           'ic': round(float(np.nanmean([np.corrcoef(S[c].dropna(), Fc[c].dropna())[0, 1] for c in S.columns if S[c].notna().sum() > 30])), 4)}
    yrs = x.groupby(x.index.year).mean(); res['year_sign'] = {int(k): int(np.sign(v)) for k, v in yrs.items()}
    res['coin_t'] = {c[:3]: round(stats.nw_tstat((z[c] * Fd[c]).dropna().values, lag)[0], 2) for c in S.columns}
    binary = set(np.unique(S.values[np.isfinite(S.values)]).tolist()) <= {0.0, 1.0}
    if binary:
        ev = Fw.where(S == 1).stack(); ne = Fw.where(S == 0).stack()
        res.update(events=int(len(ev)), fwd_event_bps=round(1e4 * float(ev.mean()), 1) if len(ev) else None, fwd_other_bps=round(1e4 * float(ne.mean()), 1))
    else:
        rk = S.rank(pct=True); top = Fw.where(rk > 0.8).stack(); bot = Fw.where(rk < 0.2).stack()
        res.update(fwd_top20_bps=round(1e4 * float(top.mean()), 1), fwd_bottom20_bps=round(1e4 * float(bot.mean()), 1))
    return res


def run():
    assert registry.is_registered('FREEZE-1') and all(registry.is_registered(k) for k in TESTS)
    data = Data('D'); F, P1, P4 = build_features(data); out = []
    for k, (tf, h, sign, kind, desc) in TESTS.items():
        r = run_test(k, F[k], P1 if tf == '1d' else P4, tf, h, kind); r['hyp_sign'] = sign; r['desc'] = desc; out.append(r)
    rej, adj = stats.bh([r['p'] for r in out], 0.10)
    for r, a, b in zip(out, rej, adj):
        ys = list(r['year_sign'].values()); cs = [np.sign(v) for v in r['coin_t'].values()]; s = np.sign(r['t'])
        r['p_bh'] = round(b, 4); r['fdr_reject'] = bool(a); r['sign_as_hypothesised'] = bool(s == r['hyp_sign'])
        r['years_same_sign'] = f"{sum(1 for v in ys if v == s)}/{len(ys)}"; r['coins_same_sign'] = f"{sum(1 for v in cs if v == s)}/{len(cs)}"
        r['stable'] = bool(sum(1 for v in ys if v == s) > len(ys) / 2 and sum(1 for v in cs if v == s) > len(cs) / 2)
        r['survives'] = bool(a and r['stable'])
        registry.result(r['id'], tier='D', summary={k: r[k] for k in ('t', 'p', 'p_bh', 'fdr_reject', 'stable', 'survives', 'sign_as_hypothesised', 'n_bars')},
                        data_manifest_hash=data.manifest_hash)
    os.makedirs(os.path.join(HERE, 'results'), exist_ok=True)
    json.dump(out, open(os.path.join(HERE, 'results', 'feature_tests.json'), 'w'), indent=1)
    for r in out:
        mag = f"ev {r.get('events')} {r.get('fwd_event_bps')} vs {r.get('fwd_other_bps')}" if 'events' in r else f"top {r['fwd_top20_bps']} bot {r['fwd_bottom20_bps']}"
        print(f"{r['id']} {r['tf']} h{r['h']:>2} t={r['t']:>6.2f} p={r['p']:.4f} bh={r['p_bh']:.3f} {'REJ' if r['fdr_reject'] else '   '} "
              f"{'stable' if r['stable'] else 'unstab'} hyp={'ok' if r['sign_as_hypothesised'] else 'NO'} yrs {r['years_same_sign']} coins {r['coins_same_sign']} | {mag} | {r['desc'][:60]}")


if __name__ == '__main__':
    {'prereg': prereg, 'run': run}[sys.argv[1]]()
