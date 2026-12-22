# Research Limitations (Phase 0)

Audit date 2026-12-22. This file states what the coming research program **cannot** establish with the data
and history that exist, so results are read correctly. Evidence for each point is in the other Phase 0 files.

## 1. There is no untouched historical data

The owner's brief proposes Development 2017-2022, Validation 2023-2026 and a separate holdout. That design
is no longer available. What has already been looked at:

| Period | Who looked | How much |
|---|---|---|
| 2017-08 .. 2023-12, all timeframes | Research round 1 selection: 10 families, 151 configurations (daily trend, Donchian 1d/4h, rotation, 1h/4h mean reversion, 4h/1d squeeze, funding rules, carry) | heavy |
| 2024-01 .. 2026-06 | Round 1 validation: 5 looks (daily SMA50, rotation, Donchian 1d, squeeze 4h, carry). Also an unintended look at funding by year, disclosed in the registry | 5 logged looks |
| 2021-07 .. 2026-06, 1h | In-app PULLBACK v1-v10 backtests and edge study | heavy, one family |
| 2026-07-01 .. 2026-12-21 (**the sealed holdout**) | F1b-01: the single permitted look, **spent**. Then round 2 validation ran through 2026-12-21 for 5 systems. In-app v1/v2 backtests on 2026-02..2026-12-20 are reported in `SHORT_PERP_SIMULATION.md` | spent |
| 2017-08 .. 2022-12 | Round 2 development: 113 configurations of regime detectors, long and short modules | heavy |
| 2023-01 .. 2026-12-21 | Round 2 validation: 5 looks, plus post-validation diagnostics over the full perp era for the frozen configs | 5 logged looks |

Sources: `prior_research/round1/registry.md`, `prior_research/round2/registry.md`,
`docs/reports/LEARNING_REVIEW_AND_PROTOCOL_V2.md`, `docs/reports/SHORT_PERP_SIMULATION.md`.

Consequences:
- Every calendar period up to 2026-12-21 has been used for selection or for a validation look by at least
  one study. For **daily** strategies nothing is clean.
- For **intraday** families that were never tested (anything on 1h/4h other than the PULLBACK engine, 4h
  Donchian, 4h squeeze and 1h/4h Bollinger mean reversion), 2024-01..2026-12 has been seen only indirectly.
  It is less contaminated, not clean: the researcher knows that 2024 rose, that 2025-2026 fell (BTC -6 % in
  2025 and -49 % in 2026 to date; ETH -11 % and -50 %), and that trend longs did poorly there.
- The post-2026-07-01 holdout cannot be "re-sealed". It stays labelled SPENT.
- **The only clean out-of-sample evidence available from now on is forward data**: bars that do not exist
  yet, evaluated against specifications frozen before those bars arrive.

## 2. The multiple-testing burden is already large

- Logged research trials: **264** (151 + 113).
- In-app PULLBACK configurations: **10** (v1-v10 in `strategy_configs`). The experiment rows that counted
  them are wiped.
- Unlogged looks (ad hoc backtests during development, the wiped tables) cannot be counted. The honest
  cumulative count is "at least 274".
- With 274 independent null strategies the expected best z-score is about 2.9, and a Bonferroni one-sided
  5 % test needs z of about 3.6 (computed with the normal quantile). Over 9.3 years that is an annualised
  Sharpe of roughly 1.2 on independent daily returns, before any further trials. Trials are correlated, so
  this is conservative, but it shows the scale.
- By the round-2 registry's own calculation the deflated Sharpe ratio of the live strategy is 0.10-0.17 on
  the full period. Nothing found so far clears the bar; new candidates start behind that line.

## 3. Sample size and independence

- 3,414 daily bars for BTC and ETH, 3,333 for BNB, 2,324 for SOL. One common four-coin panel of 2,324 days.
- The four coins are one bet most of the time: average pairwise daily correlation 0.65, effective number of
  independent assets about 1.4.
