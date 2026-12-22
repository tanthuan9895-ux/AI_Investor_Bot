"""Bot rule (app.strategy.sma_trend.short_condition_series) vs the research condition on the same CSV data."""
import sys, types
from types import SimpleNamespace as NS
import numpy as np, pandas as pd
sys.path.insert(0, '/Users/admin/AI_Investor_Bot/src')
from app.strategy import sma_trend as T
D='/private/tmp/claude-501/s/016935947564/scratchpad/research2/data'
def rd(s):
    d=pd.read_csv(f'{D}/{s}_1d.csv'); d['t']=pd.to_datetime(d.open_time,utc=True,format='ISO8601')
    return d.drop_duplicates('t').set_index('t').sort_index()
btc=rd('BTCUSDT'); btc_list=[(t.to_pydatetime(), float(c)) for t,c in btc.close.items()]
cfg=NS(sma_length=50, regime_sma_length=100)
bear=(btc.close<=btc.close.rolling(100).mean())
tot=mism=0
for s in ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']:
    sp=rd(s).astype({c:float for c in ['open','high','low','close']})
    sma=sp.close.rolling(50).mean(); vol=sp.close.pct_change().rolling(30).std()
    ref=(bear.reindex(sp.index).fillna(False)&(sma<sma.shift(5))&(sp.high.rolling(3).max()>=sma)&(sp.close<sma)&(sp.close<sp.low.shift(1))&vol.notna())
    bars=[NS(open_time=t.to_pydatetime(),close=r.close,high=r.high,low=r.low) for t,r in sp.iterrows()]
    # evaluate in rolling windows like the live scan (last ~200 bars) to keep it fast
    got=[]
    for k in range(len(bars)):
        w=bars[max(0,k-200):k+1]
        got.append(T.short_condition_series(w[-56:], [x for x in btc_list if x[0]<=w[-1].open_time][-102:], cfg)[-1])
    g=pd.Series([bool(x) for x in got], index=sp.index)
    valid=pd.Series([x is not None for x in got], index=sp.index)
    m=(g!=ref)&valid; tot+=int(ref.sum()); mism+=int(m.sum())
    print(s, 'ref true', int(ref.sum()), 'bot true', int(g.sum()), 'mismatches', int(m.sum()))
print('TOTAL ref true', tot, 'mismatches', mism)
