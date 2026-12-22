# Research registry (pre-registration log)

Protocol: selection = first data .. 2023-12-31; validation = 2024-01-01 .. 2026-06-30 (shortlist only, <=5 looks).
Primary criterion = CONSERVATIVE costs. Every config counts as one trial (N) for the deflated Sharpe.
Common conventions (all families): decide on closed bars, fill at next bar open; LONG spot, SHORT 1x perp (only after
first funding record, funding (entry, exit] credited to shorts); stops intrabar, stop-before-target, gaps at open;
exits (stop/target/time/signal) are taker. Sizing: stop-based families = 0.5% equity risk per trade, notional cap 25%;
no-stop families = vol-target notional f = min(25%, 10% / sigma_ann(30d daily)) fixed at entry. Portfolio equity is
marked to market daily, compounding. ATR = simple mean of true range (14 unless stated).
Family decision rule (all): a config is eligible if on selection (CONS) net > 0, (PF >= 1.2 or Sharpe >= 1.0),
>= 100 trades (or low-turnover rule), majority of calendar years positive, grid neighbours also profitable.
Shortlist = best eligible config by CONS selection Sharpe, max 1-2 per family, max 5 overall.

## 2026-12-21 17:40 — batch 1 registered BEFORE any backtest was run

### F1 TSMOM daily (16 configs)
Rationale: time-series momentum is the best documented crypto anomaly (slow information diffusion, reflexive flows).
Grid: lookback L in {20,50,100,200} days x signal {ROC: close/close[-L]-1 > 0 ; SMA: close > SMA(L)} x direction {long-only, long-short}.
Entry/exit on signal flip at next daily open. Sizing vol-target. Engine need: exit on signal.

### F2 Donchian breakout (24 configs)
Rationale: breakout trend-following captures fat right tails; intrabar stops bound losses.
Grid: timeframe {1d,4h} x N in {20,55,100} bars (entry: close > max high of prior N bars; short: close < min low) x
exit {CH: close beyond opposite N/2 channel, initial stop at that channel level ; TR: chandelier trailing stop 3xATR(20) from best close since entry, intrabar} x direction {LO, LS}.
Sizing 0.5% risk on initial stop distance. Engine need: signal exit (CH) or trailing stop (TR).

### F3 Cross-sectional rotation, weekly (20 configs) — universe is only 4 coins (3 before 2020-08): weak statistical power, stated.
Rationale: cross-sectional momentum among majors; winners keep attracting flows.
Grid: lookback L in {7,14,30,60,90} days x top-k {1,2} x absolute filter {none, own L-return > 0 else cash}.
Decided at Sunday daily close, traded Monday 00:00 open. Allocation rule (portfolio family): total 50% of equity split equally among the k selected (k=1: 50%, k=2: 25% each); held coins are not re-sized. Long-only spot.

### F4 Short-horizon mean reversion (32 configs)
Rationale: liquidation cascades / overreaction on 1h-4h revert; possibly only with the daily trend.
Grid: timeframe {1h,4h} x Z in {2,3} (long when (close-SMA20)/std20 < -Z; short when > +Z) x filter {none, with-trend: long only if last closed daily close > SMA200d, short only if below} x
exit {A: target 1 ATR, stop 2 ATR, time 12 bars ; B: target 2 ATR, stop 2 ATR, time 24 bars} x direction {LO, LS}. Sizing 0.5% risk.

### F5 Volatility-squeeze breakout (16 configs)
Rationale: volatility clusters; compression precedes expansion, breakout direction may persist.
Grid: timeframe {4h,1d} x squeeze threshold: BB(20,2) width percentile over last 120 bars <= {10%,25%} on any of the 5 previous bars x
exit {BR: stop 2 ATR, target 4 ATR, time 40 bars ; MA: stop 2 ATR, exit when close crosses SMA20 against position} x direction {LO, LS}.
Entry: close above upper band (short: below lower band). Sizing 0.5% risk.

