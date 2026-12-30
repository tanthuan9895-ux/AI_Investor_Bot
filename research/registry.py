"""Append-only experiment registry with a hash chain (tamper evidence without git commits).

Every entry: {seq, ts, event: prereg|result|note, kind, id, ..., prev, hash}.
Kinds that count against the budget (pre-registrations only):
  feature_test   <= 40      config <= 60 in <= 6 families      validation_look <= 3
Counters are always computed from the file.

Round 4 (2026-12-28, selective short research) has its own budget: entries carry round=4 and are counted against
BUDGET_R4 (config <= 40 in <= 4 families, sensitivity <= 12, validation_look <= 2). The round-3 counters above ignore
them; N_cumulative counts every configuration and every sensitivity perturbation of all rounds.

Round 5 (2026-12-28, cycle-aware DCA research) works the same way with round=5 and BUDGET_R5 (config <= 30 in <= 4
families, sensitivity <= 16, validation_look <= 1: the single full-history run, see r5_freeze.py).

Round 8 (2026-12-30, daily-profit research) likewise: round=8 and BUDGET_R8 (config <= 30 in <= 4 families,
sensitivity <= 12, validation_look <= 1: the single full-history run, see r8_freeze.py).
"""
import hashlib, json, os
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, 'registry', 'trials.jsonl')
N0 = 274
BUDGET = {'feature_test': 40, 'config': 60, 'validation_look': 3, 'families': 6}
BUDGET_R4 = {'config': 40, 'families': 4, 'sensitivity': 12, 'validation_look': 2}
BUDGET_R5 = {'config': 30, 'families': 4, 'sensitivity': 16, 'validation_look': 1}
BUDGET_R8 = {'config': 30, 'families': 4, 'sensitivity': 12, 'validation_look': 1}
ROUND_BUDGET = {4: BUDGET_R4, 5: BUDGET_R5, 8: BUDGET_R8}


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


def _round_counters(allpre, rnd):
    pre = [e for e in allpre if e.get('round') == rnd]; cfg = [e for e in pre if e['kind'] == 'config']
    return {'configs': len(cfg), 'families': sorted({e['family'] for e in cfg}), 'sensitivity': sum(e['kind'] == 'sensitivity' for e in pre),
            'validation_looks': sum(e['kind'] == 'validation_look' for e in pre)}


def counters():
    es = _read()
    allpre = [e for e in es if e['event'] == 'prereg']
    pre = [e for e in allpre if e.get('round') not in ROUND_BUDGET]
    cfg = [e for e in pre if e['kind'] == 'config']
    r4 = _round_counters(allpre, 4); r5 = _round_counters(allpre, 5); r8 = _round_counters(allpre, 8)
    return {'N0': N0, 'feature_tests': sum(e['kind'] == 'feature_test' for e in pre), 'configs': len(cfg),
            'families': sorted({e['family'] for e in cfg}), 'validation_looks': sum(e['kind'] == 'validation_look' for e in pre),
            'r4': r4, 'r5': r5, 'r8': r8,
            'N_cumulative': N0 + len(cfg) + sum(r['configs'] + r['sensitivity'] for r in (r4, r5, r8)), 'entries': len(es)}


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
    if kw.get('round') in ROUND_BUDGET:
        n = kw['round']; r = c[f'r{n}']; B = ROUND_BUDGET[n]
        if kind == 'config':
            if r['configs'] + 1 > B['config']:
                raise BudgetExceeded(f'round {n} configs')
            if kw.get('family') not in r['families'] and len(r['families']) + 1 > B['families']:
                raise BudgetExceeded(f'round {n} families')
        elif kind == 'sensitivity' and r['sensitivity'] + 1 > B['sensitivity']:
            raise BudgetExceeded(f'round {n} sensitivity perturbations')
        elif kind == 'validation_look' and r['validation_looks'] + 1 > B['validation_look']:
            raise BudgetExceeded(f'round {n} validation looks')
        elif kind == 'feature_test':
            raise BudgetExceeded(f'round {n} has no feature-test budget')
        e = {'event': 'prereg', 'kind': kind, 'id': id, **kw}
        if 'spec' in kw:
            e['spec_hash'] = spec_hash(kw['spec'])
        return _append(e)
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
