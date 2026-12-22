# Final Recommendation (Phases 9 and 11)

Date 2026-12-22. Research program approved by the owner on 2026-12-22 and executed the same day. Paper only.
Nothing in the application, the database or the active strategy was changed.

## 1. Answer

**No candidate is recommended to run alongside v12.** No strategy found in this program improves v12 at a level
that can be told apart from noise, and the three candidates that reached the validation look either failed it
(two) or did not help v12 in it (one). There is therefore **no implementation proposal**
(`IMPLEMENTATION_PROPOSAL.md` was deliberately not written).

Confidence in "do not add anything now": **high**. It rests on a pre-registered add-on test that all 34
configurations missed in development, and on the validation look, where every shortlisted candidate lowered the
combined account's Sharpe ratio on both the 2023-2026H1 line and the 2026H2 line.

Confidence that the one surviving idea (up-shock continuation) has a real edge: **low to moderate**. It kept its
sign on both later periods, but with a t-statistic of about 1.6-1.8 there, on periods that are not clean.

## 2. What was done

| Step | Result |
|---|---|
| Data | frozen snapshot of 386,565 candles and 30,190 funding events (read-only export), plus public perp and mark-price klines (1h / 4h / 1d); split into tier files D / V / H with sha256 manifest `82729b3d…65cd`, stored outside git in `research_data/` |
| Engine | new portfolio backtester (`research/engine.py`): shared cash, next-open fills on a 1h grid, intrabar stops, perp shorts with funding and liquidation, cost scenarios; reproduces the round-2 figures of F1b-01 and RS-1 to the second decimal; truncation-invariance test passes for v12 and all 34 configurations |
| Rules | decision rules, costs and statistics frozen in a hash-chained registry before the first run |
| Phases 1-3 | 40 registered feature tests on D: 15 survive a 10 % false-discovery rate; most are the trend/breadth/regime effect v12 already trades; the genuinely new ones are either below costs (4h reversal, 20:00 UTC bar, lead-lag) or became the families below |
| Phases 4-6 | 4 families, 34 configurations, all registered before running; all net positive on D after CONSERVATIVE costs; none improves v12 significantly |
| Phase 7 | random-entry baselines, PBO, Reality Check, deflated Sharpe, cost and delay stress, concentration: every family fails the PBO rule; nothing reaches a deflated Sharpe of 0.95 except the family that duplicates v12 |
| Phase 8 | one validation run for three frozen specifications (the whole look budget) |
| Budget | feature tests 40 / 40; configurations 34 / 60; families 4 / 6; validation looks 3 / 3; cumulative trials N = 308 |

## 3. Section D: final table

Research status and production readiness are separate columns. "Production readiness" would additionally need a
forward shadow evaluation and an owner decision; no candidate is near it.

| Candidate | What it is | D (in-sample): net / Sharpe / t / max DD / trades / PF / expectancy | V (contaminated): net / Sharpe / max DD / trades / PF | H (spent): net / Sharpe / trades / PF | Add-on to v12, Sharpe difference D / V / H | PBO / DSR | Costs: stress net D / V / H | **Research status** | **Production readiness** |
|---|---|---|---|---|---|---|---|---|---|
| **TOM-10** | turn-of-month long in bull regime | +131.6 % / 1.48 / 3.43 / -13.4 % / 127 / 3.76 / +0.70 % | **-18.5 %** / -0.42 / -35.2 % / 124 / 0.75 | +0.7 % / 0.18 / 12 / 1.23 | +0.06 (p 0.33) / -0.23 / -0.28 | 0.85 / 0.77 (0.09) | +124.0 % / -22.4 % / +0.2 % | **FAIL** (sign flipped on V) | no |
| **CSMN-02** | weekly long-strong spot / short-weak perp | +114.5 % / 1.68 / 2.85 / -19.9 % / 252 / 1.50 / +0.34 % | +3.1 % / 0.15 / -10.8 % / 362 / 1.05 | **-0.1 %** / -0.01 / 40 / 1.01 | +0.11 (p 0.16) / -0.35 / -0.44 | 0.85 / 0.83 (0.25) | +103.0 % / -3.5 % / -0.9 % | **FAIL** (no edge after 2022; short leg negative; H <= 0) | no |
| **SHK-04** | 5-day long after a +2 sigma day, stop at the day's low | +86.4 % / 1.34 / 3.10 / -11.6 % / 165 / 2.01 / +0.39 % | +39.1 % / 0.84 / -19.0 % / 157 / 1.55 | +7.4 % / 1.17 / 18 / 2.15 | +0.11 (p 0.12, Holm 0.47) / **-0.04** / **-0.45** | 0.65 / 0.66 (0.05) | +78.4 % / +31.2 % / +6.5 % | **INCONCLUSIVE** (stand-alone edge replicated in sign; add-on test and PBO rule failed) | no |
| **BRD-01** | breadth-gated SMA50 long | +1,849.8 % / 1.83 / 4.25 / -28.7 % / 184 / 8.49 / +2.96 % | not looked at | not looked at | **-0.03** (p 0.65), max DD -46 % against -29 % | 0.90 / 0.95 (0.31) | +1,752.7 % | **INCONCLUSIVE** (redundant with v12; not shortlisted) | no |
| other 30 configurations | grid members | all net positive on D | not looked at | not looked at | none significant | - | all positive on D | not selected | no |
| CSMN family as a whole | market-neutral, perp era | 2.9 years in D | | | | | | NEEDS MORE DATA for any future variant | no |
| **v12** (reference, unchanged) | SMA50 long + RS-1 short | +1,832.4 % / 1.90 / 4.40 / -29.2 % / 209 / 6.25 / +2.47 % | +293.9 % / 1.50 / -17.9 % / 181 | +18.9 % / 1.39 / 16 | - | DSR per round 2: 0.10-0.17 | +1,731 % / +268 % / +18.0 % | paper trial, modest evidence (unchanged) | paper only |