- Market history contains roughly two to three full bull/bear cycles (2017-18, 2020-22, 2023-26). A "regime"
  conclusion rests on two or three examples.
- Perps exist from 2019-09 (BTC) to 2020-09 (SOL). Any short study has one full bear market (2022) in
  development and one in validation (2025-26). The 2018 bear can only be a spot-price hypothetical.
- Low-turnover strategies produce few trades: the RS-1 short book has 73 trades in 7.3 years.

## 4. Forward validation is slow

For a strategy whose true annualised Sharpe is 1.0, the expected t-statistic after T years is about sqrt(T).
A one-sided 5 % test needs about 2.7 years; t = 2 needs 4 years. At Sharpe 1.5: 1.2 and 1.8 years.
At Sharpe 0.5: more than 10 years. A few months of paper trading can falsify a strategy that behaves far
outside its backtest distribution; it cannot confirm an edge. Final statuses of PASS on forward evidence
alone should not be expected within 2027.

## 5. Costs are assumed, not measured, for almost all of history

- Order books: 29 hours. No historical spread, depth or slippage.
- Fees: unconfirmed third-party figures, flat over time, undefined before 2020 in the app.
- CONSERVATIVE had two definitions (17 vs 20.5 bps per side spot).
- No maker-fill model; no latency model. Strategies that need passive fills or sub-hour reaction cannot be
  validated.
- At 10 bps taker per side, a spot round trip costs at least 20 bps before spread. The median absolute
  close-to-close move is 25 bps for BTC at 1h (20 bps since 2023), 50 bps at 4h and 147 bps at 1d; ETH 34 /
  69 / 204; SOL 50 / 103 / 287; BNB 33 / 68 / 178 (computed from the candles). A 1h rule has to predict a
  move about as large as its own round-trip cost. The PULLBACK and mean-reversion results (all negative
  after costs) are consistent with that.

## 6. Shorts are hypothetical

Paper only, 1x USD-M perp simulation. Historical perp prices are not in the database (1d perp klines exist
only in the scratchpad; no 1h/4h perp klines). Basis is not modelled in the app. Funding marks are spot
prices before 2023-10-31. Extreme funding (SOL -2 % per 2 hours in November 2022) and basis (-17 % for SOL)
show that spot-priced short backtests can be badly wrong exactly when shorts look best. No liquidation model
in the app. Short results must be reported separately from long results and labelled hypothetical.

## 7. Data scope limits what can be discovered

- Only OHLCV at 1h/4h/1d, funding, and 29 hours of books. No open interest, liquidations, taker flow,
  on-chain or macro data. Order-book features are excluded from historical research by the brief's own rule.
- Four coins chosen with hindsight (survivorship). No delisted or failed assets. Results will not generalise
  to "crypto" and are upward-biased for long rules.
- Backfilled data, not point-in-time. Exchange outages (129 missing 1h bars for BTC) and 113 partial bars.
- Early-history liquidity was far lower; flat costs flatter 2017-2020 results.

## 8. Infrastructure limits

- The app cannot backtest its own live strategy, cannot run portfolio backtests, and its stored indicators
  are not reproducible.
- The experiment ledger was wiped; the surviving trial record is markdown plus a backup dump.
- Prior research code and results live in a scratch directory that can be deleted at any time. The
  registries, code and frozen specs were copied to `docs/research/prior_research/` in this audit; the 41 MB
  of per-run result files were not.
- Pre-registration so far is a markdown file edited by the same agent that runs the tests. It is honest
  bookkeeping, not tamper-evident.

## 9. What these limits mean for the final statuses

- **PASS** can only mean: passes the development criteria after multiple-testing correction, replicates on
  the contaminated validation period at a pre-registered look, and is not contradicted by forward data.
  It is research success, not production readiness.
- **INCONCLUSIVE** or **NEEDS MORE DATA** is the expected outcome for most candidates, including good ones.
- A program that ends with "no strategy clears the bar" is a legitimate and likely result.
