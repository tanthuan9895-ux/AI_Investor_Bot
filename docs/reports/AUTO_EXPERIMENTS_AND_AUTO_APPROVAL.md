# Auto-approved experiments and paper signal auto-approval (2026-12-21)

Owner decisions (2026-12-21):
1. Learning experiments are approved automatically: they are backtests only. When a rule is
   validated, the bot proposes a strategy rewrite; the owner decides. The active strategy is
   never changed automatically.
2. PAPER signals that pass every check are approved automatically.

## 1. Experiments (`app/learning/experiments.py`, migration 0009)

- A learning proposal with a whitelisted spec (stop ATR multiplier / timeframe, min R:R, score
  thresholds, min volume ratio, allow_short) becomes `AUTO_APPROVED` (reviewer
  `auto:experiment-policy`). Anything else stays `PENDING` for the owner.
- Each Sunday 01:00 UTC (or `POST /api/learning/experiments/run`) up to 3 experiments run:
  candidate = active version + overrides, stored with role `CANDIDATE`, `is_active=false`
  (a DB check constraint refuses an active candidate).
- Development: rolling walk-forward (3 months train / 1 month test) on all 4 symbols,
  CONSERVATIVE costs, pooled out-of-sample trades. Needs >= 100 trades, net > 0, PF >= 1.2,
  expectancy above baseline, >= 3 profitable symbols.
- Holdout: last 60 days, touched only if development passed. Needs >= 20 trades, net > 0, PF >= 1.
- VALIDATED → a `STRATEGY_REWRITE` proposal (PENDING) for the owner. Nothing is activated.
- Live code and the backtester share the rules in `app/strategy/rules.py`.

## 2. Paper signal auto-approval (`app/strategy/auto_approval.py`)

- Every 5 minutes (after the scan). `PAPER_AUTO_APPROVE=false` restores manual approval.
- Newest pending signal per symbol is submitted to the unchanged `approve_signal` path (risk
  limits, cash, fresh data, order book simulation). Older ones become `SUPERSEDED`.
- A signal whose simulated entry was rejected 3 times becomes `REJECTED`.

## Live results (2026-12-21)

- First pass: 3 superseded, BTCUSDT and BNBUSDT SHORT executed as USDM_PERP paper trades,
  ETHUSDT and SOLUSDT rejected by the risk check (insufficient virtual cash).
- Experiment #1 (stop 2.5 x ATR 4h on v2), dev 2026-02-01 → 2026-10-22:

| CONSERVATIVE OOS | Trades | Net USDT | PF | Win % | Exp. R |
|---|---|---|---|---|---|
| Baseline v2 | 613 | -8,802.76 | 0.65 | 33.9 | -0.296 |
| Candidate v3 | 77 | -84.69 | 0.96 | 35.1 | -0.023 |

  Verdict INCONCLUSIVE (77 < 100 trades; also net < 0, PF < 1.2, only 2 symbols positive).
  Holdout untouched. v2 stays active; v3 is an inactive candidate.
  Reading: the wider stop cuts cost per R sharply and moves expectancy close to zero, but it
  is not an edge yet.

Tests: backend 289 passed; frontend tsc, lint and vitest (22) passed.

## 3. Position cap 25% of equity (owner decision, 2026-12-21; migration 0010)

- New column `strategy_configs.max_position_pct` (NULL = no cap). Strategy v4 = v2 + cap 25%,
  active; v2 inactive. Risk per trade is still 0.5% of equity; when the stop is tight the
  position is capped at 25% of equity, so that trade risks less than 0.5%.
- Live trade plan and backtest sizing share the rule (`app/strategy/rules.py`,
  `app/costs/backtest.apply_costs(max_position_pct=...)`). R is measured on the actual risk.
- The 2 trades opened before the change (BTC, BNB SHORT on v2) keep their size.

Backtest 2026-02-01 → 2026-12-20, net USDT (max drawdown %), same trades as v2:

| Symbol | v2 NORMAL | v4 NO_COSTS | v4 NORMAL | v4 CONSERVATIVE |
|---|---|---|---|---|
| BTCUSDT | -2,624 | +665 (4.1) | -873 (14.3) | -1,459 (19.1) |
| ETHUSDT | -1,853 | +233 (5.9) | -1,055 (12.9) | -1,558 (16.6) |
| SOLUSDT | -2,283 | +349 (6.8) | -1,191 (18.3) | -1,789 (23.2) |
| BNBUSDT | -2,777 | +659 (4.2) | -971 (13.0) | -1,596 (18.3) |

The cap reduces losses and drawdown (22–34% → 13–18%) because positions are smaller; it does
not create an edge. Costs still exceed the gross profit.
