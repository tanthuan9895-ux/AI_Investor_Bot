# Trading Cost Engine — Design (Step 2)

- **Status:** implemented as a standalone engine
- **Branches:** `step-2-cost-engine` (engine), `step-3-backtest-costs` (backtest integration), `step-4-paper-costs` (paper trading)
- **Integration:** backtesting since Step 3 (§8); paper trading since Step 4 (§9).

## 1. Goals and non-goals

**Goals**

- One place computes every execution cost of a simulated order: fee, spread, slippage and market impact. It also computes gross and net PnL.
- Every number carries its **provenance**. A reader can always tell configured inputs apart from observed market data and from estimates.
- Results are reproducible. The assumptions behind them are immutable, versioned rows, and each result references the market snapshot it used.
- Supports BTCUSDT, ETHUSDT, SOLUSDT and BNBUSDT, and the 1h, 4h and 1d strategy timeframes.

**Non-goals**

- Placing orders. The engine uses only the public endpoint `/api/v3/depth` (its first level is the best bid/ask, so `bookTicker` is not needed). No API key and no signed request exist.
- Deciding whether a passive limit order would have filled. That is a fill-simulation question for Step 4. The engine prices a passive limit order *assuming* it fills, and flags the result as an assumption.
- Fetching account-specific fee rates. Binance only exposes those through signed `/sapi` endpoints, which the safety rules forbid. Fees are **configuration** instead.

## 2. Provenance vocabulary

Every cost component and every price input is tagged with one of these values:

| Tag | Meaning | Example |
|---|---|---|
| `CONFIGURED` | Entered by the owner in a versioned table | fee rates, BNB discount |
| `OBSERVED` | Read directly from a stored Binance public-data snapshot | best bid/ask, depth levels |
| `DERIVED_FROM_OBSERVED` | Deterministically computed from observed data | half-spread, depth-walk slippage |
| `ESTIMATED` | Model output with free parameters | square-root market impact |
| `ASSUMED` | Fallback parameter used because observed data is missing | fixed spread or slippage in bps; a hypothetical exit mid |
| `NOT_APPLIED` | Component is zero by construction | impact with `k = 0`; slippage of a passive limit |
| `UNAVAILABLE` | Component could not be computed and is reported as 0 with a warning | impact without candle volume data |

Each estimate also returns a list of **warnings**, for example:

- `NO_ORDER_BOOK`
- `STALE_SNAPSHOT`
- `INSUFFICIENT_DEPTH`
- `FEE_SCHEDULE_UNCONFIRMED`
- `NO_VOLUME_DATA`
- `LIMIT_NOT_REACHED` (marketable limit only partly fillable within its price)
- `ASSUMED_FULL_FILL` (passive limit)
- `EXIT_PRICE_ASSUMED` (round-trip exit at a caller-supplied target mid)
- `MID_FROM_LAST_CLOSED_CANDLE` (no snapshot: mid taken from the last closed candle close)

Missing data is always reported explicitly, never silently filled in.

## 3. Cost decomposition (no double counting)

Notation for one order of quantity `Q`:
- `M` is the mid price, `(bid + ask) / 2`.
- `T` is the touch price: best ask for a BUY, best bid for a SELL.
- `s` is the side sign: +1 for a BUY, −1 for a SELL.

Each component is measured over a **disjoint price segment**:

```
mid M ──spread──▶ touch T ──slippage──▶ VWAP of depth walk ──impact──▶ simulated price P
```

| Component | Formula (quote currency, ≥ 0 for crossing orders) | Price segment |
|---|---|---|
| Spread cost | `s·(T − M)·Q_filled` | mid → touch |
| Slippage cost | `s·(VWAP − T)·Q_filled` | touch → visible-book VWAP |
| Market impact | `max(0, I_model − slippage)`, where `I_model = k·σ·√(N/V)·N` | beyond the visible book only |
| Fee | `fee_rate × P × Q_filled` | executed notional |

