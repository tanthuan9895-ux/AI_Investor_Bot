"""Round 5: decomposition of the registered R4 circular-shift baseline (no new trial: the same 100 shifted schedules that
r5_run.py already scored, listed one by one). Shows how the result depends on WHEN the calendar actions happen.
python research/r5_shift.py            # writes results/r5/shift.json"""
import json, os
import numpy as np
import r5_core as C
from r5_freeze import LOOK

RES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'results', 'r5')


def shifted(P, cfg, k):
    """Final value when every action is taken k decisions later (k < 0: earlier); the schedule wraps around."""
    dec = C.decision_index(P['days'], cfg['freq'], C.START, C.END); order = np.roll(np.arange(len(dec)), k); a2 = {}
    for s, (m, q, sl) in C.config_actions(P, cfg).items():
        m2, q2, s2 = m.copy(), q.copy(), sl.copy(); m2[dec], q2[dec], s2[dec] = m[dec][order], q[dec][order], sl[dec][order]; a2[s] = (m2, q2, s2)
    return C.simulate(P, cfg, actions=a2)


def main():
    P = C.load(LOOK); out = {}
    for cid in ('HAL-01', 'HAL-05', 'HAL-06', 'DD-03'):
        cfg = C.CONFIGS[cid]; p = C.simulate(P, C.plain(cfg)); n = p['n_dec']; irr_p = C.xirr(p['CF'], p['V'][-1]); rows = {}
        for k in list(range(3, n - 2)):
            s = shifted(P, cfg, k); lab = k if k <= n // 2 else k - n
            rows[lab] = {'fv_ratio': round(float(s['V'][-1] / p['V'][-1]), 4), 'excess_irr': round(100 * (C.xirr(s['CF'], s['V'][-1]) - irr_p), 2)}
        fv = np.array([v['fv_ratio'] for v in rows.values()])
        out[cid] = {'n_shifts': len(rows), 'share_below_plain_pct': round(100 * float((fv < 1).mean()), 1), 'min': float(fv.min()), 'median': float(np.median(fv)), 'max': float(fv.max()),
                    'by_shift_months': {str(k): rows[k] for k in sorted(rows) if abs(k) <= 24}}
        print(cid, {k: out[cid][k] for k in ('n_shifts', 'share_below_plain_pct', 'min', 'median', 'max')}, {k: rows[k]['fv_ratio'] for k in (-12, -9, -6, -3, 3, 6, 9, 12, 18, 24, -18, -24)})
    json.dump(out, open(os.path.join(RES, 'shift.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
