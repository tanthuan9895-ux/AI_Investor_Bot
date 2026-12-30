"""Round 8, Phase A: freeze the measurement and the acceptance rules and pre-register every configuration BEFORE the
first run.   python research/r8_freeze.py"""
import registry, data
import r8_core as C

LOOK = 'VL-R8-FULL'
RULES = {
 'owner_request': 'with the market falling: is there a strategy that enters a trade every day and makes sure every day is profitable? '
                  'A very small profit is fine, but it must be a profit.',
 'translation': 'A guaranteed profit every day does not exist for any strategy that takes price risk. The request is measured as: '
                '(E0) the literal claim, 100 % of active days positive; and a realistic "daily-profit profile" = active on most days, '
                'a clear majority of days positive, positive net result after costs, AND a bounded bad day / month. '
                'A high share of winning days bought with rare large losses is explicitly not acceptable (rule D4).',
 'scope': 'paper research; 4 coins; CONSERVATIVE costs are the decision scenario. CAR = long spot + short 1x perp (market neutral), '
          'IDS / SCP = 1x perp shorts only while BTC daily close <= SMA100. A grid / range family is not registered: resting limit-order '
          'ladders cannot be modelled honestly with next-open market fills.',
 'tiers': {'D': '2019-09-11..2022-12-31 development (perp era)', 'V': '2023-01-01..2026-06-30 CONTAMINATED by earlier rounds',
           'H': '2026-07-01..2026-12-21 SPENT', 'clean_holdout': 'none; V and H are a consistency check, not clean out-of-sample'},
 'run': f'one full-history run ({LOOK}) of all configurations, perturbations and benchmarks; tier statistics are slices of that run',
 'budget': {'families': 3, 'configs': len(C.CONFIGS), 'sensitivity_perturbations': len(C.PERTURB), 'validation_looks': 1, 'N_before': 403},
 'costs': {'cons': 'spot 10 bps fee + 10.5 bps spread/slippage per side; perp 5 + 10.5 bps per side; funding as recorded; '
                   'carry pays both legs at entry, exit and every resize (72 bps of the leg notional per round trip) and is filled on '
                   'separate spot and perp prices (basis at entry / exit included)', 'stress': '1.5 x cons', 'normal': 'reported',
           'delay': '+1 h'},
 'measurement': {'day': 'UTC day, equity marked at 00:00 UTC on spot / perp closes; return = equity / previous equity - 1',
                 'active_day': 'a position was open at the mark, or something traded, or funding was received / paid, or the return is not 0',
                 'positive_day': 'active day with net return > 0 (after fees, slippage, funding)',
                 'scope_days': 'CAR: every day; IDS / SCP: days with BTC previous daily close <= SMA100',
                 'losing_streak': 'longest run of losing active days; flat or inactive days neither extend nor break it',
                 'worst_day_in_avg_win_days': '-worst day / mean positive day: how many average winning days one bad day erases',
                 'bear_2022': [str(x)[:10] for x in C.BEAR_2022], 'wilson': '95 % Wilson interval of the positive-day share (days are '
                 'autocorrelated, so the interval is optimistic)'},
 'rules_on_D': {
  'E0_every_day': 'positive-day share = 100 % (the literal request; reported, expected to be met by nothing)',
  'D1_activity': 'active on >= 50 % of the scope days (the request is daily activity; the realised share is reported)',
  'D2_pos_days': 'positive-day share >= 60 % AND Wilson 95 % lower bound >= 55 %',
  'D3_profit': 'net > 0, sum of winning days / sum of losing days >= 1.3, stationary-bootstrap P(Sharpe <= 0) < 0.05',
  'D4_tail': 'worst day >= -1.5 % of equity, worst calendar month >= -3 %, max drawdown >= -6 %, worst day <= 15 average winning days',
  'D5_streak': 'longest losing streak <= 7 active days',
  'D6_cost_delay': 'at stress costs and with +1 h delay: net > 0 and positive-day share >= 55 %',
  'D7_bear_2022': 'inside 2021-12-01..2022-12-31: net > 0 and positive-day share >= 55 %'},
 'rule_on_V_H': {'V1_validation': 'V: net > 0, positive-day share >= 55 %, worst day >= -1.5 %, max drawdown >= -6 %; '
                                  'H (2026H2, the current bear stretch): net >= 0 if there are >= 20 active days'},
 'status': {'PASS': 'D1..D7 and V1 (label: profile pass; evidence grade stated separately)',
            'FAIL': 'on D: net <= 0 or positive-day share < 50 % or day profit factor < 1.1; or on V: net <= 0',
            'INCONCLUSIVE': 'everything else'},
 'family_verdict': 'best status among the configurations of the family (PASS > INCONCLUSIVE > FAIL). The pre-declared reference '
                   f'configurations {C.REFERENCE} are always reported, whatever the best one is.',
 'evidence_grade_reported_not_required': 'deflated Sharpe with cumulative N = 403 + 28 + 12 (>= 0.95 = strong); Holm-adjusted one-sided '
                   'p of the mean daily return (Newey-West, lag 10) over the 28 configurations; Reality Check; PBO (CSCV, 6 blocks, purge 30 d). '
                   'A PASS without DSR >= 0.95 is a profile pass with modest evidence: paper-shadow trial at most.',
 'comparison': 'do nothing (0), frozen v12, and the RS-1 short book alone, measured with the same day-level statistics on the same windows',
 'sensitivity': 'R3: the reference configuration of a family is robust if >= 3 of its 4 perturbations keep net > 0 on D and a '
                'positive-day share within 5 points of the reference',
 'statistics': {'bootstrap': 'stationary, mean block 10 days, 5000 resamples, seed 7'},
 'sensitivity_perturbations': {k: v[1] for k, v in C.PERTURB.items()},
}