The scenario's `spread_multiplier` and `slippage_multiplier` scale the observed spread and slippage components (CONSERVATIVE uses 1.5×).

**Where `M` comes from**, in order: the newest stored snapshot observed at or before the pricing time (never a later one); else the caller's `reference_mid`; else the close of the last closed candle of the chosen timeframe. The last two are tagged `ASSUMED` with `NO_ORDER_BOOK`, and the fallback half-spread / slippage bps are used.

**Hypothetical exits** (`/round-trip`): the observed book is recentred on the target mid, keeping its relative shape (spread and depth in bps, base quantities). The mid is tagged `ASSUMED` and `EXIT_PRICE_ASSUMED` is raised.

How the components fit together:

- The simulated fill price is `P = M + s·(spread + slippage + impact) / Q_filled`.
- **Impact** is only the part of the model estimate that is *not already* explained by walking the visible order book. Any slippage the book walk has already produced is never counted a second time as impact.
- **Identity, checked in tests:** for a round trip with entry mid `M_e` and exit mid `M_x`,
  - `gross_pnl = (M_x − M_e)·Q` (frictionless, at mid)
  - `net_pnl = gross_pnl − Σ all cost components on both legs`
  - `net_pnl = (P_exit − P_entry)·Q − fees` must hold.

### Market impact model

Square-root law: `I_bps = k · σ_bar · √(N / V_bar)`.

| Symbol | Meaning |
|---|---|
| `N` | order notional |
| `V_bar` | average quote volume per bar of the chosen timeframe (last 20 closed bars) |
| `σ_bar` | standard deviation of log returns per bar (last 20 closed bars) |

The timeframe (1h, 4h or 1d) selects which candle series supplies `σ` and `V`. The coefficient `k` comes from the assumption set. The output is always tagged `ESTIMATED`.

### Order types

| Order | Liquidity | Pricing |
|---|---|---|
| MARKET | taker | full depth walk |
| LIMIT, marketable (crosses the touch) | taker | depth walk capped at the limit price. The remainder is reported as `unfilled_qty` and is not priced. |
| LIMIT, passive | maker | price = limit price. Spread cost = `s·(L − M)·Q`, which can be **negative**: a price improvement versus mid. Slippage and impact are 0. Flagged `ASSUMED_FULL_FILL`. |

### Partial depth

If the visible book (stored top 50 levels) cannot fill `Q`:
- `filled_qty` and `unfilled_qty` are reported.
- Costs are computed for `filled_qty` only.
- The warning `INSUFFICIENT_DEPTH` is raised.

The engine never invents liquidity.

### Fees

- `fee_rate` is the `maker_rate` or `taker_rate` from the fee schedule in effect at the order's timestamp, for that symbol and account tier.
- With `pay_fees_in_bnb = true` in the assumption set, `fee_rate × (1 − bnb_discount_rate)` applies and the fee asset is `BNB`.
- Otherwise Binance charges the fee in the **received asset**: base asset on a BUY, quote asset on a SELL. The engine reports:
  - the fee asset
  - the fee amount in that asset
  - the quote-currency value used for PnL
- A BNB amount is reported only when a BNB price is supplied. Otherwise it is null; it is never guessed.

## 4. Data model (migration `0003`)

All money and price columns in the new tables are `NUMERIC`, and the engine computes in `Decimal`.

### `fee_schedules` — versioned, `CONFIGURED`

| Column | Notes |
|---|---|
| `symbol` | NULL = default for all symbols |
| `account_tier` | e.g. `REGULAR` |
| `maker_rate`, `taker_rate` | fractions; 0.001 = 0.1 % |
| `bnb_discount_rate` | fraction |
| `effective_from`, `effective_to` | lookup picks the row in effect at time `t`, preferring the symbol-specific row over the default |
| `source` | free text |
| `is_confirmed` | `false` → warning `FEE_SCHEDULE_UNCONFIRMED` |

Rows are never updated in place. A change of rate means closing the old row (`effective_to`) and inserting a new one.

