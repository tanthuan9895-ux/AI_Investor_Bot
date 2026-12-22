# research2 registry — regime-switching study (pre-registration log)

Continuation of research/registry.md (N = 151 trials there). Trial counter here starts at N = 151 and is cumulative.

## Protocol (fixed 2026-12-22, before any backtest of this study)
- DEVELOPMENT = 2017-08-17 .. 2022-12-31 (all design/grids/selection). Development runs use a data panel truncated at
  2023-01-01, so no later bar can enter any indicator, signal or statistic.
- VALIDATION = 2023-01-01 .. 2026-12-21, max 5 looks, each logged here BEFORE it is run. Validation is PARTIALLY
  CONTAMINATED: F1b-01's aggregate and per-year results for 2023..2026 are known from the previous study, as is the fact
  that 2025-26 was weak for trend/breakout longs. The only clean test left is forward paper trading.
- Costs: CONS (spot 0.205%/side, perp 0.155%/side) primary; NORMAL (0.13% / 0.08%); STRESS = 1.5 x CONS.
- Execution: decisions at the daily close (00:00 UTC) on closed spot bars, market/taker fill at the next daily open.
  LONG = spot. SHORT = 1x USD-M perp, filled and marked on PERP daily klines (public fapi klines downloaded to
  data/perp/ by code/dl_perp.py — the only extra download), funding credited/debited for each full day held
  (sum of rate x mark; shorts receive positive funding; the day a stop triggers gets no funding), shorts only once the
  coin's funding history has started and a perp bar exists. Liquidation assumption: isolated 1x short is liquidated when the
  perp high reaches entry x 1.95 (100% minus ~5% maintenance/fees buffer) and the whole margin (= entry notional) is lost.
  Stops are intrabar on the perp high, stop-before-target, gap through a stop fills at the open.
- Sizing (all families unless stated): entry notional = min(25%, 10% / sigma30d_ann) of equity at the decision close, per
  coin, long or short; daily trim back to 25% if a position grows above the cap. 4 coins x 25% => gross <= 100%, no leverage.
- Eligibility on DEVELOPMENT (CONS): net > 0; Sharpe >= 1.0 or PF >= 1.3; >= 100 trades or (low-turnover) >= 30 episodes
  over >= 4 years; majority of calendar years positive; grid neighbours profitable; AND beats F1b-01 on development in both
  Sharpe and maxDD. For any system containing shorts additionally: the short book's summed contribution must be > 0 on
  development and above the 90th percentile of the random-entry baseline. NOTE (stated up front): perps exist only from
  2019-09 (BTC) .. 2020-09 (SOL), so in development the short book can only be tested on Mar-2020, May-Jul 2021 and 2022 —
  effectively ONE full bear market. The 2018 bear can only be examined as a hypothetical diagnostic (spot price, zero
  funding, `hypo_short`), which is never used for eligibility.
- Deflated Sharpe: cumulative N (151 + every config below), variance of daily SR across all trials of both studies.
- Shortlist rule: eligible configs ranked by development CONS Sharpe, max 5, max 2 per family. If NO regime system is
  eligible, at most 2 validation looks may still be spent, purely informational (cannot be promoted): the best
  long-with-regime system and the best system with a short book, to document 2023-26 / bear 2025-26 behaviour.
- Engine check (not a trial): new simulator code/lib.py reproduces the old F1b-01 exactly on the old selection window
  2017-08..2023-12 (CAGR 74.0%, maxDD -34.3%, Sharpe 1.90, same per-year numbers). This used an already-seen window.

## 2026-12-22 — batch 1 registered BEFORE running

Hindsight labels (DIAGNOSTICS ONLY, never traded): BTC daily-close zig-zag; a decline >= 50% from a peak is a bear market
(labelled from the peak day to the trough day), a rise >= 100% from a trough is a bull market. Diagnostics per detector:
% days agreeing with the label, bull/bear recall, lag (days) from each hindsight turning point to the first day the
detector shows the new regime, number of switches/year.