### F6a Funding-rate directional (14 configs)
Rationale: extreme funding = crowded leverage (fade) or strong demand (follow); negative funding = capitulation (long).
f3 = mean of last 3 published funding rates, evaluated at 1h bars closing at 00/08/16 UTC.
Grid: rule {short if f3 > 0.0003, short if f3 > 0.0005, short if f3 > 0.001, long if f3 < -0.0001, long if f3 < -0.0003, long if f3 > 0.0003, long if f3 > 0.0005} x hold {24h, 72h}. Time exit only. Sizing vol-target.

### F6b Funding carry, delta-neutral (12 configs) — needs engine change (two simultaneous legs per symbol)
Rationale: structural long-leverage demand pays shorts; long spot + short 1x perp harvests funding without price risk.
m = mean funding over last {3d, 7d} (annualised x1095). Enter both legs when m > {10%, 15%, 20%}; exit both when m < {0%, 5%}.
Allocation (portfolio family): 12.5% of equity per leg per symbol (25% per symbol). Perp leg priced with spot (no perp klines in data): basis P&L ignored — caveat.
Low-turnover rule applies (>= 3 years) instead of 100 trades.

## 2026-12-21 18:05 — F1 selection run done (16 trials). Look recorded.
Note (not a new config): positions are sized at entry and not trimmed, so winners drift far above the 25% cap
(one BNB trade +1650%). Results are dominated by a handful of 2020-21 trades. A capped/rebalanced variant will be
registered as a separate family before being run.

## 2026-12-21 18:30 — selection runs F2, F3, F4, F5, F6a, F6b done (118 more trials; total N = 134). Look recorded.
Findings: F4 (mean reversion) deeply negative in every config; F6a weak; F2/F5(MA exit)/F1/F3 positive (long trend beta).
F6b result is NOT usable as run: legs are sized at entry and never rebalanced, so notional drifts with price (ETH 10x
inside one episode) and a 1x short would have been liquidated; PF over separate legs is meaningless. Same drift problem
for F1/F3 (positions exceed the 25% cap). These are implementation flaws found by inspecting trades, not by looking at
validation. Corrected versions are registered below as NEW families (they add to N).

## 2026-12-21 18:35 — batch 2 registered BEFORE running (daily portfolio simulator with cap enforcement)
### F1b TSMOM daily, long-only, capped (4 configs)
close > SMA(L), L in {20,50,100,200}; long spot only (F1 showed shorts add nothing; ROC dropped to keep the grid small).
Entry size min(25%, 10%/sigma30) of equity; if a position's notional exceeds 25% of equity at a daily close it is trimmed
back to 25% at the next open (engine need: signal exit + daily cap trim/partial exit).
### F3b Rotation weekly, capped (5 configs)
L in {7,14,30,60,90}; top-2 with absolute filter (own L-return > 0); each selected coin re-sized to exactly 25% of equity
every Monday open (decided Sunday close). Long-only spot. Max total exposure 50%.
### F6c Funding carry, delta-neutral, with rebalancing (8 configs) — needs engine change (two legs on one symbol)
m = mean of last {9, 21} funding rates annualised; daily decision at 00:00 UTC close; enter when m > {10%, 20%}, exit when m < {0%, 5%}.
Per symbol: long spot 12.5% of equity + short perp same units (12.5% margin). If leg notional leaves [10%, 15%] of equity at a
daily close, both legs are re-sized to 12.5% at next open (costs on traded amount). Perp priced at spot (no perp klines): basis ignored.
PF computed per episode (both legs + funding + costs). Low-turnover rule (>= 3 years) instead of 100 trades.
### Shortlist rule (fixed now, before any validation look)
Best eligible config of each family by CONS selection Sharpe; if more than 5, keep the 5 highest Sharpe, but F6c keeps a slot
if eligible (different return source). F1/F3/F6b originals are superseded by F1b/F3b/F6c and cannot be shortlisted.
Diagnostic (not a trial, not tradeable): F4 at zero cost to see whether a gross edge exists that maker entries could rescue.

