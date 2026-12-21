# AI Investor Bot — Implementation Gap Analysis (Step 1)

- **Date:** 2026-12-21
- **Commit:** `87c3a62`
- **Companion document:** [PROJECT_AUDIT.md](PROJECT_AUDIT.md). All evidence and `file:line` references are there.

This document compares the current code with the requirements in roadmap Steps 2–7. It then proposes a prioritised plan.

**Status legend:** ✅ exists and is usable · 🟡 partial or buggy · ❌ missing

---

## 1. Requirement-by-requirement gaps

### Step 2 — Trading Cost Engine

| Requirement | Status | Current state / gap |
|---|---|---|
| Buy and sell fees, configurable rate | 🟡 | Only one global `taker_fee_pct`/`maker_fee_pct` in `StrategyConfig`. Maker fee is never used. Fees are applied inline in 3 places (paper executor, backtester, manual close). |
| Fee per pair or account tier, fee asset | ❌ | No per-pair or per-tier table. No fee-asset (BNB-discount) concept. |
| Best bid, best ask, mid price, spread % | ❌ | No `bookTicker` or `depth` client. No snapshot table. |
| Slippage models (expected vs simulated price) | 🟡 | A fixed symmetric % only. No model abstraction, no depth-based model. |
| Market impact vs liquidity | ❌ | Not implemented. |
| Total cost without double counting | 🟡 | Fees exist, but the backtester double-counts the entry fee. Spread is not separated from slippage. |
| Gross vs net PnL, net return % | 🟡 | `gross_pnl` and `net_pnl` exist on `paper_trades`. The backtest "gross" figure is actually net. |
| Persist cost assumptions and market snapshot per trade | ❌ | Only the fee and slippage amounts are stored. Assumptions are not versioned. Exit costs use the config active at exit time. |
| Reproducible historical assumptions | ❌ | `BacktestRun.fee_model` is a free-text string. |
| DB migrations | ❌ | **There is no migration system** (`create_all` only). **Blocker:** Alembic must be set up first. |
| Unit tests | ❌ | No test infrastructure at all. |

### Step 3 — Cost Engine in backtesting

| Requirement | Status | Gap |
|---|---|---|
| Fees, spread, slippage, impact, net PnL | 🟡 | Fee and fixed slippage only. Entry fee is double-counted. "Gross" is computed from net. |
| Conservative, normal and optimistic scenarios | ❌ | — |
| Report metrics: gross, fees, spread, slippage, impact, total cost, net, PF, win rate, expectancy after costs, max DD | 🟡 | PF/WR/expectancy/DD exist but are net-only with bugs: PF = 0 when there are no losses, DD is realized-only, no per-trade log. |
| Sensitivity analysis and cost break-even | ❌ | — |
| No look-ahead or leakage | ❌ | **The backtester uses unfinished 1D/4H bars with their final values** (up to 23 h of future data). The 1H close is fed as the 1D/4H close. |
| Out-of-sample and walk-forward | 🟡 | The walk-forward is a chronological split with no train step. Its PF average is biased. There is no reserved holdout. |
| Tests with vs without costs | ❌ | — |

> ⚠️ **Cost integration cannot produce trustworthy numbers until the look-ahead in the backtester and in the candle pipeline is fixed.** Net-of-cost figures from a look-ahead-biased backtest would still be invalid.

### Step 4 — Cost Engine in paper trading

| Requirement | Status | Gap |
|---|---|---|
| Market and limit order simulation model | ❌ | Market-like fill at the stale signal price ± fixed %. No order entity. No limit orders. |
| Execution price from bid/ask and depth | ❌ | No order book data. |
| Entry and exit fees, spread, slippage recorded | 🟡 | Fee and slippage only. |
| Realized net PnL on close | ✅/🟡 | Computed, but exit costs come from the current config and the gap fill is optimistic. |
| Unrealized PnL with a documented mark convention | ❌ | Hard-coded `0.0`. |
| Market snapshot preserved at execution | ❌ | — |
| Separation: signals, approved, orders, trades, open and closed positions | 🟡 | There is no "simulated order" stage. WATCHLIST and REJECT signals stay `PENDING` and **can be approved and executed**. There is no EXPIRED status. |
| Stale data blocks entries | ❌ | Freshness is checked only at scan time, not at approval or entry. |
| Missing order book reported | ❌ | — |
| Duplicate orders prevented | ❌ | There is a race condition, and `paper_trades.signal_uid` is not unique. |
| Portfolio risk limits across 4 coins | 🟡 | Max 4 positions and 2% aggregate risk are enforced non-atomically. No cash or notional cap. No correlation limit. |
| No real orders | ✅ | No order client exists. |
| Tests: normal, partial fill, rejected, stale, close | ❌ | — |

### Step 5 — Cost analysis in the Learning Engine

