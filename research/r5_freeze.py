"""Round 5, Phase A: freeze the investor setup, metrics and acceptance rules and pre-register every configuration
BEFORE the first run on real data.            python research/r5_freeze.py"""
import registry, data
import r5_core as C

LOOK = 'VL-R5-FULL'
RULES = {
 'owner_request': 'keep v12 unchanged; separately: is a long-term accumulation strategy that follows the ~4-year crypto cycle sensible? '
                  'Buy gradually, buy more when the market is deeply depressed, less or nothing when overheated, maybe take partial profit near tops.',
 'scope': 'spot only, separate pot from v12, paper research; nothing is implemented in the bot. 4 coins of the snapshot; BTC-only and '
          'BTC+ETH 50/50 are the main mixes, equal-weight 4 coins is reported for one configuration per family.',
 'investor': {'contribution': '1 unit on the 1st of every month (weekly variant: 12/52.18 units every Monday); the 380 USDT illustration is a pure rescale',
              'closed_budget': 'every strategy and the plain-DCA benchmark receive exactly the same contributions; a rule only shifts the timing. '
                               'Uninvested money waits in a reserve earning 0; buying more than 1x is paid from the reserve and capped by it. '
                               'No outside top-ups, no leverage, no shorting.',
              'start': '2018-04-01 = first pay day with a warm 200-day SMA (BTCUSDT history starts 2017-08-17); end 2026-12-21',
              'execution': 'signals from closed daily bars up to the day before; fill at the open of the pay day',
              'costs': 'CONSERVATIVE spot 10 bps fee + 10.5 bps spread/slippage = 20.5 bps per side (decision scenario); stress 30.75 bps; '
                       'no market impact (orders of a few hundred USDT)',
              'signals': 'Mayer multiple = close / SMA200; drawdown from the running all-time-high close of the data (the 2017-12 high is in the data); '
                         'months since the last halving (2016-07-09, 2020-05-11, 2024-04-20). All signals are BTC signals unless a '
                         'configuration says otherwise. The 200-week SMA is NOT used: it only becomes available in 2021-06.'},
 'benchmarks_not_counted_not_selectable': ['plain DCA: same mix and frequency, always 1x (the comparison for every rule)',
                                           'lump sum: the whole amount invested at the first open', 'cash: value = contributions'],
 'tiers': {'D': '2018-04..2022-12', 'V': '2023-01..2026-06 CONTAMINATED', 'H': '2026-07..2026-12-21 SPENT',
           'design': 'An accumulation rule cannot be validated on a short split: one cycle is ~4 years and the data hold ~2.5 cycles. All '
                     'configurations are therefore run ONCE on the full history (registered validation look ' + LOOK + '). There is no '
                     'out-of-sample evidence in this round; robustness comes from pre-fixed parameters, per-cycle tables, every start month, '
                     'leave-one-cycle-out and random-timing baselines. D / V / H are reported separately (fresh investor per tier).',
           'hindsight': 'Thresholds are public folklore (Mayer 2.4, below the 200-day average, -50 %/-60 % bear markets, top 12-18 months after a '
                        'halving), but that folklore was itself formed on the cycles in this data. Parameters are pre-fixed, not optimised here.'},
 'budget': {'families': 4, 'configs': 30, 'registered_configs': len(C.CONFIGS), 'sensitivity_perturbations': len(C.PERTURB), 'validation_looks': 1, 'N_before': 357},
 'cycles': {'epochs': {k: [str(a.date()), str(b.date())] for k, (a, b) in C.EPOCHS.items()},
            'definition': 'halving epochs rounded to month starts; a fresh investor starts at the first pay day of the epoch and is valued at its end',
            'bottoms': 'lowest BTC daily close of calendar years 2018 (from April), 2022 and 2026 (to 2026-12-21)'},
 'metrics': ['IRR (annualised money-weighted return on the dated contributions, reserve counted at face value)', 'final value per unit contributed',
             'max drawdown of the time-weighted value index of the whole pot (coins + reserve)', 'lowest value / contributions ratio and largest shortfall',
             'share of days and longest stretch with value below contributions', 'worst rolling 365-day modified-Dietz return',
             'per-epoch, per-tier and per-start-month versions of the above'],
 'acceptance_vs_plain_DCA_all_required': {
  'A1_return': 'continuous investor from 2018-04: IRR at least 1.0 point per year above plain DCA and final value above plain DCA',
  'A2_risk': 'continuous investor: lowest value/contributions ratio OR max drawdown better than plain DCA by at least 3 points, and neither worse by more than 3 points',
  'A3_every_cycle': 'fresh investor in each of the 3 epochs: final value >= 0.99 x plain DCA in every epoch and above plain DCA in at least 2; '
                    'lowest value/contributions ratio not worse than plain DCA by more than 3 points in any epoch',
  'R1_start_months': 'all start months 2018-04..2025-12, held to the end of the data: IRR above plain DCA in >= 70 % of start months; all '
                     '48-month windows: final value above plain DCA in >= 65 % of windows and the 10th percentile of final value / plain final value >= 0.95',
  'R2_neighbours': 'at least 3 of the 4 registered perturbations of the family keep IRR above plain DCA, and a majority of the family configurations have IRR above their plain DCA',
  'R3_cost_execution': 'IRR above plain DCA at stress costs and with the pay day moved to the 15th',
  'R4_random_timing': 'final value above the 95th percentile of 500 random permutations of its own action schedule (same actions, random months; seeds 5000 + i) '
                      'and at or above the 90th percentile of all circular shifts of the schedule (shift >= 3 decisions)',
  'R5_concentration': 'replacing any single decision date by a plain 1x purchase keeps IRR above plain DCA (the minimum over all dates is reported)'},
 'status': {'PASS': 'all of A1-A3 and R1-R5 (label: rule pass on ~2.5 cycles; never statistical proof)',
            'FAIL': 'continuous-investor IRR <= plain DCA, or IRR above plain DCA in fewer than 50 % of start months, or final value below plain DCA in >= 2 of the 3 epochs',
            'INCONCLUSIVE': 'everything else',
            'family': 'PASS if at least one configuration passes and fewer than half of the family fail; FAIL if no configuration passes and at least half fail; else INCONCLUSIVE'},
 'leave_one_cycle_out': 'for every family and every epoch: the configuration with the highest summed IRR excess over plain DCA in the other two epochs '
                        '(BTC and BTC+ETH configurations only) is scored in the left-out epoch; reported, and a family whose left-out excess is negative in >= 2 of 3 epochs cannot PASS',
 'evidence_grade_reported_not_required': 'paired stationary bootstrap (mean block 10 days, 5000 resamples, seed 7) of the daily time-weighted returns versus plain DCA; '
                                         'deflated Sharpe of the daily excess return with N = 357 + configurations + perturbations of this round; '
                                         'sign-test floor: with 3 epochs the smallest possible one-sided p-value is 0.125',
 'information_only': 'correlation of monthly returns with v12 (v12 is not changed and shares no cash with this pot)',
 'sensitivity_perturbations': {k: v['params'] for k, v in C.PERTURB.items()},
}