HYP = {
 'CAR': 'Funding carry. A delta-neutral pair (long spot, short perp) has no price exposure; its income is the funding rate, which is '
        'positive most of the time because leveraged longs pay shorts. H1: the share of days with a positive net result is far above any '
        'directional rule, but below 100 %: funding turns negative in bear phases and the spot-perp basis moves the daily mark. '
        'H2: holding the pair only while trailing funding is positive avoids paying funding in bear phases, at the price of entry / exit '
        'costs (72 bps of the leg notional per round trip at conservative costs), which may exceed the saving.',
 'IDS': 'Intraday short in the bear regime, one entry per coin per day, closed the same day. H: the negative drift of bear days is '
        'large enough to pay 31 bps of round-trip cost every day. Prior: round 4 found no daily / 4h short rule with a hit rate above '
        'random entries; a daily round trip multiplies the cost drag, so the expected result is negative.',
 'SCP': 'Small target, wide stop. H: a 0.5-1 % target is hit on most days in a bear market, which produces a very high share of winning '
        'trades. The registered question is whether the rare stop / time-out losses erase those wins (the classic trap), measured by the '
        'worst day, the worst month and the number of average winning days one bad day costs. SCP-08 drops the bear filter on purpose.',
}


def main():
    m = data.manifest()
    e = registry.prereg('rules_freeze', 'FREEZE-R8', round=8, phase='A', spec=RULES, data_manifest_hash=m['manifest_hash'],
                        prior_trials='N = 403 after rounds 1-5 (rounds 6-7 were diagnostics)')
    print(e['hash'] if e else 'already frozen')
    for cid, (fam, kw) in C.CONFIGS.items():
        registry.prereg('config', cid, round=8, family=fam, phase='B', hypothesis=HYP[fam],
                        spec={'family': fam, 'params': kw, 'simulator': 'r8_core.carry_sim' if fam == 'CAR' else 'engine.simulate (hourly decision rows)',
                              'sizing': f'{C.W_SIDE} of equity per leg in total, resize band {C.BAND}' if fam == 'CAR' else 'min(0.25, 0.10 / sigma30) of equity per coin, 1x perp short',
                              'eval_start': str(C.EVAL_START)[:10], 'eval_end_exclusive': '2026-12-22'},
                        tier='D+V+H', cost_scenario='cons (decision); normal, stress; delay +1 h')
    for pid, (fam, kw) in C.PERTURB.items():
        registry.prereg('sensitivity', pid, round=8, family=fam, phase='C', spec={'family': fam, 'params': kw})
    registry.prereg('validation_look', LOOK, round=8, phase='B', tier='D+V+H',
                    spec={'reason': 'the question is about the current bear stretch (tier H) and funding regimes differ by period; single '
                                    'full-history run of the 28 registered configurations, their 12 perturbations and the benchmarks',
                          'window': [str(C.EVAL_START)[:10], '2026-12-21']})
    print(registry.counters())


if __name__ == '__main__':
    main()
