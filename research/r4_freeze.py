"""Round 4, Phase A: freeze the acceptance rules and pre-register every configuration BEFORE the first run.
python research/r4_freeze.py"""
import registry, data
import r4_strategies as S

EVAL_START = '2019-09-10'            # first full day after BTC perp funding history starts; SOL perp from 2020-09
EPISODES = {'covid_2020': ('2020-02-15', '2020-05-01'), 'mid_2021': ('2021-05-10', '2021-08-01'), 'bear_2022': ('2021-12-01', '2023-01-01')}

RULES = {
 'owner_request': 'few trades, entries that (almost) always win, 3-4 short trades a month is fine; market currently bearish',
 'translation': '"sure to win" does not exist. Operationalised as a high hit rate WITH bounded losses and a positive expectancy '
                'after costs. A high win rate bought with rare large losses is explicitly not acceptable.',
 'scope': 'short book only (1x isolated USD-M perp, funding and liquidation modelled), 4 coins, decisions on closed 1d or 4h bars, '
          'fill at the next 1h open, shorts only while BTC daily close <= SMA100 (bear regime). Paper research; nothing is implemented.',
 'tiers': {'D': f'{EVAL_START}..2022-12-31 development (perp era of tier D)', 'V': '2023-01-01..2026-06-30 CONTAMINATED',
           'H': '2026-07-01..2026-12-21 SPENT', 'clean_holdout': 'none; clean forward data starts after 2026-12-21'},
 'budget': {'families': 4, 'configs': 40, 'registered_configs': len(S.CONFIGS), 'sensitivity_perturbations': 12, 'validation_looks': 2,
            'validation_runs': 1, 'N_before': 308},
 'decision_scenario': 'cons (perp 5 bps fee + 10.5 bps spread/slippage per side + sqrt impact); stress = 1.5 x cons; normal reported',
 'measurement': {'trade': 'one closed short; pnl = realised pnl incl. fees, impact and funding, as a fraction of account equity at entry',
                 'win': 'pnl > 0', 'window': 'trades are assigned to a tier / episode by entry time',
                 'bear_month': 'days with BTC close <= SMA100 inside the window / 30.4375',
                 'consecutive_losses': 'trades of all coins ordered by exit time (ties by entry time)',
                 'max_dd': 'stand-alone short-book account, daily marks at 00:00 UTC, inside the window',
                 'episodes': EPISODES, 'wilson': '95 % Wilson score interval on the win rate'},
 'profile_rules_D_all_required': {
  'P1_sample': 'trades >= 30 (fewer: NEEDS MORE DATA at best)',
  'P2_win_rate': 'win rate >= 60 % AND Wilson 95 % lower bound >= 50 % (distinguishable from a coin flip)',
  'P3_profit': 'profit factor >= 1.5 and expectancy per trade > 0',
  'P4_payoff': 'average loss <= 1.5 x average win; worst single trade >= -2.5 % of equity; no liquidation',
  'P5_streak': 'max consecutive losses <= 3',
  'P6_drawdown': 'stand-alone short-book max drawdown >= -6 % of equity',
  'P7_episodes': 'net pnl > 0 in every D bear episode that has >= 1 trade, and >= 2 of the 3 episodes have trades',
  'P8_frequency': 'trades per bear month (4 coins together) <= 6; target 3-4, the realised figure is reported against it'},
 'robustness_rules_D_all_required': {
  'R1_random': 'sum of trade pnl above the 95th percentile of 300 random-entry twins drawn inside the same regime/state mask '
               '(same entries per coin, same stop rule, target, time exit, sizing, costs); win-rate percentile reported',
  'R2_cost_delay': 'at stress costs, with +1 h delay and with one extra decision bar of delay (+24 h for 1d rules, +4 h for 4h rules): '
                   'net > 0, PF >= 1.2 and win rate >= 55 %',
  'R3_neighbours': '>= 5 of the 6 registered sensitivity perturbations keep net > 0 and PF >= 1.2; majority of the family grid net positive',
  'R4_concentration': 'no single trade > 25 % of net pnl; no single coin > 60 % of net pnl; pnl > 0 on >= 3 coins (>= 2 if only 3 traded)',
  'R5_addon': 'in one account with v12 (shared cash, v12 first): Sharpe difference vs v12 > 0 either as add-on (v12 + candidate) or as '
              'replacement of RS-1 (v12 long book + candidate), with max drawdown not worse than v12 by more than 2 points'},
 'evidence_grade_reported_not_required': 'deflated Sharpe with cumulative N (>= 0.95 = strong), PBO by CSCV over the round and per family '
                                         '(< 0.2 = strong), add-on paired stationary bootstrap P(no gain) < 0.05, trade-level t >= 3. '
                                         'A PASS without these is a PROFILE PASS with modest evidence: paper trial only.',
 'shortlist_rule': 'family-best = highest Wilson lower bound of the D win rate among the family configurations that meet P1, P3, P4 and P5 '
                   '(tie: higher PF). A family-best is eligible for the validation look if it also meets R1 and R2. At most 2 '
                   'configurations, at most one per family; if more than 2 are eligible, the 2 with the highest trade-level t. If fewer than '
                   '2 are eligible, the remaining slot(s) go to the family-best configurations with the highest Wilson lower bound '
                   '(families without any configuration meeting P1/P3/P4/P5 use all their configurations with >= 20 trades and net > 0); '
                   'such a configuration can end at most INCONCLUSIVE. The shortlist is frozen (registry note) before tiers V/H are opened.',
 'validation_rules_one_run': {'V': 'trades >= 10, net pnl > 0, win rate >= 55 %, PF >= 1.3, worst trade >= -2.5 % of equity, '
                                   'max consecutive losses <= 4',
                              'H': 'if >= 3 trades: net pnl >= 0; with fewer than 3 trades H carries no information (does not block, is flagged)',
                              'reference': 'RS-1 short book (already known on V and H) is recomputed in the same run for comparison'},
 'status': {'PASS': 'all profile rules + all robustness rules + validation rules (label: profile pass; evidence grade stated separately)',
            'FAIL': 'on D: win rate < 50 % or PF < 1.2 or net <= 0 (does not have the requested profile); or on V: net <= 0',
            'NEEDS MORE DATA': 'not FAIL, P2-P5 met, but fewer than 30 trades on D',
            'INCONCLUSIVE': 'everything else'},
 'better_than_RS1': 'win rate at least 10 points higher AND PF >= RS-1 PF AND replacement Sharpe difference vs v12 >= 0, on D and again on V',
 'statistics': {'bootstrap': 'stationary, mean block 10 days, 5000 resamples, seed 7', 'random_baseline': '300 reps, seeds 4000 + i',
                'pbo': 'CSCV, 6 blocks, purge 30 days', 'dsr': 'N = 308 + registered configurations + sensitivity perturbations of this round; '
                'trial-Sharpe variance of this round, sensitivity with the round-2 threshold SR0 = 2.03'},
 'sensitivity_perturbations': S.PERTURB,
}

