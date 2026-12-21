# Step 4 Report — Cost Engine in Paper Trading

- **Branch:** `step-4-paper-costs` (from `2466aa4`, Step 3).
- **Design:** [`TRADING_COST_ENGINE.md` §9](../architecture/TRADING_COST_ENGINE.md#9-paper-trading-integration-step-4)
- **Safety:** paper trading only. No order endpoint, API key or signed request exists. Approvals use the public `GET /api/v3/depth` only. `scan_for_order_capability()` returns no hits; this is tested.

## 1. Decisions taken without the owner

The owner asked for autonomous execution. Each decision below can be overridden.

| Open question | Chosen | Why |
|---|---|---|
| Fill price at approval (gap analysis §3.5) | **Current market at approval**: a fresh order book is captured and walked | Removes the hindsight of filling at the old signal price. This was the recommended option. |
| Cost scenario for paper fills | `NORMAL` | The book is observed, so the multipliers are 1. NORMAL only adds the impact estimate beyond the book. |
| Limit orders | **IOC only.** Non-marketable limits are rejected. | Resting orders would need queue and fill simulation that cannot be validated with public data. |
| Missing or stale book at **entry** | Entry refused, with an explicit code | "Stale market data blocks new entries." |
| Missing or stale book at **exit** | Fallback assumptions, flagged; **never blocks closing** | Blocking an exit would leave risk open. |
| Unrealized PnL | Mark = fresh book mid (≤ 10 min), else the last 1h close (labelled); exit costs not deducted; `null` if no price | Documented convention. Zero is never invented. |

## 2. What was built

| Requirement | Implementation |
|---|---|
| Market and limit simulation, per the documented model | MARKET walks the 50-level book. LIMIT is IOC at or better than the limit. The remainder is cancelled, so partial fills are possible. |
| Execution price from bid/ask and depth | Fresh public depth is captured at approval and walked by the Cost Engine. |
| Entry and exit fees, spread, slippage | Per-leg breakdown on `paper_trades`, plus `trade_cost_records` (`context = PAPER`). |
| All simulated costs recorded | `paper_orders.cost_record_id` → `trade_cost_records`, with links to the snapshot, assumption set and fee schedule. |
| Realized net PnL on close | `gross` (at mid) − fees − spread − slippage − impact. The identity with fill prices is tested. |
| Unrealized PnL with a documented mark | `GET /api/trading/positions`. The portfolio snapshot now includes it; it used to be hard-coded to 0. |
| Snapshot and assumptions preserved at execution | Snapshot id and age, assumption set id, fee schedule id and warnings are stored on every order and cost record. |
| Strict stage separation | `signals` → approval → `paper_orders` (new) → `paper_trades` → open/closed. `GET /api/trading/pipeline` reports the counts. |
| Rejected and watchlist signals never counted as executed | Tested through the pipeline counts. |
| Stale data blocks entries | `STALE_DATA` (candles) and `STALE_ORDER_BOOK` (snapshot older than 600 s). |
| Missing order book reported | `NO_ORDER_BOOK` at entry. At exit, `FALLBACK_ASSUMED` with an `NO_ORDER_BOOK` / `STALE_SNAPSHOT` warning. |
| Duplicate orders prevented | Advisory lock, row locks, the partial unique index (one filled ENTRY and EXIT per signal; rejected attempts can be retried), and `UNIQUE(signal_uid)` on trades. |
| Portfolio limits across the 4 coins | Max positions, per-trade risk, 2 % aggregate risk, no averaging, and **new: virtual cash (no leverage)** at approval and again at the actual fill price. |
| No real orders | Unchanged; tested. |

**Exit checking is fixed.** It used to look at **only the latest candle**, so a stop hit an hour earlier could be missed, and the bar containing the entry could trigger on prices from before the entry. It now scans:

- snapshot mids for the rest of the entry hour, then
- every 1h bar from the next hour on.

It uses the same gap and stop-first rule as the backtester (`app/strategy/exit_rules.py`).

**Migration 0005:**

- new table `paper_orders`
- 15 nullable cost columns on `paper_trades`
- index `uq_paper_order_filled`
- foreign key `fk_paper_trades_cost_assumption_set`

**API:**

- new `GET /api/trading/orders`, `/positions` and `/pipeline`
- `POST /signals/{uid}/approve` now accepts `order_type` and `limit_price`, and returns `order_uid`, `order_status`, `entry_mid` and `entry_costs`
- `/trades` gains `gross_pnl`, `total_costs`, the per-leg `costs` and the order uids

Existing keys are unchanged.

## 3. Evidence

- **pytest:** **153 passed** (126 before Step 4, plus 25 in `test_paper_execution.py`, plus 2 new tests in `test_approval.py`). The portfolio-limit tests were rewritten for the 4 supported coins, because they previously used XRP and ADA.
- **Migrations:** `alembic check` reports no drift; downgrade to 0004 and upgrade again works; migration 0005 applied on the live stack.
- **pyflakes:** the new and changed files are clean. `app/` went from 24 warnings to 20, because Step 4 removed four dead imports.

### Required test categories

| Category | Tests |
|---|---|
| Normal execution | Hand-computed: 10 units on asks 100.05/100.06 give VWAP 100.055, spread 0.5, slippage 0.05, fee 1.00055. |
| Partial fills | A thin book gives 5 of 10 filled; planned risk is scaled. An IOC limit is capped at the limit. |
| Rejected simulated orders | Stale book, price beyond the stop or target, non-marketable limit, insufficient cash at the fill price, and a retry after the data becomes fresh. |
| Stale data | Stale candles and a stale book both block entries. |
| Position closure | TP using the observed book shape recentred on the target; SL gap at the open with a flagged fallback; the entry bar ignored; an intra-hour snapshot triggering the stop; manual close on the live book; concurrent exit paths closing once. |

### Mutation tests

Each code change below was applied, the tests were run, and the code was restored.

| Mutation | Result |
|---|---|
| Stale candles allowed | caught |
| Stale book allowed | caught |
| Price beyond the levels allowed | caught |
| Executor cash check removed | caught, after adding the fill-price cash test |
| Risk-manager cash check removed | caught |
| Snapshot window widened | caught |
| Entry-bar look-back | caught |
| Exit at the current price instead of the trigger | caught |
| Gross computed at fill prices (double count) | caught |
| Exit row lock removed | **not caught on its own.** The unique index on EXIT orders still prevents a double close; this is intended, as two layers of protection. |

### Live run with real Binance data

The run used the disposable test DB.

**BTCUSDT**

| Item | Value |
|---|---|
| Mid | 45,632.735 |
| Fill | 45,634.79, fully filled |
| Spread | 0.0005 |
| Impact (estimated) | 0.22 |
| Fee | 5.00 |

The mark came from `ORDER_BOOK_MID`. An immediate manual close cost **10.45 USDT**, about **0.21 R** at a 1 % stop. The identity holds to 3e-9.

**SOLUSDT** was **rejected**: `Insufficient virtual cash: position 5010 > available 4995`. See finding 1.

The Docker stack runs migration 0005. `/pipeline`, `/orders`, `/positions` and `/check-exits` return HTTP 200. Approving a NOT_ACTIONABLE signal returns 409.

## 4. Findings for the owner

1. **On Spot without leverage, the risk model cannot hold four positions.** At 0.5 % risk, a stop distance of d % needs a notional of 0.5/d × equity:
   - 50 % of equity at a 1 % stop
   - about 70 % at the strategy's typical 0.6–0.8 % ATR stops

   Usually only **one or two positions fit**, not four. The new cash check enforces this honestly; before, the portfolio could have held more than 100 % of equity in notional. Options:
   - accept it
   - lower the risk per trade
   - use wider stops

   These are strategy decisions and were not changed here.
2. **Costs per trade are about 0.2 R** at these stop widths. This is consistent with the Step 3 finding that v1 has no edge after costs.
3. **Exit timing has 1h resolution** after the entry hour, and 5-minute snapshot resolution inside it. A stop that is touched and recovers within the hour is still caught by the bar's high and low, but the fill reference is the stop level or the gap open, not the exact tick.

## 5. Not done in Step 4

These are by design.

- Resting limit orders and queue position.
- Moving paper fees from `StrategyConfig.taker_fee_pct` to `fee_schedules` everywhere. Paper and backtest fills now use `fee_schedules`; the config fields remain but are no longer used by the executor.
- Dashboard display of orders, costs and marks (Step 6).
