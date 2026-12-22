import sys, numpy as np, pandas as pd
sys.path.insert(0, "/Users/admin/AI_Investor_Bot/src")
from app.collector.indicator_engine import compute_indicator_frame
c = pd.read_csv("data/candles.csv"); i = pd.read_csv("data/indicators.csv")
c["is_closed"] = c["is_closed"].astype(str).str.startswith("t")
for (s, tf) in [("BTCUSDT","1d"),("BTCUSDT","4h"),("BTCUSDT","1h"),("SOLUSDT","1d"),("BNBUSDT","1h")]:
    g = c[(c.symbol==s)&(c.timeframe==tf)&c.is_closed].sort_values("ot").set_index("ot")
    ref = compute_indicator_frame(g); st = i[(i.symbol==s)&(i.timeframe==tf)].set_index("ot")
    for col, thr in (("ema_200", 1e-4), ("ema_50", 1e-4), ("ema_20",1e-4), ("rsi_14", 0.0), ("volume_ratio",0.0), ("atr_14",1e-4)):
        rel = ((ref[col]-st[col]).abs()/ref[col].abs()).dropna()
        if col in ("rsi_14","volume_ratio"): rel = (ref[col].round(4)-st[col]).abs().dropna(); bad = rel[rel>1e-4]
        else: bad = rel[rel>thr]
        if len(bad):
            t = pd.to_datetime(bad.index, unit="s", utc=True)
            # contiguous segments
            segs=[]; idx=list(bad.index); step={"1d":86400,"4h":14400,"1h":3600}[tf]
            a=idx[0]; p=idx[0]
            for x in idx[1:]:
                if x-p>step*50: segs.append((a,p)); a=x
                p=x
            segs.append((a,p))
            print(s,tf,col,"rows off:",len(bad),"max",round(float(bad.max()),5),
                  [(str(pd.to_datetime(a,unit='s',utc=True))[:16],str(pd.to_datetime(b,unit='s',utc=True))[:16]) for a,b in segs])
        else: print(s,tf,col,"OK (all within tolerance)")
    # first non-null ema200 in db
    print("  first db ema_200 row:", pd.to_datetime(st.ema_200.first_valid_index(),unit='s',utc=True), "| first ref:", pd.to_datetime(ref.ema_200.first_valid_index(),unit='s',utc=True))
