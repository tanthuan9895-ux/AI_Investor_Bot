"""Download PUBLIC Binance USD-M perpetual daily klines (no API key) into data/perp/."""
import json, time, urllib.request, csv, datetime as dt, os
OUT = '/private/tmp/claude-501/s/016935947564/scratchpad/research2/data/perp'
END = int(dt.datetime(2026, 12, 22, tzinfo=dt.timezone.utc).timestamp() * 1000)
for s in ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']:
    rows = []; st = 0
    while True:
        u = f'https://fapi.binance.com/fapi/v1/klines?symbol={s}&interval=1d&limit=1500&startTime={st}'
        k = json.load(urllib.request.urlopen(u, timeout=30))
        k = [r for r in k if r[6] < END]  # closed bars only
        if not k: break
        rows += k; st = k[-1][0] + 86400000
        if len(k) < 1000: break
        time.sleep(0.3)
    with open(os.path.join(OUT, f'{s}_perp_1d.csv'), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['open_time', 'open', 'high', 'low', 'close', 'volume'])
        for r in rows:
            w.writerow([dt.datetime.fromtimestamp(r[0] / 1000, dt.timezone.utc).strftime('%Y-%m-%d %H:%M:%S+00')] + r[1:6])
    print(s, len(rows), rows[0][0], rows[-1][0])