**Seed data:** Binance.com Regular-tier spot rates, 0.1 % maker / 0.1 % taker with a 25 % BNB discount. These figures come from third-party reports on 2026-12-21 and are **not confirmed against Binance's official fee page**, so the seed has `is_confirmed = false` until the owner confirms it.

### `cost_assumption_sets` — immutable, versioned

| Column | Notes |
|---|---|
| `name`, `version`, `scenario` | scenario is `OPTIMISTIC`, `NORMAL` or `CONSERVATIVE` |
| `params` | JSON: `pay_fees_in_bnb`, `spread_multiplier`, `slippage_multiplier`, `impact_k`, `fallback_half_spread_bps`, `fallback_slippage_bps`, `max_snapshot_age_seconds`, `account_tier`, `impact_lookback_bars` |
| `params_hash` | SHA-256 of canonical JSON. A test verifies the stored hash matches the params, so silent edits are detectable. |

Seeded `v1` scenarios:

| Param | OPTIMISTIC | NORMAL | CONSERVATIVE |
|---|---|---|---|
| fees paid in BNB (−25 %) | yes | no | no |
| spread multiplier | 1.0 | 1.0 | 1.5 |
| slippage multiplier | 1.0 | 1.0 | 1.5 |
| impact k | 0 (off) | 0.5 | 1.0 |
| fallback half-spread (bps) | 0.5 | 1.0 | 2.0 |
| fallback slippage (bps) | 0.5 | 2.0 | 5.0 |
| max snapshot age (s) | 600 | 600 | 600 |

The fallback values are **uncalibrated placeholders**. They are used only when no order book snapshot exists, and they are always tagged `ASSUMED`. Step 3 will calibrate them from the recorded snapshots; `GET /api/costs/snapshots/{symbol}/stats` already provides the inputs.

### `market_snapshots` — `OBSERVED`

| Column | Notes |
|---|---|
| `symbol`, `observed_at`, `source` | |
| `best_bid`, `best_ask`, `bid_qty`, `ask_qty` | |
| `mid`, `spread_bps` | |
| `bids`, `asks` | JSON, top 50 levels as `[price, qty]` strings |
| `last_update_id` | |

A scheduler job captures a snapshot for every symbol every 5 minutes from `/api/v3/depth?limit=50`. The cost is weight 5 per symbol per 5 minutes, far below Binance's 6000/min weight limit.

### `trade_cost_records` — one row per priced order leg

In Step 2 only `POST /estimate` with `record: true` writes rows (`context = ESTIMATE`). Steps 3 and 4 will write one row for each simulated fill.

| Group | Columns |
|---|---|
| Context | `context` (`ESTIMATE` / `BACKTEST` / `PAPER`), `ref_type`, `ref_id`, `leg` (`ENTRY` / `EXIT`) |
| Order | `symbol`, `side`, `order_type`, `liquidity`, `quantity`, `filled_qty`, `unfilled_qty` |
| Prices | `mid`, `touch`, `vwap`, `simulated_price`, `notional` |
| Fee | `fee_rate`, `fee_asset`, `fee_amount_asset`, `fee_quote` |
| Costs | `spread_quote`, `slippage_quote`, `impact_quote`, `total_cost_quote` |
| Provenance | `provenance` (JSON, per component), `warnings` (JSON) |
| References | `snapshot_id`, `assumption_set_id`, `fee_schedule_id` (foreign keys, so every number can be traced back to its inputs) |

## 5. Code layout

```
src/app/costs/
  engine.py      pure functions, no I/O: fee, depth walk, spread/slippage/impact split, round-trip PnL
  service.py     DB/Binance I/O: resolve fee schedule, assumption set, latest snapshot; capture snapshots
  params.py      canonical v1 scenario params, params_hash, params -> engine Assumptions
                 (input/output dataclasses live in engine.py; API request models in api/costs.py)
src/app/api/costs.py      read-only + estimate endpoints
src/alembic/versions/0003_trading_cost_engine.py
src/tests/test_cost_engine.py, test_cost_service.py
```