## 2026-12-21 18:50 — notes
- First run of dailysim.py (F1b/F3b/F6c) produced NaN equity (bug: NaN previous close on a coin's listing day). Output discarded, bug fixed, re-run; configs unchanged; counted once.
- VALIDATION-PERIOD LOOK (unintended, disclosed): a diagnostic printed mean annualised funding per calendar year per symbol including 2024, 2025, 2026 (BTC 11.9% / 5.1% / 1.1%; ETH 13.0 / 4.9 / 0.4; SOL 13.6 / 0.4 / -3.4; BNB -3.3 / -2.1 / 1.7).
  This is not a strategy result, but it is information about the validation period for the carry family. F6c grid was registered before the look and is not changed.

## 2026-12-21 19:10 — batch 2 selection done (17 trials; total N = 151) + selection-only diagnostics
- F4 at zero cost: gross PF 0.54-0.95 in all long-only configs -> no gross edge, maker entries cannot rescue; family closed.
- Random-entry baseline (selection, 200 reps, same exit/sizing/costs): F2-02 Sharpe 1.44 vs random mean 1.08 (99th pct); F5-06 1.34 vs 0.30 (100th pct).
- Maker-entry variants NOT run: surviving families are low turnover (stress-cost Sharpe ~ unchanged), spot maker fee = taker fee; nothing to gain.
Eligible best per family (CONS selection): F6c-04 (Sh 7.0, carry), F3b-01 (1.907), F1b-01 (1.898), F2-02 (1.438), F5-06 (1.341), F6a-07 (0.731, PF 1.39).
SHORTLIST (rule: top 5, F6c keeps slot): F6c-04, F3b-01, F1b-01, F2-02, F5-06. F6a-07 not validated.

## 2026-12-21 19:15 — VALIDATION LOOK #1..#5 (one run of validate.py for the 5 shortlisted configs; no changes allowed afterwards)
Outcome (CONS, validation 2024-01-01..2026-06-30; EW buy&hold: +17.9%, Sharpe 0.40, maxDD -61.6%):
- F1b-01 SMA50 long-only capped: +52.9%, CAGR 18.5%, Sharpe 0.76, PF 1.84, maxDD -23.1%, 111 trades, years 2024 +42.7 / 2025 +22.8 / 2026H1 -12.8; stress +46.5%. PASS (moderate evidence; validation PSR 0.89, alpha vs EW t=1.07).
- F3b-01 rotation L=14: +2.4%, Sharpe 0.15, PF 1.14, stress -2.0%. FAIL.
- F2-02 Donchian 1d N20 trailing: +2.3%, Sharpe 0.20, PF 1.18. FAIL (PF < 1.2).
- F5-06 squeeze 4h: -13.6%, Sharpe -0.44. FAIL.
- F6c-04 carry: +4.9% (1.9%/yr), 9 episodes, nearly all in 2024. Formal pass, economically marginal (below cash yield), needs two-leg engine, basis not modelled.
Validation budget (5 looks) is now spent. No further configs were or will be evaluated on validation. Total trials N = 151.
Final specs frozen in results/final_specs.json at 2026-12-21 19:30.

## SEALED HOLDOUT LOOK #1 (only look) — F1b-01 — run 2026-12-21 by main session
- Data: research/data (< 2026-07-01) + Binance public 1d klines 2026-07-01..2026-12-20 (verify/hold/).
- Code: verify/f1b_indep.py (independent re-implementation from the frozen spec; reproduces selection/validation exactly).
- Holdout 2026-07-01 -> 2026-12-21 (173 days), CONS: net +22.9%, maxDD -11.0%, Sharpe 1.64, 13 trades, PF(USDT) 4.2. NORMAL +23.4%, 1.5x +22.1%.
- Buy-and-hold same period: BTC -20.8, ETH -1.9, SOL -19.2, BNB -17.4; equal-weight basket -14.4% (maxDD -50.3%).
- F6c-04 not tested on holdout (not recommended). No further holdout looks for F1b-01.
