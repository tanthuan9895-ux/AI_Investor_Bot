"""Build the frozen research data snapshot (read-only on production; public Binance endpoints, no keys).

Usage:  python research/snapshot.py db      # COPY ... TO STDOUT from the app DB (SELECT only)
        python research/snapshot.py perp    # public USD-M perp + mark-price klines
        python research/snapshot.py split   # split into tier files D / V / H and write manifest.json
"""
import csv, hashlib, json, os, subprocess, sys, time, urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'research_data')
RAW = os.path.join(DATA, 'raw')
SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']
TFS = ['1h', '4h', '1d']
SNAP_END = '2026-12-22 00:00:00+00'     # exclusive: last bar used closes at this instant
TIERS = {'D': ('1970-01-01', '2023-01-01'), 'V': ('2023-01-01', '2026-07-01'), 'H': ('2026-07-01', '2026-12-22')}
PSQL = ['docker', 'exec', 'investor_bot_db', 'psql', '-U', 'investor_bot', '-d', 'investor_bot', '-c']
SQL_C = ("\\copy (select symbol, timeframe, open_time, close_time, open, high, low, close, volume, quote_volume, trades_count "
         "from ohlcv_candles where is_closed and close_time < '%s' order by symbol, timeframe, open_time) to stdout with csv header" % SNAP_END)
SQL_F = ("\\copy (select symbol, funding_time, funding_rate, mark_price from funding_rates "
         "where funding_time <= '%s' order by symbol, funding_time) to stdout with csv header" % SNAP_END)


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def db():
    os.makedirs(RAW, exist_ok=True)
    for name, sql in (('db_candles.csv', SQL_C), ('db_funding.csv', SQL_F)):
        out = subprocess.run(PSQL + [sql], check=True, capture_output=True).stdout
        with open(os.path.join(RAW, name), 'wb') as f:
            f.write(out)
        print(name, len(out))


def fetch(url):
    for k in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'research-client'})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa
            time.sleep(2 + 3 * k)
    raise RuntimeError('fetch failed ' + url)


def perp():
    os.makedirs(RAW, exist_ok=True)
    end_ms = int(datetime(2026, 12, 22, tzinfo=timezone.utc).timestamp() * 1000)
    step = {'1h': 3600_000, '4h': 14400_000, '1d': 86400_000}
    for kind, ep in (('perp', 'klines'), ('mark', 'markPriceKlines')):
        for s in SYMS:
            for tf in TFS:
                path = os.path.join(RAW, f'{kind}_{s}_{tf}.csv')
                if os.path.exists(path):
                    continue
                rows = []; start = int(datetime(2019, 9, 1, tzinfo=timezone.utc).timestamp() * 1000)
                while start < end_ms:
                    js = fetch(f'https://fapi.binance.com/fapi/v1/{ep}?symbol={s}&interval={tf}&startTime={start}&limit=1500')
                    js = [r for r in js if r[0] + step[tf] <= end_ms]
                    if not js:
                        break
                    rows += js; start = js[-1][0] + step[tf]
                    time.sleep(0.25)
                with open(path + '.tmp', 'w', newline='') as f:
                    w = csv.writer(f)
                    w.writerow(['open_time_ms', 'open', 'high', 'low', 'close', 'volume', 'close_time_ms', 'quote_volume',
                                'trades_count', 'taker_buy_base', 'taker_buy_quote'])
                    for r in rows:
                        w.writerow(r[:11])
                os.replace(path + '.tmp', path)
                print(kind, s, tf, len(rows), flush=True)


def split():
    import pandas as pd
    man = {'snapshot_end_exclusive': SNAP_END, 'created_utc': datetime.now(timezone.utc).isoformat(), 'tiers': TIERS,
           'sql': {'candles': SQL_C, 'funding': SQL_F},
           'perp_source': 'https://fapi.binance.com/fapi/v1/klines and /markPriceKlines (public)', 'files': {}}
    for t in TIERS:
        os.makedirs(os.path.join(DATA, t), exist_ok=True)

    def put(df, tcol, name):
        for t, (a, b) in TIERS.items():
            a, b = pd.Timestamp(a, tz='UTC'), pd.Timestamp(b, tz='UTC')
            d = df[(df[tcol] >= a) & (df[tcol] < b)]
            p = os.path.join(DATA, t, name)
            d.to_csv(p, index=False)
            man['files'][f'{t}/{name}'] = {'sha256': sha(p), 'rows': len(d),
                                           'min': str(d[tcol].min()) if len(d) else None, 'max': str(d[tcol].max()) if len(d) else None}

    c = pd.read_csv(os.path.join(RAW, 'db_candles.csv'))
    c['open_time'] = pd.to_datetime(c['open_time'], utc=True, format='ISO8601')
    c['close_time'] = pd.to_datetime(c['close_time'], utc=True, format='ISO8601')
    for (s, tf), g in c.groupby(['symbol', 'timeframe']):
        put(g.drop(columns=['symbol', 'timeframe']), 'open_time', f'spot_{s}_{tf}.csv')
    f = pd.read_csv(os.path.join(RAW, 'db_funding.csv'))
    f['funding_time'] = pd.to_datetime(f['funding_time'], utc=True, format='ISO8601').dt.floor('s')
    for s, g in f.groupby('symbol'):
        # a funding event stamped exactly at a tier boundary belongs to the earlier tier (it settles the earlier interval)
        g = g.drop(columns=['symbol']).copy(); g['_k'] = g['funding_time'] - pd.Timedelta(seconds=1)
        for t, (a, b) in TIERS.items():
            a, b = pd.Timestamp(a, tz='UTC'), pd.Timestamp(b, tz='UTC')
            d = g[(g['_k'] >= a) & (g['_k'] < b)].drop(columns=['_k'])
            p = os.path.join(DATA, t, f'funding_{s}.csv'); d.to_csv(p, index=False)
            man['files'][f'{t}/funding_{s}.csv'] = {'sha256': sha(p), 'rows': len(d), 'min': str(d.funding_time.min()) if len(d) else None,
                                                    'max': str(d.funding_time.max()) if len(d) else None}
    for kind in ('perp', 'mark'):
        for s in SYMS:
            for tf in TFS:
                d = pd.read_csv(os.path.join(RAW, f'{kind}_{s}_{tf}.csv'))
                d['open_time'] = pd.to_datetime(d['open_time_ms'], unit='ms', utc=True)
                d['close_time'] = pd.to_datetime(d['close_time_ms'], unit='ms', utc=True)
                d = d.drop(columns=['open_time_ms', 'close_time_ms'])
                d = d[['open_time', 'close_time'] + [x for x in d.columns if x not in ('open_time', 'close_time')]]
                put(d, 'open_time', f'{kind}_{s}_{tf}.csv')
    for n in sorted(os.listdir(RAW)):
        man['files'][f'raw/{n}'] = {'sha256': sha(os.path.join(RAW, n))}
    blob = json.dumps(man['files'], sort_keys=True).encode()
    man['manifest_hash'] = hashlib.sha256(blob).hexdigest()
    with open(os.path.join(DATA, 'manifest.json'), 'w') as fh:
        json.dump(man, fh, indent=1)
    print('manifest_hash', man['manifest_hash'], 'files', len(man['files']))


if __name__ == '__main__':
    {'db': db, 'perp': perp, 'split': split}[sys.argv[1]]()