HYP = {
 'RSF': 'Refinement of RS-1 aimed at the hit rate. RS-1 wins 49 % of the time with a 2R target. H1: a confluence filter (BTC also below '
        'SMA200; rejection candle = close in the lowest third of the day range; above-average volume; 4h trend confirmation; steep SMA50 '
        'slope; calm volatility) removes failed-rally signals that are only noise. H2: a 1R target converts the same edge into a higher hit '
        'rate with smaller wins. Score variants require >= 2 or >= 3 of the six filters. Funding filters are NOT repeated (tested in round 2).',
 'EXH': 'Exhaustion of a counter-trend rally. In a bear regime, a coin below its own SMA100 that becomes short-term overbought (RSI(3) >= 85, '
        'close above the upper Bollinger band, or three higher closes gaining >= 2 ATR) tends to give the rally back. Entry at the peak of '
        'the rally instead of after the break of the prior low (RS-1), with a volatility stop and a near target. Not tested in rounds 1-3.',
 'TRL': 'Long-hold trend shorts (the owner asked about holding shorts for longer): RS-1 entry or a 20-day breakdown, no target, chandelier '
        'trailing stop, up to 45 days. Expected to have a LOW hit rate and large winners; registered to answer the question honestly. '
        'Differs from round-2 S3 (breakdown with SMA20 exit) by the entry gate and the trailing exit.',
 'M4H': 'Multi-timeframe timing: the daily chart defines the state (bear regime, coin below a falling SMA50), a 4h failed rally gives the '
        'entry with a tight 2-day structural stop. H: a tighter stop relative to the daily move raises the payoff or, with a 1R target, the hit '
        'rate. Risk: costs (31 bps round trip) weigh more on tight stops. 4h short timing was not tested in rounds 1-3.',
}


def main():
    m = data.manifest()
    e = registry.prereg('rules_freeze', 'FREEZE-R4', round=4, phase='A', spec=RULES, data_manifest_hash=m['manifest_hash'],
                        prior_trials='N = 308 after rounds 1-3 (274 + 34)')
    print(e['hash'] if e else 'already frozen')
    for cid, (fam, kw) in S.CONFIGS.items():
        registry.prereg('config', cid, round=4, family=fam, phase='B', hypothesis=HYP[fam],
                        spec={'family': fam, 'params': kw, 'timeframe': S.TF[fam], 'sizing': 'min(0.25, 0.10 / sigma30) of equity, 1x perp short',
                              'builder': f'r4_strategies.{S.FAMILIES[fam].__name__}', 'eval_start': EVAL_START, 'eval_end_exclusive': '2023-01-01'},
                        tier='D', cost_scenario='cons (decision); normal, stress; delay +1 h and +24 h (+4 h for 4h rules)')
    print(registry.counters())


if __name__ == '__main__':
    main()