### RD — regime detectors x directional probes (13 detectors x 2 probes = 26 trials)
Rationale: before building modules, measure how much directional information each causal detector carries on each side.
State per coin per day in {bull, neutral, bear}, computed at the daily close. "BTC" = BTC spot close; SMA on daily closes.
- R01 BTC > SMA200 -> bull else bear
- R02 BTC > SMA100 -> bull else bear
- R03 BTC > SMA50 -> bull else bear
- R04 BTC SMA50 > SMA200 -> bull else bear
- R05 BTC SMA200 today > SMA200 30 days ago -> bull else bear
- R06 R01 with 5-day confirmation (state flips only after 5 consecutive closes on the other side)
- R07 R01 with +-5% hysteresis (to bull when close > 1.05 x SMA200, to bear when close < 0.95 x SMA200, else keep)
- R08 3-state: bull if close > SMA200 and SMA50 > SMA200; bear if close < SMA200 and SMA50 < SMA200; else neutral
- R09 3-state: bull if close > SMA200 and R05 up; bear if close < SMA200 and R05 down; else neutral
- R10 3-state BTC drawdown from trailing 365d highest close: bull if dd > -25%; bear if dd < -40%; else neutral
- R11 breadth: share of coins (with >= 100 daily bars) whose close > own SMA100: > 0.5 bull, < 0.5 bear, = 0.5 neutral
- R12 per-coin: own close > own SMA200 -> bull else bear (coins with < 200 bars use R01)
- R13 R01, but neutral whenever BTC 30d realised vol is above the 80th percentile of its trailing 365 days
Before any SMA is available the state is neutral.
Probes (standard sizing): PL = long every coin while its state is bull (exit when not bull);
PS = short every coin while its state is bear (exit when not bear).
Detector carry-forward rule (fixed now): rank detectors by PL CONS Sharpe and by PS CONS short-book Sharpe on development;
sum the two ranks (tie -> fewer switches/year); carry the best 3 subject to max one per type, types:
fast 2-state {R02,R03}, slow 2-state {R01,R04,R05,R06,R07}, 3-state {R08,R09,R10,R13}, breadth/per-coin {R11,R12}.

### LM — long modules inside the bull regime (6 modules x 3 carried detectors = 18 trials)
Positions only while the coin's state is bull; leaving bull forces exit at next open. Standard sizing unless stated.
- L2 close > SMA20 (exit close <= SMA20)        - L3 close > SMA50 (= F1b-01 + regime gate)       - L4 close > SMA100
- L5 breakout: enter when close > highest high of the prior 20 days; exit when close <= SMA50
- L6 pullback: enter when close <= lowest close of the prior 5 days and close > SMA100; exit when close > SMA10 or after 10 days
- L7 fully invested: fixed 25% of equity per coin while bull (no vol target)
(L1 = vol-targeted always-in = probe PL, already counted in RD.)

### SM — short modules inside the bear regime (33 trials)
Shorts only while the coin's state is bear; leaving bear forces cover at next open. Standard sizing.
- S2 mirrored trend: short while close < SMA(L), L in {20, 50, 100}; detectors {3 carried + NONE (no regime gate)} -> 12
- S3 breakdown: enter when close < lowest low of the prior N days, N in {10, 20, 50}; cover when close > SMA20; 3 detectors -> 9
- S4 failed rally: SMA(L) falling (SMA < SMA 5 days ago), highest high of the last 3 days >= SMA(L), close < SMA(L) and
  close < previous day's low. Stop = highest high of the last 5 days (intrabar, fixed at entry, min 0.5% above entry).
  Exit T: target at 2 x stop distance + time exit after 15 days; exit M: cover when close > SMA(L).
  L in {20, 50} x exit {T, M} x 3 detectors -> 12
(S1 = always short in bear = probe PS, counted in RD.)

### SR — risk controls / funding filters on the best SM config (9 trials)
Base = SM config with the highest CONS short-book Sharpe on development (must have >= 15 short episodes).
- stop {none, 10%, 20% above entry} x time limit {none, 20 days} minus the base itself -> 5
- half size: min(12.5%, 5% / sigma) -> 1
- funding filter (f21 = mean of last 21 funding rates annualised, known at the close): no new short if f21 < 0 -> 1;
  no new short if f21 < -10% -> 1; no new short and cover existing if f21 < -10% -> 1

### CS — combined systems (10 trials)
- CSa: F1b-01 long book UNGATED + bear-gated short book, for the 3 best SM/SR configs by short-book Sharpe (distinct families where possible) -> 3
- CSc: per carried detector: best LM module of that detector + best SM module of that detector -> 3
- CSd: long+short WITHOUT regime: F1b-01 long + S2/NONE short with L in {20, 50, 100} -> 3
- CSe: F1b-01 long book ungated + probe PS of the best detector (always short in bear) -> 1
Comparators (no new trials): F1b-01, equal-weight buy&hold, best LM (= long + cash in bear).
Walk-forward (development, no new trials): anchored yearly re-selection 2019..2022 over the union of LM/SM-based CS grids:
each Jan 1 pick the config with the best CONS Sharpe on data so far, trade it for that year.
Planned new trials: 26 + 18 + 33 + 9 + 10 = 96 -> cumulative N = 247.

