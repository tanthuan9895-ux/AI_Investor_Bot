import sys, numpy as np, pandas as pd
sys.path.insert(0, "/Users/admin/AI_Investor_Bot/src")
from app.collector.indicator_engine import compute_indicator_frame
c = pd.read_csv("data/candles.csv"); i = pd.read_csv("data/indicators.csv")
c["is_closed"] = c["is_closed"].astype(str).str.startswith("t")
rows=[]
for (s, tf), g in c[c.is_closed].groupby(["symbol","timeframe"]):
    g = g.sort_values("ot").set_index("ot")
    ref = compute_indicator_frame(g); st = i[(i.symbol==s)&(i.timeframe==tf)].set_index("ot")
    rel = ((st.ema_200-ref.ema_200)/ref.ema_200).dropna()
    flip = ((g.close>st.ema_200)!=(g.close>ref.ema_200)) & st.ema_200.notna()
    dev = rel[(rel.index>=pd.Timestamp("2021-07-01",tz="UTC").timestamp())&(rel.index<pd.Timestamp("2026-07-01",tz="UTC").timestamp())]
    fl_dev = flip[(flip.index>=pd.Timestamp("2021-07-01",tz="UTC").timestamp())&(flip.index<pd.Timestamp("2026-07-01",tz="UTC").timestamp())]
    rows.append(dict(symbol=s,tf=tf,n=len(rel),gt_0p1pct=int((rel.abs()>1e-3).sum()),gt_1pct=int((rel.abs()>1e-2).sum()),
        max_pct=round(rel.abs().max()*100,2),last_pct=round(rel.iloc[-1]*100,4),
        price_vs_ema200_flips=int(flip.sum()), flips_2021H2_2026H1=int(fl_dev.sum()), gt1pct_2021H2_2026H1=int((dev.abs()>1e-2).sum())))
print(pd.DataFrame(rows).to_string(index=False))
