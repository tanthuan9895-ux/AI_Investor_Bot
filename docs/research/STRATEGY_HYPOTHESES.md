# Strategy Hypotheses (Phase 4)

Date 2026-12-22. Written from the registry: every configuration below was pre-registered in
`research/registry/trials.jsonl` (entries of kind `config`, 34 in total) **before** any backtest of it was run. The
rules are implemented in `research/strategies.py` (`tom_sleeve`, `csmn_sleeve`, `shk_sleeve`, `brd_sleeve`); the
grid is the `CONFIGS` table in that file.

Budget used: 4 of 6 families, 34 of 60 configurations. The remaining 26 configurations and 2 families were
deliberately **not** spent. Cumulative trial count N = 274 + 34 = 308.

## Selection of families

Only features that survived the false-discovery control *and* are larger than trading costs were allowed to become
a hypothesis (`FEATURE_DISCOVERY_REPORT.md` sections 2-3). The role of every family is the owner's stated goal:
run **alongside v12**, not replace it. So each family must either (a) earn when v12 is idle, or (b) be uncorrelated
with it, or (c) show that extra exposure in specific conditions beats v12 alone in a paired test.

Common conventions (all families):
- Daily bars; decision at the daily close (00:00 UTC) on closed spot bars; market orders filled at the next 1h open.
- Longs are spot. Shorts (family CSMN only) are a hypothetical 1x perp, priced on perp klines, with funding.
- Sizing of signal families: `min(25 %, 10 % / sigma30)` of equity at the decision close, the same convention as
  v12, fixed units, no pyramiding. One position per coin per sleeve.
- Costs CONSERVATIVE (20.5 bps spot, 15.5 bps perp per side) plus impact; sensitivity zero / normal / stress.
- As an add-on the candidate shares one account with v12; v12's orders have priority; no leverage.

## F-A. TOM: turn-of-month long (10 configurations)

**Rationale.** Feature T37: the last two and first three days of a month earned +75.7 bps per day against +0.9 bps
on other days (t = 2.87, 5/6 years, 4/4 coins). Possible causes: month-end/month-start allocation flows, salary-day
retail buying, monthly derivatives expiry. None of these can be verified with the project's data. The effect does
not depend on the trend state, so it could use cash that v12 leaves idle.

**Rule.** At each daily close: if the coming day is one of the last `a` or first `b` calendar days of a month, be
long (all four coins); otherwise flat. With `bull_only`, additionally require BTC close > SMA100(BTC).

**Grid.** (a, b) in {(2,3), (1,3), (2,2), (3,3), (2,5)} x bull_only in {no, yes}. TOM-01 = (2,3, no) is the
registered feature itself; the others are its neighbours.

**What would falsify it.** Not better than random 5-day windows with the same exposure; profit concentrated in one
or two months; sign flips out of sample.

## F-B. CSMN: cross-sectional market-neutral momentum (8 configurations)

**Rationale.** Features T23 and T25: over about a week the strongest coin keeps outperforming and the weakest keeps
lagging (265 bps per week between them, 6/6 years). Both were registered as *reversal* hypotheses and came out with
the opposite sign; the family is built on what was found, with that noted. A long-only weekly rotation failed
validation in round 1 (F3b-01). The market-neutral form (long strongest spot, short weakest perp) has not been
tested before and, being neutral, should be uncorrelated with v12.

**Rule.** On rebalance days rank the coins that have at least 30 days of history and a listed perp (at least three
needed). `relL`: by L-day log return; long the top `k`, short the bottom `k`, 20 % of equity per leg in total.
`resid5`: among the alts, take the one with the highest 5-day return unexplained by BTC (beta over 90 days); if it
is positive, long it and short BTC perp, 20 % each. Positions are re-sized at every rebalance (2 % band).

**Grid.** (signal, k, rebalance days): (rel7,1,7), (rel7,2,7), (rel14,1,7), (rel14,2,7), (rel7,1,3), (rel7,2,3),
(resid5,1,5), (resid5,1,7). Weekly rebalances are decided at the Sunday close.

**Known weakness, stated in advance.** Three perps exist only from 2020-02-10, so the development sample is
2.9 years in three calendar years, one bull and one bear market. The registered expectation was "at best NEEDS
MORE DATA / INCONCLUSIVE". Shorts carry funding and the basis risk seen in November 2022.

## F-C. SHK: up-shock continuation (8 configurations)

**Rationale.** Feature T10: a day with a return above +2 sigma was followed by +230 bps over three days against
+33 bps (t = 2.26, 209 events). Interpretation: large one-day moves mark news or forced buying that takes days to
be absorbed. It can fire below SMA50, where v12 is flat.

**Rule.** Daily return / sigma30 (of the previous day) > `z`: buy at the next open, sell after `hold` days. With
`stop`, a stop at the shock day's low (at least 0.5 % below entry).

**Grid.** z in {2.0, 2.5} x hold in {3, 5} x stop in {no, yes}.

## F-D. BRD: breadth / trend-quality overlay (8 configurations)

**Rationale.** Features T26 (breadth, t = 3.46), T40 (trend quality, 3.19), T14 (20-day breakout, 2.93). Returns
are highest when all coins trend together. v12 typically invests about half of the equity (volatility-scaled
positions); the overlay adds long exposure only in broad uptrends.

**Rule.** Breadth = share of listed coins above their SMA50. Enter long when breadth >= `thr` and the entry
condition holds; exit when breadth < `thr` or close <= SMA50.
Entry: `sma` (close > SMA50), `er0.2` / `er0.3` (signed 30-day efficiency ratio above 0.2 / 0.3 and close > SMA50),
`brk20` (close above the prior 20-day high).

**Grid.** thr in {0.75, 1.0} x entry in {sma, er0.2, er0.3, brk20}.

**Known weakness, stated in advance.** By construction this is the same bet as v12's long book. A high stand-alone
Sharpe is expected and proves nothing; only the paired test against v12 counts.

## Not turned into hypotheses

- 4h reversal, 20:00 UTC bar, BTC lead-lag, one-day reversal: significant, below costs.
- 4h breakout: marginal after costs; 4h Donchian breakouts already failed in round 1.
- BTC-below-SMA100 regime shorts: already traded by RS-1 inside v12; breakdown entries (T15) were not significant.
- Everything that failed the false-discovery control, including the 4h pullback (T19).

## Decision rules

Fixed in registry entry `FREEZE-1` before the first run; reproduced in `VALIDATION_METHODOLOGY.md`.