DSR: deflated Sharpe ratio on D with N = 308; first figure uses the spread of this program's trials, the figure in
brackets the stricter round-2 threshold. p = P(no gain) of the paired bootstrap. Costs: CONSERVATIVE throughout,
stress = 1.5 x.

## 4. Why nothing passed

1. **v12 is a high bar in-sample.** Its development Sharpe is 1.90. A new sleeve with a Sharpe of 1.3-1.7 and a
   correlation of 0.3-0.45 can add about 0.1. That needs decades, not 5.4 years, to show.
2. **Capital is shared.** Long add-ons want cash on the same days as v12. In the joint account the add-on crowds
   out v12 positions (126 orders reduced or skipped with SHK-04 over the full history), so the combined result is
   less than the sum of the parts and drawdowns are deeper.
3. **Development is a bull-heavy, mined sample.** All 34 configurations were profitable there. The two with the
   best development Sharpe among the new ideas (CSMN-02, TOM-10) lost their edge immediately afterwards.
4. **The selected parameters are noise.** PBO 0.65-0.90 in every family.
5. **The clean statistical effects are smaller than costs** (4h reversal 15 bps, 20:00 UTC bar 12 bps, lead-lag
   5 bps against 41 bps per round trip).

## 5. What was learned that is worth keeping

- The research engine, registry and tests now exist and reproduce v12. Future ideas can be tested in minutes
  under the same rules. This was the missing infrastructure named in Phase 0.
- v12's own numbers were reproduced independently with shorts on 1h perp prices and impact costs:
  D 1.90 / V 1.50 / H 1.39 Sharpe. The live implementation's known deviations (no daily trim, about one hour of
  fill latency) cost about 0.1 Sharpe in each tier.
- The RS-1 short book made +19.8 % of equity in D and +17.5 % in V, and lost 2.9 % in H (3 trades, 3 stops). Its
  trade-level t is 1.75 (D) and 1.83 (V): still "modest evidence".
- Feature map: trend, breadth and the BTC SMA100 regime are the only effects with t > 3 that exceed costs. Funding,
  basis, taker flow, volume and volatility features carried no directional information in D.
- Up-shock continuation (SHK) behaves like a real, small effect: it decays with entry delay, it is spread over
  years and coins, and it held its sign in V and H.

## 6. Options for the owner (nothing is done until decided)

| # | Option | Cost / risk | Recommendation |
|---|---|---|---|
| 1 | Keep v12 as it is; add nothing | none | **yes** |
| 2 | Put SHK-04 into **shadow evaluation** as a stand-alone, frozen specification (read-only script on forward bars, no orders, looks at 3 / 6 / 12 / 18 / 24 months, falsification rule as in `STRATEGY_GOVERNANCE.md`) | a small script in `research/`; no effect on the bot; first meaningful look in 12 months | optional; reasonable if the owner wants a second line of evidence building in the background |
| 3 | Test SHK with **reserved capital** (so it cannot crowd out v12) | a new registered configuration (N = 309+), no validation looks left in this program's budget | not now; only together with option 2, on forward data |
| 4 | Close v12's research-to-live gaps (daily trim to 25 %, fill latency) | application change, owner-only | worth a decision: about 0.1 Sharpe by this engine's estimate; outside this program |
| 5 | Extend the budget to try more families | lowers the credibility of everything found so far | **no**: the stopping rule applies |
| 6 | Confirm the Binance fee tier | none | still open; results are robust to 1.5 x costs, so it does not change any verdict |

## 7. Limits of this conclusion

- V and H were already seen by earlier research; they are replication evidence, not a clean test. A failure there
  is informative; a pass (SHK-04) is weak.
- Two to three market cycles; four correlated coins chosen with hindsight; costs assumed, not measured.
- "No add-on found" is a statement about four families and 34 configurations under a strict rule set, not a proof
  that none exists. The rule set was strict on purpose: 308 trials have now been spent on this data.
- The add-on verdict depends on the shared-capital assumption (v12 first, no leverage, no reserved sleeve). Under a
  different capital policy the SHK numbers would differ; that would be a new, registered experiment.

## 8. Deliverables

`docs/research/`: `MARKET_BEHAVIOR_ANALYSIS.md`, `MARKET_REGIME_ANALYSIS.md`, `FEATURE_DISCOVERY_REPORT.md`,
`STRATEGY_HYPOTHESES.md`, `VALIDATION_METHODOLOGY.md`, `OVERFITTING_AND_ROBUSTNESS_REPORT.md`,
`EXPERIMENT_RESULTS.md`, `FINAL_RECOMMENDATION.md` (this file), `LEARNING_ENGINE_INTEGRATION.md`,
`STRATEGY_GOVERNANCE.md`. Code, registry and result tables: `research/`. Data snapshot: `research_data/`
(git-ignored).
