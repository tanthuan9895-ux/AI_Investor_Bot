"""Phase 5 / owner decisions: freeze rules, cost model and statistics in the registry BEFORE the first research run."""
import registry, data

RULES = {
 'tiers': {'D': 'first bar..2022-12-31 (all exploration)', 'V': '2023-01-01..2026-06-30 CONTAMINATED, replication of frozen specs only',
           'H': '2026-07-01..2026-12-21 SPENT, own line, never used to select', 'F': 'forward bars, never loaded by research code',
           'HOLDOUT_START_in_app': '2026-07-01 unchanged'},
 'budget': {'N0': 274, 'feature_tests': 40, 'configs': 60, 'families': 6, 'validation_looks': 3},
 'goal': 'candidate runs ALONGSIDE v12 (F1b-01 long + RS-1 short); benchmark pair = v12 alone vs v12 + candidate in one account '
         '(shared cash, v12 has priority, no leverage); plus candidate stand-alone vs random-entry baseline',
 'development_rules_cons_costs_all_required': [
  '1. net PnL > 0; Sharpe CI reported; stand-alone t >= 3.0 (daily returns) OR, as add-on, paired stationary bootstrap of the Sharpe '
  'difference (v12+candidate) - (v12) with P(no gain) < 0.05 after Holm adjustment across the family-best configurations',
  '2. sample: >= 100 trades, or >= 30 independent episodes over >= 4 calendar years for low-turnover rules',
  '3. above the 95th percentile of the random-entry baseline (300 repetitions, matched number of entries per coin and direction, '
  'matched holding times, same sizing, stops, costs)',
  '4. registered grid neighbours also profitable (plateau); PBO < 0.2 (CSCV, 6 blocks, purge+embargo 30 d daily rules / 5 d 4h rules)',
  '5. majority of calendar years positive; positive on >= 3 of 4 coins unless a restriction was registered in advance with a reason',
  '6. still net positive at 1.5 x CONSERVATIVE costs (scenario stress) and with one extra bar of execution delay '
  '(1d rules: +1 h, mirroring live latency, and +24 h; 4h rules: +4 h)',
  '7. no single trade or calendar month contributes more than 25 % of net PnL (log-return share for months)'],
 'validation_rules_one_look': 'V and H in the same run: net > 0 at CONSERVATIVE on both lines (same sign of edge), Sharpe >= half the D '
                              'Sharpe, short book (if any) positive on its own',
 'status': {'PASS': 'all D rules + validation', 'FAIL': 'net <= 0 on D at CONSERVATIVE, or fails validation on sign',
            'INCONCLUSIVE': 'positive but misses a statistical rule', 'NEEDS MORE DATA': 'sample rule not met'},
 'shortlist_rule': 'at most 3 configurations, at most one per family (the family-best = highest stand-alone CONSERVATIVE Sharpe on D among '
                   'configurations meeting rule 2). A family-best is eligible for the single validation look if net > 0, add-on Sharpe '
                   'difference > 0, and rules 2, 3 and 6 hold. If more than 3 are eligible, the 3 with the lowest add-on P(no gain). '
                   'A configuration that missed any D rule can end at most INCONCLUSIVE whatever validation shows.',
 'benchmarks': ['cash', 'equal-weight buy and hold (daily rebalanced, zero cost)', 'v12 recomputed in the research engine'],
 'costs': {'primary': 'cons: spot 10 bps fee + 10.5 bps spread/slippage = 20.5 bps per side; perp 5 + 10.5 = 15.5 bps',
           'grid': {'zero': 'diagnostic', 'normal': 'spot 13 / perp 8 bps', 'cons': '20.5 / 15.5', 'stress': '1.5 x cons = 30.75 / 23.25'},
           'fee_tier': 'standard spot 0.10 % taker, NO BNB discount (unconfirmed)', 'impact': 'k*sigma_1h*sqrt(notional/avg 1h quote volume), '
           'charged above the slippage allowance; paper equity 10,000 USDT', 'funding': 'perp shorts only; +units*rate*mark for entry < t <= exit; '
           'mark = event mark, else mark-price kline open, else perp open, else spot close', 'liquidation': '1x short at entry*1.95, margin lost'},
 'execution': 'decide at bar close, fill at next 1h open at/after the bar close; stops intrabar on 1h bars, stop before target, gaps at open; '
              'shorts priced on perp 1h klines; timeframes 4h and 1d only',
 'statistics': {'bootstrap': 'stationary, mean block 10 days, 5000 resamples, seed 7', 'dsr': 'N = 274 + configs of this program; variance of '
                'trial Sharpes from this program\'s configurations; sensitivity with SR0 of round 2', 'reality_check': 'White RC on mean daily '
                'returns over all configurations of the program vs cash and (add-on form) vs v12', 'feature_tests': 'covariance of a per-coin '
                'standardised causal feature with the coin-demeaned forward log return (next open to open h bars later), averaged across coins per '
                'bar; Newey-West t (lag = 1.5 h); two-sided p; Benjamini-Hochberg 10 % over all registered tests; stability = same sign in a majority '
                'of calendar years and of coins', 'pbo': 'CSCV, 6 contiguous blocks, 20 splits', 'random_baseline': '300 reps, seeds 1000+i'},
 'tamper_evidence': 'the parent session owns git, so pre-registration is a hash-chained append-only file (registry/trials.jsonl) instead of a '
                    'commit; every entry carries the hash of the previous one',
}

if __name__ == '__main__':
    m = data.manifest()
    e = registry.prereg('rules_freeze', 'FREEZE-1', phase=5, spec=RULES, data_manifest_hash=m['manifest_hash'],
                        prior_trials='N0 = 274: docs/research/prior_research/round1/registry.md (151), round2/registry.md (113), '
                                     'in-app PULLBACK v1-v10 (10)')
    print(e['hash'] if e else 'already frozen'); print(registry.counters())
