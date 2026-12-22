import json, sys, urllib.request, pandas as pd
out = sys.argv[1]
for s in ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']:
    url = f'https://api.binance.com/api/v3/klines?symbol={s}&interval=1d&startTime=1782864000000&limit=1000'  # 2026-07-01
    rows = json.load(urllib.request.urlopen(url, timeout=30))
    new = pd.DataFrame([{'open_time': pd.Timestamp(r[0], unit='ms', tz='UTC').isoformat(), 'open': r[1], 'high': r[2], 'low': r[3], 'close': r[4], 'volume': r[5]} for r in rows])
    new = new[pd.to_datetime(new.open_time) < pd.Timestamp('2026-12-21', tz='UTC')]
    old = pd.read_csv(f'research/data/{s}_1d.csv')
    old = old[pd.to_datetime(old.open_time, utc=True, format='ISO8601') < pd.Timestamp('2026-07-01', tz='UTC')]
    pd.concat([old, new], ignore_index=True).to_csv(f'{out}/{s}_1d.csv', index=False)
    print(s, len(new), new.open_time.iloc[0], new.open_time.iloc[-1])
