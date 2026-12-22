"""Tier-guarded loader for the frozen snapshot. Development code can only open tier D.

Data(upto='D')                         -> D files only
Data(upto='H', look_id='VL-...')       -> D+V+H, only if look_id is a pre-registered validation_look (or engine_check)
Data(upto='D', end=Timestamp)          -> additionally truncated (used by the truncation-invariance test)
Tier F (after the snapshot end) does not exist in the snapshot and is never loaded.
"""
import json, os
import numpy as np
import pandas as pd
import registry

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'research_data')
SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']
TS = lambda s: pd.Timestamp(s, tz='UTC')
D_END, V_END, H_END = TS('2023-01-01'), TS('2026-07-01'), TS('2026-12-22')     # exclusive ends
TF_H = {'1h': 1, '4h': 4, '1d': 24}


def manifest():
    with open(os.path.join(DATA, 'manifest.json')) as f:
        return json.load(f)


class Data:
    def __init__(self, upto='D', look_id=None, end=None):
        assert upto in ('D', 'V', 'H')
        if upto != 'D':
            ok = look_id and (registry.is_registered(look_id, 'validation_look') or registry.is_registered(look_id, 'engine_check'))
            if not ok:
                raise PermissionError('tiers V/H can only be opened with a pre-registered validation_look / engine_check id')
        self.tiers = ['D', 'V', 'H'][:['D', 'V', 'H'].index(upto) + 1]
        self.end = min(end, {'D': D_END, 'V': V_END, 'H': H_END}[upto]) if end is not None else {'D': D_END, 'V': V_END, 'H': H_END}[upto]
        self.manifest_hash = manifest()['manifest_hash']
        self._cache = {}

    def _read(self, name, tcol='open_time'):
        if name in self._cache:
            return self._cache[name]
        parts = []
        for t in self.tiers:
            d = pd.read_csv(os.path.join(DATA, t, name))
            if len(d):
                parts.append(d)
        d = pd.concat(parts, ignore_index=True)
        d[tcol] = pd.to_datetime(d[tcol], utc=True, format='ISO8601')
        if 'close_time' in d:
            d['close_time'] = pd.to_datetime(d['close_time'], utc=True, format='ISO8601')
        self._cache[name] = d
        return d

    def bars(self, kind, sym, tf):
        """kind in spot|perp|mark. Index = open_time. Only bars whose nominal close <= self.end. Adds bar_complete, gap_before."""
        d = self._read(f'{kind}_{sym}_{tf}.csv').set_index('open_time').sort_index()
        d = d[~d.index.duplicated()]
        L = pd.Timedelta(hours=TF_H[tf])
        d = d[d.index + L <= self.end].copy()
        d['bar_complete'] = (d['close_time'] - d.index) >= (L - pd.Timedelta(seconds=1))
        d['gap_before'] = pd.Series(d.index, index=d.index).diff() != L
        if len(d):
            d.iloc[0, d.columns.get_loc('gap_before')] = False
        return d

    def funding(self, sym):
        f = self._read(f'funding_{sym}.csv', 'funding_time').sort_values('funding_time').drop_duplicates('funding_time')
        return f[f.funding_time <= self.end].reset_index(drop=True)

    def panel(self, kind, tf, col, syms=SYMS):
        """[bar open_time, sym] DataFrame of one column on a regular grid (NaN where a bar is missing)."""
        key = ('panel', kind, tf, col)
        if key not in self._cache:
            ser = {s: self.bars(kind, s, tf)[col] for s in syms}
            df = pd.DataFrame(ser)
            if len(df):
                df = df.reindex(pd.date_range(df.index.min(), df.index.max(), freq=f'{TF_H[tf]}h'))
            self._cache[key] = df
        return self._cache[key]