## 6. API (prefix `/api/costs`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/fee-schedules` | all fee rows, with their confirmation status |
| GET | `/assumption-sets` | scenarios, with params and hash |
| GET | `/snapshots/{symbol}?limit=&levels=` | stored order book snapshots (top of book; `levels=true` adds depth) |
| GET | `/snapshots/{symbol}/stats?hours=` | spread bps mean / median / p95 / max and average touch depth over a window, used for calibration |
| POST | `/snapshots/capture?symbol=` | capture snapshots now, for one or all symbols (public data) |
| POST | `/estimate` | price one order leg. Body: `symbol`, `side`, exactly one of `quantity` / `notional_quote`, `order_type`, `limit_price?`, `scenario` or `assumption_set_id`, `timeframe`, `at?`, `reference_mid?`, `record?`. |
| POST | `/round-trip` | entry + exit legs → gross, cost breakdown, net PnL, net return %. Takes hypothetical exit mid prices. |

Every endpoint is read-only with respect to trading. `/estimate` and `/round-trip` do not create trades.

**Reproducing a past estimate:** call `/estimate` with the same `at` and the `assumption_set_id` from the original result's `refs`. Fee schedules are picked by effective date at `at` and snapshots strictly at or before `at`, so later rates, snapshots or assumption versions do not change the result (covered by `test_historical_estimate_is_reproducible`).

Errors return `{"detail": "<CODE>: <message>"}` (same string shape as the rest of the API): 400 bad symbol/timeframe/request, 422 schema validation, 404 unknown assumption set, 503 no fee schedule or no market data, 500 tampered assumption set.

## 7. Known limitations

- **Historical order books are not available from Binance public data.** Backtests before snapshot recording began must rely on `ASSUMED` fallbacks or on calibrated models. Results will say which one was used.
- **The square-root impact coefficient `k` is not calibrated.** Impact is therefore an order-of-magnitude estimate, tagged `ESTIMATED`.
- **A depth-50 snapshot is a point-in-time view.** Liquidity can change between the snapshot and the simulated fill. The snapshot's age is reported, and `STALE_SNAPSHOT` is raised past `max_snapshot_age_seconds`.
- **Fee tiers above Regular, and promotional zero-fee pairs, are not modelled** until the owner adds rows for them.
- **Snapshot storage grows without a retention policy.** Four symbols × 50 levels every 5 minutes is about 1,150 rows a day (a few MB). A retention/thinning job is not part of Step 2.
- **Impact uses candle data stored as float.** σ and V are converted to `Decimal` at the boundary; they are model inputs, so float precision there does not affect the exact Decimal accounting of fees, spread and slippage.

## 8. Backtest integration (Step 3)

Code: `src/app/costs/backtest.py` (pure) and `src/app/quality_gate/backtester.py`.

**Two passes.**

1. `_simulate_bars` replays the strategy bar by bar and emits cost-free **trade paths**:
   - Entry is at the close of the signal bar, which is the decision time.
   - Exits are checked from the next bar on.
   - If price opens through the stop or target, the exit is at the bar **open** (`SL_GAP` / `TP_GAP`). If both levels fall inside one bar, the stop is taken first.
   - Positions still open at the end exit at the last close (`END_OF_DATA`).
   - SHORT signals are skipped unless `allow_short` is set, the same as live.
   - Paths never depend on costs.
2. `apply_costs` sizes and prices those **identical** paths under each scenario: `NO_COSTS`, `OPTIMISTIC`, `NORMAL` (primary) and `CONSERVATIVE`. The difference between scenarios is therefore only the cost model.
   - Size is `equity × risk% / |entry − stop|`, compounding on each scenario's own equity. Gross PnL can therefore differ slightly between scenarios.

**How each leg is priced.**

- Legs use `book=None`, because historical order books do not exist.
- The reference price (bar close, stop or target level, or gap open) is the mid, tagged `ASSUMED`.
- Spread and slippage come from the scenario's fallback bps (`ASSUMED`).
- Impact is `ESTIMATED` from 1h candles that had **closed** by the fill time.
- Fees come from the fee schedule in force at the fill time.
- Exits for SL, TP and end of data are priced as taker MARKET orders. This is a conservative choice: a TP resting as a limit order would pay maker fees.

