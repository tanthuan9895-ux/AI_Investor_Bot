"""Independent re-implementation of F1b-01 from the frozen spec text (not reusing research code)."""
import sys, numpy as np, pandas as pd
DATA = sys.argv[1]; END = pd.Timestamp(sys.argv[2], tz='UTC')
SYMS = ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']; COST = {'cons':0.00205,'norm':0.0013,'stress':0.003075}
def load(s):
    d = pd.read_csv(f'{DATA}/{s}_1d.csv'); d['t'] = pd.to_datetime(d['open_time'], utc=True, format='ISO8601')
    return d.drop_duplicates('t').set_index('t').sort_index()
raw = {s: load(s) for s in SYMS}
days = pd.date_range(pd.Timestamp('2017-08-17', tz='UTC'), END - pd.Timedelta(days=1), freq='D')
O = pd.DataFrame({s: raw[s]['open'].astype(float) for s in SYMS}).reindex(days)
C = pd.DataFrame({s: raw[s]['close'].astype(float) for s in SYMS}).reindex(days)
sma = C.rolling(50).mean(); vol = C.pct_change().rolling(30).std() * np.sqrt(365)
def run(cost):
    E = 1.0; units = dict.fromkeys(SYMS, 0.0); cash = 1.0; eq = []; trades = []; entry = {}
    for i, d in enumerate(days):
        if i > 0:
            p = days[i-1]
            for s in SYMS:
                o = O.at[d, s]
                if not np.isfinite(o): continue
                c, m, v = C.at[p, s], sma.at[p, s], vol.at[p, s]
                u = units[s]
                if u == 0 and np.isfinite(m) and np.isfinite(v) and c > m:
                    q = min(0.25, 0.10 / v) * Eprev / o
                    cash -= q * o * (1 + cost); units[s] = q; entry[s] = (d, q * o * (1 + cost), Eprev)
                elif u > 0 and np.isfinite(m) and c <= m:
                    cash += u * o * (1 - cost); units[s] = 0.0
                    ed, basis, e0 = entry.pop(s); trades.append((s, ed, d, (u * o * (1 - cost) - basis)))
                elif u > 0 and u * c / Eprev > 0.25:
                    q = u - 0.25 * Eprev / o
                    if q > 0:
                        cash += q * o * (1 - cost); units[s] = u - q
                        ed, basis, e0 = entry[s]; entry[s] = (ed, basis * (u - q) / u, e0)
                        trades.append((s + '-trim', ed, d, q * o * (1 - cost) - basis * q / u))
        Eprev = cash + sum(units[s] * C.at[d, s] for s in SYMS if units[s] > 0)
        eq.append(Eprev)
    return pd.Series(eq, index=days), trades
def stats(eq, start, end):
    e = eq[(eq.index >= start) & (eq.index < end)]
    prev = eq[eq.index < start]; base = prev.iloc[-1] if len(prev) else 1.0
    r = pd.concat([pd.Series([base]), e]).pct_change().dropna()
    yrs = len(r) / 365; tot = e.iloc[-1] / base
    dd = (e / e.cummax() - 1).min()
    return dict(net_pct=round(100*(tot-1),1), cagr=round(100*(tot**(1/yrs)-1),1), maxdd=round(100*dd,1), sharpe=round(r.mean()/r.std()*np.sqrt(365),2), days=len(r))
for sc in ('cons','norm','stress'):
    eq, tr = run(COST[sc])
    full = [t for t in tr if not t[0].endswith('-trim')]
    for nm,(a,b) in {'sel':('2017-08-17','2024-01-01'),'val':('2024-01-01','2026-07-01'),'hold':('2026-07-01',str(END.date()))}.items():
        a = pd.Timestamp(a, tz='UTC'); b = pd.Timestamp(b, tz='UTC')
        if a >= END: continue
        t = [x for x in full if a <= x[1] < b]
        g = sum(x[3] for x in t if x[3] > 0); l = -sum(x[3] for x in t if x[3] < 0)
        print(sc, nm, stats(eq, a, b), 'trades', len(t), 'pf', round(g/l,2) if l else None)
    if sc == 'cons': eq.to_csv(sys.argv[3])
