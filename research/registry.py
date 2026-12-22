"""Append-only experiment registry with a hash chain (tamper evidence without git commits).

Every entry: {seq, ts, event: prereg|result|note, kind, id, ..., prev, hash}.
Kinds that count against the budget (pre-registrations only):
  feature_test   <= 40      config <= 60 in <= 6 families      validation_look <= 3
Counters are always computed from the file.
"""
import hashlib, json, os
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, 'registry', 'trials.jsonl')
N0 = 274
BUDGET = {'feature_test': 40, 'config': 60, 'validation_look': 3, 'families': 6}


class BudgetExceeded(RuntimeError):
    pass


def _read():
    if not os.path.exists(PATH):
        return []
    with open(PATH) as f:
        return [json.loads(x) for x in f if x.strip()]


def verify_chain():
    prev = '0' * 64
    for e in _read():
        body = {k: v for k, v in e.items() if k != 'hash'}
        assert body['prev'] == prev, f"chain broken at seq {e['seq']}"
        h = hashlib.sha256(json.dumps(body, sort_keys=True, default=str).encode()).hexdigest()
        assert h == e['hash'], f"hash mismatch at seq {e['seq']}"
        prev = h
    return True


def counters():
    es = _read()
    pre = [e for e in es if e['event'] == 'prereg']
    cfg = [e for e in pre if e['kind'] == 'config']
    return {'N0': N0, 'feature_tests': sum(e['kind'] == 'feature_test' for e in pre), 'configs': len(cfg),
            'families': sorted({e['family'] for e in cfg}), 'validation_looks': sum(e['kind'] == 'validation_look' for e in pre),
            'N_cumulative': N0 + len(cfg), 'entries': len(es)}


def _append(e):
    es = _read()
    e['seq'] = len(es) + 1
    e['ts'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
    e['prev'] = es[-1]['hash'] if es else '0' * 64
    e['hash'] = hashlib.sha256(json.dumps(e, sort_keys=True, default=str).encode()).hexdigest()
    os.makedirs(os.path.dirname(PATH), exist_ok=True)
    with open(PATH, 'a') as f:
        f.write(json.dumps(e, sort_keys=True, default=str) + '\n')
    return e


def spec_hash(spec):
    return hashlib.sha256(json.dumps(spec, sort_keys=True, default=str).encode()).hexdigest()[:16]


def prereg(kind, id, **kw):
    es = _read()
    if any(e['event'] == 'prereg' and e['id'] == id for e in es):
        return None                       # already registered: idempotent, never counted twice
    c = counters()
    if kind == 'feature_test' and c['feature_tests'] + 1 > BUDGET['feature_test']:
        raise BudgetExceeded('feature tests')
    if kind == 'config':
        if c['configs'] + 1 > BUDGET['config']:
            raise BudgetExceeded('configs')
        if kw.get('family') not in c['families'] and len(c['families']) + 1 > BUDGET['families']:
            raise BudgetExceeded('families')
    if kind == 'validation_look' and c['validation_looks'] + 1 > BUDGET['validation_look']:
        raise BudgetExceeded('validation looks')
    e = {'event': 'prereg', 'kind': kind, 'id': id, **kw}
    if 'spec' in kw:
        e['spec_hash'] = spec_hash(kw['spec'])
    return _append(e)


def is_registered(id, kind=None):
    return any(e['event'] == 'prereg' and e['id'] == id and (kind is None or e['kind'] == kind) for e in _read())


def result(id, **kw):
    assert is_registered(id), f'{id} was not pre-registered'
    return _append({'event': 'result', 'id': id, **kw})


def note(text, **kw):
    return _append({'event': 'note', 'id': kw.pop('id', 'note'), 'text': text, **kw})


def entries(kind=None, event=None):
    return [e for e in _read() if (kind is None or e.get('kind') == kind) and (event is None or e['event'] == event)]


def results_by_id():
    out = {}
    for e in _read():
        if e['event'] == 'result':
            out.setdefault(e['id'], []).append(e)
    return out