HYP = {
 'MM': 'Price far above its 200-day average has historically been followed by poor multi-year returns and price below it by good ones (cycle '
       'mean reversion). Shifting purchases from high-Mayer months to low-Mayer months should lower the average cost.',
 'DD': 'Crypto bear markets have cut BTC by 70-85 % from the high. Buying more the deeper the drawdown from the all-time high concentrates '
       'purchases in the bear market; buying less near the high avoids the most expensive coins.',
 'HAL': 'Pure calendar: the 2013 and 2017 tops came 12-17 months after a halving and the lows about a year later. Pause in months 12-24, '
        'buy heavily in months 24-48. Needs no price data, but rests on two cycles known before 2018 and repeats only if the cycle does.',
 'CMB': 'Mayer and drawdown zones combined, plus partial profit-taking when overheated (Mayer > 2.4) with redeployment of the proceeds in the '
        'cheap zones. Tests whether selling near tops adds anything beyond changing the size of purchases.',
}


def main():
    m = data.manifest()
    e = registry.prereg('rules_freeze', 'FREEZE-R5', round=5, phase='A', spec=RULES, data_manifest_hash=m['manifest_hash'],
                        prior_trials='N = 357 after rounds 1-4')
    print(e['hash'] if e else 'already frozen')
    for cid, c in C.CONFIGS.items():
        registry.prereg('config', cid, round=5, family=c['family'], phase='B', hypothesis=HYP[c['family']],
                        spec={k: c[k] for k in ('family', 'rule', 'params', 'mix', 'freq', 'own_signal', 'text')}, tier='D+V+H (full history)',
                        cost_scenario='cons (decision); stress; pay day 15')
    for pid, c in C.PERTURB.items():
        registry.prereg('sensitivity', pid, round=5, family=c['family'], phase='C', spec={'rule': c['rule'], 'params': c['params'], 'mix': 'BTC', 'freq': 'M'})
    registry.prereg('validation_look', LOOK, round=5, phase='B',
                    spec={'reason': 'accumulation rules need the full history; single full-history run of the 30 registered configurations, '
                                    'their 16 perturbations and the benchmarks', 'window': [str(C.START.date()), '2026-12-21']}, tier='D+V+H')
    print(registry.counters())


if __name__ == '__main__':
    main()
