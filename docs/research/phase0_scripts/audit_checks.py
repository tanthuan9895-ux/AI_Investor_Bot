"""Phase-0 audit checks on a read-only CSV export of the production DB (no DB writes)."""
import sys, numpy as np, pandas as pd
sys.path.insert(0, "/Users/admin/AI_Investor_Bot/src")
from app.collector.indicator_engine import compute_indicator_frame, INDICATOR_COLUMNS

c = pd.read_csv("data/candles.csv"); i = pd.read_csv("data/indicators.csv"); f = pd.read_csv("data/funding.csv")
c["is_closed"] = c["is_closed"].astype(str).str.startswith("t")
print("== 1. stored indicators vs full-history recomputation (closed candles) ==")
DEC = {"rsi_14": 4, "atr_percent": 4, "volume_ratio": 4}
for (s, tf), g in c[c.is_closed].groupby(["symbol", "timeframe"]):
    g = g.sort_values("ot").set_index("ot")
    ref = compute_indicator_frame(g)
    st = i[(i.symbol == s) & (i.timeframe == tf)].set_index("ot")
    j = ref.join(st, rsuffix="_db", how="inner")
    worst = {}
    for col in INDICATOR_COLUMNS:
        a, b = j[col], j[col + "_db"]
        nulls = int((a.isna() != b.isna()).sum())
        rel = ((a - b).abs() / a.abs().clip(lower=1e-12)).max()
        absd = (a - b).abs().max()
        worst[col] = (nulls, absd, rel)
    bad = {k: v for k, v in worst.items() if v[0] or v[1] > 10 ** -(DEC.get(k, 8)) * 1.01}
    print(s, tf, "rows", len(j), "of", len(g), "| null-mismatch/absdiff>rounding:", bad or "none",
          "| max abs diff", f"{max(v[1] for v in worst.values()):.2e}")

print("\n== 2. bars per calendar year (closed) vs expected ==")
c["dt"] = pd.to_datetime(c.ot, unit="s", utc=True); c["year"] = c.dt.dt.year
print(c[c.is_closed].pivot_table(index=["symbol", "timeframe"], columns="year", values="ot", aggfunc="count").fillna(0).astype(int).to_string())

print("\n== 3. funding intervals ==")
f["dt"] = pd.to_datetime((f.ft * 1000).round().astype("int64"), unit="ms", utc=True)
for s, g in f.groupby("symbol"):
    d = g.dt.diff().dt.total_seconds().dropna() / 3600
    r = d.round(2)
    print(s, "n", len(g), "interval hours value counts:", r.round(0).value_counts().to_dict(),
          "| max gap h", round(d.max(), 2), "| first with mark_price:", g[g.mark_price.notna()].dt.min(),
          "| mark null", int(g.mark_price.isna().sum()))
    big = g[g.dt.diff().dt.total_seconds() / 3600 > 8.1]
    if len(big): print("   gaps >8h at:", [str(x) for x in big.dt.head(10)])
    g = g.assign(year=g.dt.dt.year)
    print("   mean rate bps/event by year:", (g.groupby("year").funding_rate.mean() * 1e4).round(3).to_dict())
    print("   |rate|>=0.3% events:", int((g.funding_rate.abs() >= 0.003).sum()), " min/max:", g.funding_rate.min(), g.funding_rate.max())

print("\n== 4. daily return stats per symbol/year (1d close-to-close) ==")
d = c[(c.timeframe == "1d") & c.is_closed].sort_values(["symbol", "ot"]).copy()
d["ret"] = d.groupby("symbol").close.pct_change()
t = d.groupby(["symbol", "year"]).agg(n=("ret", "size"), ann_vol=("ret", lambda x: x.std() * np.sqrt(365)),
        yr_ret=("ret", lambda x: (1 + x.fillna(0)).prod() - 1)).round(3)
print(t.unstack(0).to_string())
print("\n== 5. first/last close, 1d ==")
print(d.groupby("symbol").agg(first=("close", "first"), last=("close", "last"), n=("close", "size")).to_string())
print("\n== 6. daily return correlation (common sample from 2020-08-11) ==")
p = d.pivot(index="ot", columns="symbol", values="ret").dropna()
print(len(p), "days"); print(p.corr().round(3).to_string())
print("\n== 7. quote volume medians per year, 1h (USDT) ==")
h = c[(c.timeframe == "1h") & c.is_closed]
print((h.pivot_table(index="year", columns="symbol", values="quote_volume", aggfunc="median") / 1e6).round(2).to_string())
