# Strategy Governance (Phase 10, lifecycle design)

Date 2026-12-22. **Design proposal; no code in the application was changed and nothing was activated.**
It defines the states a strategy can be in, the evidence needed to move between them, and who decides.

## 1. Lifecycle

```
 IDEA -> REGISTERED -> DEVELOPED -> VALIDATED(contaminated) -> SHADOW -> PAPER -> (LIVE-SMALL -> LIVE)
            |              |                 |                    |         |
            +--------------+-----------------+--------------------+---------+--> RETIRED (kept in the ledger)
```

| State | Meaning | Entry requirement | Who decides |
|---|---|---|---|
| IDEA | a written rationale | none | anyone |
| REGISTERED | exact rule, grid, decision rules in the trial ledger | written **before** any backtest; budget available | researcher |
| DEVELOPED | results on tier D for every registered configuration | all runs logged, including failures | automatic |
| VALIDATED (contaminated) | one look on V and H | passed the shortlist rule; look budget available | researcher, logged |
| SHADOW | frozen spec replayed on forward bars by a read-only script; no orders, no effect on the account | status PASS or INCONCLUSIVE with a written reason; a pre-registered look schedule and falsification rule | **owner** |
| PAPER | simulated orders in the application next to the active strategy | shadow results inside the pre-registered band at a scheduled look; implementation reviewed and tested | **owner** |
| LIVE-SMALL / LIVE | real orders | out of scope of this program; see `docs/live-trading-security.md` | **owner** |
| RETIRED | no longer evaluated | falsification rule hit, or owner decision | owner |

No state change is automatic. The application's auto-approval covers paper signals of the *active* strategy only.

## 2. Shadow evaluation (tier F)

- **Frozen spec**: parameters, code hash (the `spec_hash` in the ledger) and data conventions cannot change. A
  change creates a new strategy with a new trial number and a new shadow clock.
- **Mechanics**: a separate script reads closed candles after the snapshot end (read-only SQL or public klines),
  appends them to a forward file with a hash, and runs the same `research/engine.py` from the frozen state. It
  writes one line per scheduled look to the ledger. The research code used for development never opens forward
  files.
- **Schedule** (registered in advance): looks at 3, 6, 12, 18 and 24 months after the freeze. No other looks.
  Monitoring of *operational* health (did the script run, are the data complete) is allowed at any time and must
  not display PnL.
- **Falsification rule** (registered in advance, per candidate): retire if at a scheduled look
  (a) cumulative net return is below the 5th percentile of the stationary-bootstrap distribution implied by the
  development and validation daily returns for the same number of days, or
  (b) max drawdown exceeds 1.5 x the worst drawdown seen in D and V, or
  (c) for an add-on: the combined book's Sharpe is below v12's by more than 0.3 over at least 12 months.
- **Confirmation rule**: a candidate may be proposed for PAPER when, at a scheduled look of at least 12 months, net
  return is positive at CONSERVATIVE costs and none of the falsification conditions is met. This is not proof of an
  edge (a Sharpe of 1 needs about 2.7 years for a one-sided 5 % test); it is the minimum for spending paper capacity.

## 3. Rules for the active strategy (v12)

- v12 is a paper trial with modest evidence (`EXISTING_STRATEGY_AUDIT.md` 3.2). It gets the same falsification
  rule: its researched ranges are max drawdown -29 % (D) and -18 % to -23 % (2023-26); the quality gate's 10 % limit
  does not match and should be reconciled by the owner.
- Its forward record starts at `ledger_start = 2026-12-22`. Scheduled looks: the same 3 / 6 / 12 / 18 / 24 months.
- Known execution gaps between research and live (fill up to about 70 minutes after the close, no trim, shorts
  priced on spot, NORMAL costs in paper) should be closed or measured before the paper record is compared with the
  backtest. This program measured one of them: a +1 h delay (see `EXPERIMENT_RESULTS.md`, benchmark section).

## 4. Trial and look budgets

- One ledger, never reset. N today = 308 (274 prior + 34). Feature tests so far: 40. Validation looks of this
  program: see `EXPERIMENT_RESULTS.md`.
- Each new research program states its budget in advance and stops when it is used.
- V and H are contaminated and spent. A new program may use them only for replication looks, and each look lowers
  their remaining value; the forward tier is the only place where a strategy can earn real out-of-sample evidence.

## 5. Change control

| Change | Classification | Needs |
|---|---|---|
| Parameter, rule or universe of a strategy | new strategy | new ledger entry, full lifecycle |
| Sizing or risk limit of an active strategy | strategy change | owner decision, logged, shadow clock restarts for comparisons |
| Cost assumption | calibration | logged; all open comparisons recomputed |
| Bug fix in a strategy's implementation | fix | rerun the same spec, log both results; no new trial unless behaviour changes materially |
| Data correction | data event | new snapshot and manifest hash; results recomputed and logged |

## 6. Records that must exist for any strategy beyond DEVELOPED

Frozen spec and hash; data manifest hash; the registered grid and every configuration's result; benchmark
comparison; cost and delay stress; random-entry baseline; deflated Sharpe with the cumulative N; the validation
look; the shadow schedule and falsification rule; the owner's decision and date. `EXPERIMENT_RESULTS.md` and
`research/registry/trials.jsonl` hold these for the candidates of this program.

## 7. Roles

- **Researcher (agent)**: registers, runs, reports; may recommend; may not activate, promote or edit a live rule.
- **Application automation**: collects data, runs the active strategy in paper, monitors health.
- **Owner**: every state change from SHADOW onward, every strategy rewrite, every budget extension.