| Requirement | Status | Gap |
|---|---|---|
| Highest-cost symbols, high-slippage conditions, low-volume impact, order-size impact, profitability under conservative costs, gross consumed by costs | ❌ | None exist. The data to support them (cost breakdown, snapshots) does not exist either. |
| Never auto-modify strategy, thresholds or deployment | ✅ | Verified: learning never writes `StrategyConfig`. |
| Recommendations carry evidence, sample size, period, symbols, limitations, confidence and a validation experiment | 🟡 | Proposals have evidence and a sample size but use hard-coded text. Strategy versions are mixed. Feature snapshots contain look-ahead. Proposals duplicate on every run. |

### Step 6 — Dashboard and monthly analytics

| Requirement | Status | Gap |
|---|---|---|
| Trading Cost Overview panel | ❌ | — |
| Performance Overview: gross, net, net return, PF, WR, expectancy, max DD | 🟡 | Exists, but has wrong values: win rate shown ×100, reversed equity chart, fabricated sparklines, PF computed in the browser. |
| Symbol comparison: gross, net, costs, average slippage, closed trades | 🟡 | `/coins` exists. Gross, costs and slippage are missing. It returns 500 when PF is `inf`. |
| Monthly filters: month/year, symbol, strategy version, timeframe | 🟡 | The backend supports version but the UI does not expose it. No timeframe dimension exists anywhere. |
| Monthly gross, net, costs, cost per trade, frequency, wins/losses | 🟡 | Costs per trade are missing. Frequency is distorted. |
| Zero vs unavailable, future months, timezone boundaries | ❌ | Zeros are returned for missing data. Future months show zeros. Boundaries are UTC and inclusive at 23:59:59. |

### Step 7 — Validation and readiness

| Requirement | Status | Gap |
|---|---|---|
| Unit, integration and regression tests | ❌ | No test suites. |
| Migration tests | ❌ | No migrations. |
| Frontend lint and typecheck, production build | 🟡 | tsc ✅, build ✅, **lint ❌ (1 error)**. |
| System validator as evidence | ❌ | Two checks are hard-coded PASS. Another is tautological. |
| Quality gate correctness | ❌ | DD uses the current drawdown instead of the maximum. `inf` causes 500. The forward-day count starts at the wrong time. |
| Runtime environment for validation | ❌ | Docker is not installed on this machine. A PostgreSQL instance is needed for integration tests. |

---

## 2. Issues that must be fixed before Step 2, or the cost work is built on sand

These are pre-existing defects. Fixing them is not part of any roadmap step, but Steps 2–7 depend on them.

| # | Issue | Why it blocks |
|---|---|---|
| F1 | **No migration system** (Alembic) | Step 2 explicitly requires migrations. `create_all` will silently not add the new cost columns. |
| F2 | **No test harness** (pytest + test DB fixture; vitest on the frontend) | Every step requires tests. "Never claim completion without test evidence." |
| F3 | **Forming-candle look-ahead / repainting** (collector → indicators → strategy, feature snapshots, backtester HTF alignment) | Step 3 requires no look-ahead. Cost-adjusted results from a biased backtest are meaningless. |
| F4 | **REJECT/WATCHLIST signals can be approved; approval race; no unique `signal_uid` on trades** | Step 4 requires duplicate prevention and a strict separation of signals and trades. |
| F5 | **`inf` profit factor causes HTTP 500** (gate, learning, analytics) | Any validation run with few trades breaks the API. |
| F6 | **Indicator warm-up** (EMA200, ATR and MACD without `min_periods`; no automatic backfill) | Signals on a fresh install are based on meaningless indicators. |
| F7 | **Quality gate drawdown uses current DD instead of max; hard-coded PASS checks** | Step 7 readiness evidence would be false. |

---

## 3. Decisions needed from the owner before Step 2

1. **SHORT signals on Spot.** The strategy emits SHORT trades, which Binance Spot cannot execute without margin. Options:
   - (a) LONG-only, which matches "Spot trading pairs"
   - (b) keep SHORT as an explicitly labelled hypothetical, excluded from paper PnL
   - (c) model margin borrowing costs, which expands scope

   **Recommendation: (a).**
2. **Historical cost data for backtests.** Binance public endpoints give **current** order book and bookTicker only. Historical depth is not available for free. Proposal:
   - Start recording periodic bookTicker and depth snapshots now.
   - Until enough history exists, backtests use **parametric** spread, slippage and impact models calibrated from those snapshots, with conservative, normal and optimistic presets.
   - All such numbers are labelled *estimated*, never *observed*.
3. **Fee configuration source.**
   - Signed `/sapi` fee endpoints would need an API key, which the safety rules forbid.
   - Proposal: a versioned `fee_schedules` table (pair × tier × maker/taker × fee asset), seeded with Binance's published Regular-tier rates, which the owner enters and confirms.
   - No single hard-coded rate.
