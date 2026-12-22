import pandas as pd, numpy as np, glob, os
c = pd.read_csv("research3/data/candles.csv")
c["dt"]=pd.to_datetime(c.ot,unit="s",utc=True)
for src in ("research","research2"):
    for s in ("BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT"):
        for tf in ("1d","4h","1h"):
            r = pd.read_csv(f"{src}/data/{s}_{tf}.csv"); r["dt"]=pd.to_datetime(r.open_time,utc=True)
            d = c[(c.symbol==s)&(c.timeframe==tf)].merge(r,on="dt",suffixes=("","_r"),how="outer",indicator=True)
            both=d[d._merge=="both"]
            mism=int(((both.close-both.close_r).abs()>1e-9*both.close).sum()+((both.high-both.high_r).abs()>1e-9*both.high).sum()+((both.low-both.low_r).abs()>1e-9*both.low).sum()+((both.open-both.open_r).abs()>1e-9*both.open).sum())
            ro=d[d._merge=="right_only"]
            print(src,s,tf,"csv rows",len(r),"range",r.dt.min().date(),r.dt.max(),"| in both",len(both),"ohlc mismatches",mism,"| csv-only rows",len(ro))
for s in ("BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT"):
    r = pd.read_csv(f"verify/hold/{s}_1d.csv"); print("hold cols",list(r.columns)[:8], len(r)); break
