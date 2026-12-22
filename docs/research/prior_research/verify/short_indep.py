"""Independent re-implementation of the RS-1 short book from final_specs.json text (not reusing research2 code).
Per-trade P&L as fraction of equity (non-compounded sum) for comparison with the reported stats."""
import numpy as np, pandas as pd
D='/private/tmp/claude-501/s/016935947564/scratchpad/research2/data'
SY=['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']; PERP_COST=0.00155
def rd(p):
    d=pd.read_csv(p); d['t']=pd.to_datetime(d.open_time,utc=True,format='ISO8601'); return d.drop_duplicates('t').set_index('t').sort_index().astype({c:float for c in ['open','high','low','close']})
btc=rd(f'{D}/BTCUSDT_1d.csv'); bear=(btc.close<=btc.close.rolling(100).mean())
trades=[]
for s in SY:
    sp=rd(f'{D}/{s}_1d.csv'); pp=rd(f'{D}/perp/{s}_perp_1d.csv')
    fu=pd.read_csv(f'{D}/{s}_funding.csv'); fu['t']=pd.to_datetime(fu.funding_time,utc=True,format='ISO8601'); fu=fu.set_index('t').funding_rate.astype(float)
    sma=sp.close.rolling(50).mean(); vol=sp.close.pct_change().rolling(30).std()*np.sqrt(365)
    cond=(bear.reindex(sp.index).fillna(False) & (sma<sma.shift(5)) & (sp.high.rolling(3).max()>=sma) & (sp.close<sma) & (sp.close<sp.low.shift(1)) & vol.notna())
    days=sp.index; armed=True; i=0; n=len(days)
    while i<n-1:
        d=days[i]
        if not cond.iloc[i]: armed=True
        if cond.iloc[i] and armed and days[i+1] in pp.index and d>=pp.index[0]:
            e_day=days[i+1]; entry=pp.at[e_day,'open']
            stop=max(sp.high.iloc[max(0,i-4):i+1].max(), entry*1.005); tgt=entry-2*(stop-entry)
            frac=min(0.25,0.10/vol.iloc[i]); exit_px=None; j=i+1; reason=None
            while j<n:
                dj=days[j]
                if dj not in pp.index: j+=1; continue
                o,h,l=pp.at[dj,'open'],pp.at[dj,'high'],pp.at[dj,'low']
                if j>i+1 and (o>=stop): exit_px,reason=o,'SL_GAP'
                elif j>i+1 and o<=tgt: exit_px,reason=o,'TP_GAP'
                elif h>=stop: exit_px,reason=stop,'SL'
                elif l<=tgt: exit_px,reason=tgt,'TP'
                if exit_px is not None: x_day=dj; break
                # decisions at close j
                if not bear.get(dj,False):
                    if j+1<n: exit_px,reason,x_day=pp.at[days[j+1],'open'],'REGIME',days[j+1]; j+=1
                    break
                if j-(i+1)+1>=15:
                    if j+1<n: exit_px,reason,x_day=pp.at[days[j+1],'open'],'TIME',days[j+1]; j+=1
                    break
                j+=1
            if exit_px is None: break
            f=fu[(fu.index>e_day)&(fu.index<=x_day)].sum()
            pnl=frac*((entry-exit_px)/entry - PERP_COST*(1+exit_px/entry) + f)
            trades.append((s,e_day.date(),x_day.date(),reason,round(100*pnl,3)))
            armed = (reason=='REGIME')
            i=j; continue
        i+=1
t=pd.DataFrame(trades,columns=['sym','entry','exit','reason','pnl_pct'])
w=t.pnl_pct[t.pnl_pct>0].sum(); l=-t.pnl_pct[t.pnl_pct<0].sum()
print('trades',len(t),'win%',round(100*(t.pnl_pct>0).mean(),1),'PF',round(w/l,2),'sum%',round(t.pnl_pct.sum(),1),'worst',t.pnl_pct.min())
t['y']=pd.to_datetime(t.entry).dt.year
print(t.groupby('y').pnl_pct.sum().round(1).to_dict()); print(t.groupby('sym').pnl_pct.agg(['sum','count']).round(1).to_dict())
print(t.reason.value_counts().to_dict()); print(t.tail(6).to_string())