## 2026-12-22 — RD run done (26 trials; N = 177). Look recorded.
Baseline on development (new sim, CONS): F1b-01 CAGR 67.5%, maxDD -34.2%, Sharpe 1.78 (bar to beat). EW buy&hold: Sharpe 1.17, maxDD -84.7%.
Long probe: only R03 (BTC>SMA50; Sharpe 1.89, DD -32.1) is at/above the baseline; slow detectors (SMA200 family) cost a lot
of bull return (Sharpe 1.0-1.3) because of 36-175 day lags at turning points.
Short probe (always short in bear): short-book Sharpe between -0.19 and +0.47; every detector makes money in 2022
(+16..+49%) and loses in 2020 and mostly in 2021. Best: R02 0.47.
Carried by the pre-registered rank rule: R02 (fast), R07 (slow), R11 (breadth). (R03 tied with R02 on rank; R02 has fewer switches.)
Note: R12's label diagnostics are computed on the BTC column and therefore equal R01's (per-coin P&L probes are correct).

## 2026-12-22 — LM + SM runs done (18 + 33 = 51 trials; N = 228). Look recorded.
LM: gating F1b-style longs with BTC>SMA100 (R02) keeps the Sharpe (L3 1.89, L5 1.89 vs baseline 1.78) and cuts maxDD
(-22.7% / -26.1% vs -34.2%); neighbours L2 1.80, L4 1.77. R07 (slow) and R11 (breadth) gates are worse than the baseline on
Sharpe (1.5-1.7). Pullback buying (L6) is weak (Sharpe 0.5-0.7). Fully invested 25% (L7) = more return, much more DD (-39..-48%).
SM: every short module is weak. Short-book Sharpe over the full development window: best SM-R02-S4-50-T 0.68 (36 trades, +19.6%
of equity in total over 3.3 perp years, PF 2.45), S4-50-M 0.49, S4-20-T 0.45, S2-50 0.36; breakdown shorts (S3) ~0;
ungated mirrored trend (NONE) -0.01..0.20. All the money is made in 2022; 2020 and 2021 are flat or negative. Funding cost ~ -2..-3% total.
No SM config comes near Sharpe 1.0 or the trade-count rule on its own.

### SR amendment (registered BEFORE running SR; same count, 9 trials)
The SR grid assumed a base without stops. The best SM by short-book Sharpe is SM-R02-S4-50-T, which already has a
structural stop, a 2R target and a 15-day time exit, so "stop x time" is degenerate on it. Therefore:
- stop {none, 10%, 20%} x time {none, 20d} (5 configs excluding the base) is applied to the best NO-STOP module: SM-R02-S2-50.
- half size (1) and the three funding filters (3) are applied to SM-R02-S4-50-T.

## 2026-12-22 — SR run done (9 trials; N = 237). Look recorded.
Fixed stops / time limits on mirrored-trend shorts: short-book Sharpe 0.31-0.40 vs 0.36 base — no real change.
Funding filter "no new short if f21 < 0" on S4-50-T: 0.72 vs 0.68 (28 vs 36 trades) — within noise; -10% filters slightly worse.
Half size: same Sharpe by construction, half the contribution.
CS concretisation (by the registered rules, fixed BEFORE running CS):
- CSa shorts: SM-R02-S4-50-T (0.68), SR-S4-f0 (0.72), SR-S2-stop0.1 (0.40; best of a different family).
- CSc: R02: best LM by unrounded daily SR among L3/L5 + S4-50-T; R07: L5 + S4-50-T; R11: L5 + S4-50-T.
- CSd: F1b-01 + ungated S2-{20,50,100}. CSe: F1b-01 + always-short-in-bear (R02).

## 2026-12-22 — CS run done (10 trials; N = 247). Look recorded.
Development CONS (baseline F1b-01: Sharpe 1.78, maxDD -34.2%, CAGR 67.5%):
CSc-R02-L3+S4-50-T 1.98 / -22.7% / 69.7%; CSa-F1b+S4-50-T 1.90 / -29.2%; CSa-...-f0 1.90; LM-R02-L3 (long + cash) 1.89 / -22.7%;
CSa-F1b+S2-50-stop10 1.83; CSe 1.81; long+short WITHOUT regime (CSd) 1.58-1.77 = worse than or equal to the baseline.
Short book adds ~ +0.1 Sharpe on development, all of it from 2022.