**Report** (`backtest_runs.cost_report`, `GET /api/quality-gate/backtests/{id}/cost-report`):

- Per scenario:
  - gross PnL, fees, spread, slippage and market impact estimate
  - total cost, net PnL and net return %
  - PF, win rate, expectancy (quote and R) and max drawdown, all after costs
  - average round-trip cost in bps and costs as a % of gross
- The assumption set id, version and `params_hash`, and the per-trade net and R values.
- The primary scenario's trade log.
- Every leg of every cost scenario is stored in `trade_cost_records` with `context = BACKTEST` and `ref_id = "{run}:{scenario}:{trade}"`.

Drawdown is **marked to market** at every held bar's close: sunk entry costs plus the move of the reference price. Realized results are included as well.

**Sensitivity.**

- Sweeps around NORMAL:
  - fee multiplier 0, 0.5, 1, 1.5, 2 and 3
  - per-side slippage 0, 2, 5, 10, 20 and 50 bps
- **Break-even:** every cost component is scaled by λ (λ = 0 means no costs, λ = 1 means NORMAL). λ\* is found by bisection where net PnL = 0, which is exactly where PF = 1. It is reported with the round-trip cost in bps at λ\*.
- Statuses: `NO_GROSS_EDGE` (loses even at λ = 0), `EDGE_LOST_AT_BASE_COSTS` (λ\* < 1) and `EDGE_SURVIVES_BASE_COSTS` (λ\* > 1).

**Walk-forward.**

- Out-of-sample test windows are contiguous and non-overlapping. The roll is by the test length; previously it rolled by the train length, which left untested gaps.
- Each test window is preceded by its own in-sample window.
- No parameters are fitted, because the strategy version is fixed. The in-sample run is a reference only.
- The pooled OOS result sums the windows. PF and R-expectancy come from the pooled per-trade values, not from averaging window PFs.
- A failing window fails the whole run.

## 9. Paper trading integration (Step 4)

Code: `src/app/strategy/paper_executor.py`, `marks.py`, `exit_rules.py` (shared with the backtester), `risk_manager.py` and `src/app/api/trading.py`. Migration `0005`.

### Stages (kept separate)

| Stage | Where it lives | How it is counted |
|---|---|---|
| Signals generated | `signals` | All rows, broken down by score class |
| Signals approved | `signals.approval_status = APPROVED` | Set only after a trade exists |
| Orders simulated | `paper_orders` | `ENTRY` / `EXIT`; status `FILLED` / `PARTIALLY_FILLED` / `REJECTED` |
| Paper trades executed | `paper_trades` | Only filled entry orders create one |
| Open / closed positions | `paper_trades.status` | `OPEN` / `CLOSED_*` |

`GET /api/trading/pipeline` returns these counts.

- WATCHLIST, REJECT, rejected, expired and not-actionable signals never create orders or trades.
- `GET /api/trading/orders` lists simulated orders, including rejected attempts with `reject_code` and `reject_reason`.
- `GET /api/trading/positions?state=open|closed` lists positions.

### Entry model

**1. Price.** The approval endpoint first captures a **fresh public order book** (`/api/v3/depth`, 50 levels).

- Execution uses the newest stored snapshot at approval time, which is the current market, not the stale signal price.
- If the capture fails, the newest stored snapshot is used. It still has to pass the freshness rule below.

**2. Order types.** All orders are **immediate-or-cancel (IOC)**. Resting orders are not simulated.

| Order | Behaviour |
|---|---|
| `MARKET` | Walks the visible book. |
| `LIMIT` | Fills only levels at or better than the limit. |
| `LIMIT` that does not cross the touch | Rejected: `LIMIT_NOT_MARKETABLE`. |