4. **Max concurrent positions.** Config enforces 4, while the risk docstring says 2. Which is intended?
5. **Fill-price policy at approval time.** Should a paper entry fill at the **current** market price at approval (recommended: it removes hindsight bias), or at the signal price?
6. **Runtime for validation.** Install Docker Desktop on this machine? Or should tests run against a local PostgreSQL started some other way?

---

## 4. Prioritised implementation plan

Each phase is small, independently verifiable and gated on tests. Nothing here enables live trading.

### Phase 0 — Foundations (prerequisite for Step 2)

1. **Alembic:** a baseline migration generated from the current models, with `init_db` switched to `alembic upgrade head`. *(F1)*
2. **Test harness:**
   - pytest with a disposable PostgreSQL (docker or testcontainers) and factory helpers
   - CI-like `make test`
   - vitest on the frontend for formatters and critical components *(F2)*
3. Fix the frontend lint error so `npm run lint` passes. Re-enable lint in builds once the code is clean.

### Phase 1 — Correctness fixes that invalidate evidence (P0)

4. **Closed-candle discipline:**
   - add an `is_closed` flag (or filter `close_time <= now`)
   - strategy, indicators-for-signals, feature snapshots and the backtester use **closed bars only**
   - HTF alignment uses `close_time <= bar_time`
   - capture the feature snapshot **at signal creation** *(F3)*
5. **Indicator warm-up:**
   - add `min_periods`
   - use Wilder ATR
   - automatically backfill on an empty DB
   - mark warm-up rows null *(F6)*
6. **Approval safety:**
   - only TRADE/STRONG proposals are approvable
   - give non-actionable signals a distinct `approval_status` (`NOT_APPLICABLE`)
   - add an EXPIRED status and an expiry job
   - add `SELECT … FOR UPDATE` plus a unique constraint on `paper_trades.signal_uid`
   - add an idempotency key *(F4)*
7. **Spot direction policy:** applied per decision 1.
8. **Metrics:** finite-safe JSON for PF (`null` + `pf_undefined_reason`), one shared metrics module replacing the 7 copies, true max drawdown. *(F5, F7)*

### Phase 2 — Step 2: Trading Cost Engine (standalone)

9. Public Binance client additions: `bookTicker`, `depth` and `exchangeInfo`, including weight tracking and 418 back-off.
10. New tables, via migrations:
    - `fee_schedules`
    - `market_microstructure_snapshots` (bid, ask, mid, spread, depth levels, source, observed_at)
    - `cost_assumption_sets` (versioned, immutable)
    - `trade_cost_records` (per fill: fee, spread, slippage, impact, each tagged *configured*, *observed* or *estimated*)
11. A `app/costs/` service with pure functions:
    - fee
    - spread (half-spread per side)
    - depth-walk slippage
    - square-root or linear impact model
    - total cost with an explicit no-double-count rule: spread is measured from mid to touch, slippage is from touch to fill
    - gross-to-net PnL
12. A snapshot collector job, plus a read-only `/api/costs/*` API.
13. Unit tests for every formula, with hand-computed fixtures. Document the design in `docs/architecture/TRADING_COST_ENGINE.md`.

### Phases 3–6 — roadmap Steps 3 to 7, in order

- **Step 3:**
  - make the backtester use the cost engine through assumption-set ids
  - run scenario presets
  - add a sensitivity sweep and break-even cost
  - store a per-trade log
  - make the walk-forward real
  - run comparison tests with and without costs
- **Step 4:**
  - add a simulated-order stage and fill at the current bid/ask/depth
  - stale-data and missing-book guards
  - unrealized PnL marked to mid (documented)
  - portfolio snapshot after every state change
  - notional and cash cap
  - tests
- **Step 5:** cost analytics in the learning engine, with strategy-version filtering and deduplicated proposals.
- **Step 6:**
  - fix the frontend contract bugs first: approval queue, win rate ×100, chart order, indicator order, flat gate reports, error envelope, score field
  - remove fabricated sparklines and the static pills
  - then add the cost panels and filters, with zero vs N/A handled correctly
- **Step 7:** full validation and readiness report.

### Lower priority (P2, schedule opportunistically)

- Auth for mutating endpoints (single-user token at minimum)
- TLS in nginx
- `/health` returning 503 on DB failure
- Scheduler jobs off the event loop (`to_thread`)
- Monthly learning cron day
- Shutdown crash
- Unused settings
- Upgrade `next` past the security advisory
- Frontend in compose as a production build

---

## 5. Explicit non-findings (things verified to be safe)

- There is no code path that places real Binance orders. The Binance client uses public `klines` and `time` endpoints only.
- No API keys or withdrawal permissions exist anywhere.
- The Learning Engine and quality gate never modify the active `StrategyConfig` or promote a strategy. `CONSIDER_LIVE` is a stored label with no effect.
- The frontend never computes authoritative PnL for orders. Some display-only aggregates are computed client-side and are listed as violations above.