### HM — robustness heat-maps (registered BEFORE running; counted: 9 + 8 = 17 trials -> N = 264)
- HM-L: BTC-gate SMA G in {50, 150, 200} x coin SMA L in {20, 50, 100} (long only; G=100 row already exists as LM-R02-L2/3/4).
- HM-S: S4-50 with R02 gate: target multiple in {1.5, 2, 3} x time exit in {10, 15, 20} days (2/15 exists) -> 8 new.
These are sensitivity checks; none of them can be shortlisted.
### Diagnostics on development (not trials, not selectable)
- Random-entry baseline for the short book (300 reps): same number of entries per coin on random days inside the R02 bear
  regime, same stop/target/time, sizing and costs as S4-50-T; and same for S2-50-like holding (random blocks) is skipped.
- Hypothetical 2018 bear: S4-50-T, S2-50, PS under R02 with `hypo_short` (spot prices, zero funding, shorts allowed before
  the perp existed). Never used for eligibility.
- Anchored walk-forward 2019..2022 over LM (18) + CS (10) configs; yearly splice of daily returns (switching costs at the
  year boundary ignored — stated).
- Weekly block bootstrap of Sharpe and of the Sharpe difference vs F1b-01; time under water; losing streak; exposure; turnover.

## 2026-12-22 — HM + development diagnostics done (17 trials; N = 264). Look recorded.
- HM-L (Sharpe; rows gate SMA 50/100/150/200, cols coin SMA 20/50/100): 1.96 2.04 1.86 | 1.80 1.89 1.77 | 1.55 1.75 1.72 | 1.46 1.57 1.45.
  Smooth surface, monotone: the faster the BTC gate the better; slow gates (150/200) are WORSE than no gate (1.78). The registered
  gate (100) is not a peak. G50-L50 (2.04) is a sensitivity point and by the HM rule cannot be shortlisted.
- HM-S short-book Sharpe (target 1.5/2/3 x time 10/15/20): 0.76 0.79 0.58 | 0.78 0.68 0.46 | 0.71 0.58 0.38. All positive, shorter holding better.
- Random-entry baseline (300 reps, R02 bear days): S4-50-T contribution +19.6% vs random mean +1.6%, p90 +9.6% -> 99th percentile
  (Sharpe 97th). S2-50: +29.6% vs random mean +5.2%, p90 +19.8% -> 99th percentile. Short-book condition met.
- Hypothetical 2018 (spot, zero funding, diagnostic): S4-50-T +3.8% (11 trades), S2-50 +23.2%, always-short +27.8%, S3-10 +19.8%, S4-20-T +7.8%.
- Eligible (development): CS 5/10, LM 3/18, RD 1/26, SM 0/33, SR 0/9.
- SHORTLIST by rule (Sharpe rank, max 2 per family): CSc-R02-L3+S4-50-T (1.98, DD -22.7), CSa-F1b+S4-50-T (1.90, -29.2),
  RD-R03-PL (1.89, -32.1), LM-R02-L3 (1.89, -22.7), LM-R02-L5 (1.89, -26.1). Baseline F1b-01 1.78, -34.2.
- Significance on development: weekly-block bootstrap of the Sharpe DIFFERENCE vs F1b-01: CSc [-0.17, +0.65] (P(diff<=0)=0.16),
  CSa [-0.05, +0.33] (0.09), LM-R02-L3 [-0.19, +0.47] (0.25), RD-R03-PL (0.30), LM-R02-L5 (0.29). None is significant.
- Anchored walk-forward 2019-22 over LM+CS: picks change every year (LM-R11-L7, CSc-R11-L5+S4, CSa-F1b+S4-f0, CSc-R02-L3+S4);
  spliced Sharpe 2.04, maxDD -32.5% vs F1b-01 2.01, -34.2% on the same years -> yearly re-selection gives no gain; selection is unstable.