- When the book is too thin, the unfilled remainder is cancelled and the order becomes `PARTIALLY_FILLED`.
- The trade then opens with the filled quantity. `requested_quantity` keeps the plan, and `planned_risk_usdt` is scaled to the filled quantity.

**3. Costs.** Costs use the `NORMAL` assumption set and the fee schedule in force.

- The book is observed, so spread and slippage are `DERIVED_FROM_OBSERVED`.
- Impact is `ESTIMATED` from 1h candles, and only its excess over slippage is counted.

**4. Safeguards.** Each one records a `REJECTED` order and leaves the signal `PENDING`, so it can be retried.

| Code | Rejected when |
|---|---|
| `STALE_DATA` | 1h candles are stale (same rule as signal generation) |
| `NO_ORDER_BOOK` | no snapshot exists |
| `STALE_ORDER_BOOK` | the newest snapshot is older than `max_snapshot_age_seconds` (600 s) |
| `PRICE_BEYOND_LEVELS` | the mid is already at or beyond the stop or target |
| `NO_FILL` | nothing fills at or better than the limit |
| `INSUFFICIENT_CASH` | the actual fill notional plus fee exceeds available virtual cash |

**5. Duplicates.** Three layers stop a signal from being executed twice:

- the approval advisory lock plus a row lock
- the partial unique index `uq_paper_order_filled`: one filled `ENTRY` and one filled `EXIT` per signal, while rejected attempts are unlimited
- `UNIQUE(paper_trades.signal_uid)`

### Portfolio limits (across all four coins)

Checked before execution:

- max concurrent positions (4)
- per-trade risk ≤ 0.5 % of equity
- aggregate planned open risk ≤ 2 % of equity
- minimum R:R
- no second position on the same symbol and direction
- **Spot cash:** `position notional × 1.002 ≤ available virtual cash`, where available cash = initial equity + realized net − Σ(open notional + entry fee). There is no leverage.

### Exit model

**Observations.** The exit check runs every 5 minutes and covers everything since the entry:

1. Snapshot mids during the rest of the entry hour.
2. Every 1h bar opening at or after the entry, closed or forming.

The part of the entry bar before the entry is never used. The shared rule applies: a gap through a level fills at the bar open; if both levels are inside one bar, the stop is taken first.

**Pricing.**

- **SL / TP:** the newest **fresh** book shape is recentred on the trigger price. The mid is `ASSUMED` (warning `MID_AT_TRIGGER_PRICE`); spread and slippage are derived from the observed shape.
- **No fresh book, or too little depth:** fallback assumptions are used and the order is flagged (`FALLBACK_ASSUMED` with `STALE_SNAPSHOT` / `NO_ORDER_BOOK`, or `FALLBACK_INSUFFICIENT_DEPTH`).
- **Closing is never blocked** by missing data, and positions are never left half-closed.
- **Manual close:** walks the current fresh book with an `OBSERVED` mid, or else uses the last 1h close (flagged).

**Concurrency.** Exits lock the trade row (`FOR UPDATE`). The unique index allows only one filled `EXIT` order.

### PnL

- **Realized:** `gross = side × (exit_mid − entry_mid) × qty`, and `net = gross − (fees + spread + slippage + impact)` on both legs.
  - Equivalently, `net = side × (exit_fill − entry_fill) × qty − fees` (tested).
  - The per-leg breakdown is stored on the trade, and each leg in `trade_cost_records` (`context = PAPER`, `ref_id = order_uid`).
- **Unrealized (mark convention):**
  - The mark is the newest order book mid if it is no more than 10 minutes old (`ORDER_BOOK_MID`), else the newest 1h candle close (`LAST_1H_CANDLE_CLOSE`).
  - `unrealized = side × (mark − entry_fill) × qty − entry_fee`. **Exit costs are not deducted.**
  - With no mark, the value is `null`, never 0.
- **Portfolio:**
  - `equity = initial + realized net + unrealized`
  - `cash = initial + realized net − Σ(open notional + entry fee)`
  - Drawdown therefore includes unrealized losses, sampled every 5 minutes.