- DSR with cumulative N = 264 and the variance of SR over all 264 trials: benchmark SR0 = 6.1 annualised (inflated by the old
  study's carry (+7) and intraday mean-reversion (very negative) trials) -> DSR ~ 0 for everything including F1b-01. A sensitivity
  using only this study's daily directional trials will be reported next to it.

## 2026-12-22 — VALIDATION LOOKS #1..#5 logged BEFORE running (single run of code/validate.py, no changes afterwards)
Systems: #1 CSc-R02-L3+S4-50-T, #2 CSa-F1b+S4-50-T, #3 RD-R03-PL, #4 LM-R02-L3, #5 LM-R02-L5.
Window 2023-01-01 .. 2026-12-21 (panel to 2026-12-22, indicators/positions warmed on earlier data). PARTIALLY CONTAMINATED.
Pass rule (fixed now): at CONS, net > 0, Sharpe > F1b-01's validation Sharpe AND maxDD not worse than F1b-01's on the same
window; systems with shorts additionally need a positive short-book contribution in validation. F1b-01 and EW buy&hold are
computed on the same window as comparators (F1b-01's 2023-26 numbers are already known; not a look).

## 2026-12-22 — VALIDATION LOOKS #1..#5 DONE (one run). Budget spent; nothing may be changed/re-run on validation.
CONS, 2023-01-01..2026-12-21. Comparators: F1b-01 net +300.6%, CAGR 41.8%, Sharpe 1.37, maxDD -23.1%; EW buy&hold +196.7%, Sharpe 0.78, maxDD -69.1%.
- #1 CSc-R02-L3+S4-50-T: CAGR 39.8%, Sharpe 1.38, maxDD -19.2%, short book +14.3% (37 trades). Formal PASS but Sharpe +0.01 only and lower return.
- #2 CSa-F1b+S4-50-T: CAGR 47.5%, Sharpe 1.49, maxDD -17.9%, short book +14.4% (Sharpe 0.56; 2023 -2.2, 2024 +6.2, 2025 +4.4, 2026 +6.0). PASS.
     Bootstrap Sharpe difference vs F1b-01 [-0.05, +0.31], P(diff<=0) = 0.09 -> not significant on its own.
- #3 RD-R03-PL: CAGR 48.7%, Sharpe 1.47, maxDD -23.8% (worse than -23.1%) -> FAIL by the maxDD rule (narrowly).
- #4 LM-R02-L3 (F1b + cash when BTC<SMA100): CAGR 35.1%, Sharpe 1.29, maxDD -22.5% -> FAIL (Sharpe below baseline).
- #5 LM-R02-L5: CAGR 29.4%, Sharpe 1.20 -> FAIL.
Post-validation diagnostics (code/post_diag.py) use the SAME frozen configs only: per-bear-market / per-coin breakdowns,
random-entry baseline over the full perp era, detector lags on full data, DSR sensitivity. No new configs.

## 2026-12-22 — post-validation diagnostics (frozen configs only) + freeze
- Short book S4-50-T/R02 over the whole perp era (2019-09..2026-12): 73 trades, PF 2.13, 49% wins, +34.3% of equity in total,
  stand-alone Sharpe 0.71 (bootstrap CI [-0.04, 1.37]), t = 1.92. Per bear market: 2019-20 +1.0% (2 trades), mid-2021 +9.7% (6),
  2022 +12.1% (23), 2025-26 +10.3% (15), hypothetical 2018 +5.0% (9). Bull 2020-21: -1.7% (3 trades); bull 2022-11..2025-10: +5.4% (24).
- Random-entry baseline (300 reps): full era actual +34.0% vs random mean +2.2%, p90 +16.0% (100th pct); validation part +14.3% vs +0.5%, p90 +10.2% (96th pct).
- Full period 2017-2026 Sharpe difference vs F1b-01 (weekly block bootstrap): CSa [-0.02, +0.27], P(<=0) = 0.05; CSc P = 0.21; RD-R03-PL 0.24; LM-R02-L3 0.39.
- Implementation check (same frozen config, disclosed): short book with and without the daily cap trim: development +19.63% both,
  validation +14.33% vs +14.46% -> the short book needs no partial exits.
- DSR (N = 264): with SR variance over all 264 trials SR0 = 6.1 -> DSR 0.00 for all; with the variance of this study's 113 daily
  directional trials SR0 = 2.03 -> development DSR: F1b-01 0.28, CSa 0.38, CSc 0.45; full period: F1b-01 0.10, CSa 0.17.
  => by the deflated Sharpe nothing is proven; the multiple-testing burden of 264 trials is not cleared.
- FROZEN: results/final_specs.json with ONE candidate, RS-1 = CSa-F1b+S4-50-T (F1b-01 long unchanged + short add-on). Total trials N = 264.

## How to rerun (python = ../venv312/bin/python, run inside code/)
dl_perp.py (public perp klines) -> check_engine.py -> run_rd.py -> run_lm_sm.py -> run_sr.py -> run_cs.py -> run_robust_dev.py
-> analyze_dev.py -> validate.py -> post_diag.py. Outputs in results/ (dev_*.json, daily_<id>.csv, ep_<id>.csv, validation.json,
full_<id>.csv, post_diag.json, final_specs.json).
