# Final System Validation (Step 7)

- **Date:** 2026-12-21 (UTC)
- **Branch:** `step-7-final-validation`, which builds on Steps 2–6. Steps 2–6 are pushed as separate branches; nothing has been merged into `main`.
- **Mode:** paper trading only. Live trading is **not** enabled and nothing here enables it.
- **Statuses:** NOT_STARTED / IN_PROGRESS / PASS / FAIL / INCONCLUSIVE.
  - Every PASS below cites the evidence that was actually produced.
  - INCONCLUSIVE means the data needed to decide does not exist yet.

> **Bottom line**
>
> The *system* works and its numbers are internally consistent and verified against Binance. The *strategy* (v1) has **no demonstrated positive net expectancy**. It loses money on all four symbols under every cost scenario, including OPTIMISTIC, both in-sample and walk-forward out-of-sample. On three of four symbols it loses even with zero costs. A completed implementation is not proof of a profitable strategy.
>
> Live trading must stay disabled. The next work is strategy research (as PENDING experiments), plus more paper trading and order book recording. It is not deployment.

## 1. Summary by area

| # | Area | Status | Evidence (details in §3) |
|---|---|---|---|
| 1 | Market data integrity | **PASS** | 12/12 series (4 symbols × 1h/4h/1d; 46,724 candles): 0 duplicates, 0 gaps, 0 invalid OHLC; a forming candle appears only as the latest bar. Collection freshness is within its limit on 12/12 series. |
| 2 | Historical data correctness | **PASS** | 60 random closed candles (5 per series) were compared with Binance public `/api/v3/klines`: **0 mismatches** on open/high/low/close/volume/quote volume |
| 3 | Cost Engine calculations | **PASS** | 40 engine and service tests (hand-computed books, provenance, warnings). Live: real BTC round trip, fees 100.00 + spread 0.01 + slippage 3.64 + impact 10.58 = 114.23 USDT exactly; net = gross − costs. |
| 4 | Backtesting correctness | **PASS** | Per-trade net = gross − costs on **1,631 trades / 69 runs** (within 6-dp log rounding). The same paths are used in every scenario (69 runs). Re-running BTC #5 gave run #69 with an **identical** 93-trade log and identical metrics in all 4 scenarios. Look-ahead and gap tests are in the suite. |
| 5 | Paper Trading execution | **PASS** | 23 execution tests, plus a live E2E on the test DB with real Binance books. BTC filled at the fresh book; ETH was rejected for Spot cash (`50,100 > 49,942.88 available`); the manual close was priced on the fresh book; the integrity check passed. |
| 6 | Net PnL calculations | **PASS** | Identity verified per trade (paper and backtest) and per scenario. Live: overview, monthly, `/portfolio` and the trade row all agree (−114.2339). |
| 7 | Risk management | **PASS** | 14 approval tests: concurrent approvals respect aggregate planned risk and max positions (3 runs stable in Step 4), cash limit, per-trade risk. Live cash rejection above. |
| 8 | Learning Engine analysis | **PASS** | 22 tests, 12/12 mutations caught. A live run on real data produced 6 findings and 3 PENDING proposals. Strategy config MD5 was unchanged; no duplicates on re-run. |
| 9 | Monthly Analytics | **PASS** (logic) / INCONCLUSIVE (live data) | 17 tests, 12/12 mutations caught; monthly sums = all-time totals (test DB live E2E). The dev DB has no closed paper trades, so live monthly values are correctly *unavailable*. |
| 10 | API/UI consistency | **PASS** | Live JSON keys compared with the TypeScript interfaces for 12 response shapes: 0 mismatches. `tsc` clean; 22 vitest; 7/7 UI mutations caught. |
| 11a | Scheduler — steady state | **PASS** | 30 min without restart (06:02:48–06:33 UTC): 6/6 snapshot runs per symbol, max gap 5 min 04 s; 32/32 expected candle collections; 12/12 strategy scans; **0 errors** in logs. Collection freshness within limits on 12/12 series. |
| 11b | Scheduler — restart recovery | **PASS** (fixed on `ops-hardening`, §7) | Originally FAIL: jobs in memory with the first run one interval after start, giving gaps of 11 and 17 min. Now interval jobs start 10–180 s after startup and missed cron runs are caught up from DB records. Live restart: first snapshot after 19 s; missed weekly/monthly/forward jobs ran once; a second restart reported "nothing missed". 0 errors. |
| 12a | Trading safety controls | **PASS** | No order, signed or fund-movement code (`scan_for_order_capability` = []). No API keys in config or history. Only `.env.example` is tracked, with placeholders. Binance access is public endpoints only. |
| 12b | Access control and transport | **PASS for local use** (fixed on `ops-hardening`, §7) / not ready for network deployment | Originally FAIL: the API was on 0.0.0.0:80/443 without auth. nginx now binds `127.0.0.1` by default: from the LAN IP the connection is refused, via localhost it returns 200. The API still has **no authentication or TLS**, so `NGINX_BIND_ADDR=0.0.0.0` must not be used until both exist. |

## 2. Test runs

| Suite | Result |
|---|---|
| Backend `pytest` (Postgres 16, 14 files) | **206 passed**, twice in a row (58.8 s, 65.0 s) |
| Migrations | `alembic downgrade base` (6 steps; only `alembic_version` left) → `upgrade head` (6 steps) → `alembic check`: no drift. The dev DB is at head `0006`. |
| Frontend | `tsc --noEmit` clean · `next lint`: no warnings or errors · `vitest` **22 passed** · `next build`: compiled, 28/28 pages |
| Mutation testing (accumulated) | Step 3: 7/7 · Step 4: 9/10 (+1 masked by a unique index, intended) · Step 5: 12/12 · Step 6: backend 12/12, frontend 7/7 |
| Static analysis | pyflakes: 19 warnings, all from before this work (24 before Step 4) |
| Integrity checks (`python -m app.validation.integrity`) | Dev DB: 40 PASS, 4 FAIL (snapshot cadence across restarts, §3.11), 2 INCONCLUSIVE (no paper trades) |

The integrity checker itself has 8 tests that seed real defects: a gap, bad OHLC, a forming candle in the middle, a missed snapshot run, an identity error, overlapping walk-forward windows, an open trade with PnL, and net ≠ gross − costs. It catches each one. Running it on real data also found and fixed a `Decimal`/`float` bug in the checker.

## 3. Evidence by area

### 3.1 / 3.2 Market and historical data

| Series | Candles | First → last open | Duplicates | Gaps | Invalid OHLC | Binance sample |
|---|---|---|---|---|---|---|
| ×4 symbols, 1d | 730 each | 2024-12-22 → 2026-12-21 | 0 | 0 | 0 | 5/5 match |
| ×4 symbols, 4h | 2,190 each | 2025-12-21 → 2026-12-21 | 0 | 0 | 0 | 5/5 match |
| ×4 symbols, 1h | 8,761 each | 2025-12-21 → 2026-12-21 | 0 | 0 | 0 | 5/5 match |

Freshness at 06:03 UTC: the last closed 1h candle had closed 63 min earlier (limit 70), 4h 2.1 h earlier (limit 4.3 h), and 1d 6 h earlier (limit 26 h).

### 3.3 / 3.6 Costs and net PnL (live, real order books, test DB)

| Leg | Fee | Spread | Slippage | Impact (model) |
|---|---|---|---|---|
| Entry BTC (≈ 50k USDT notional) | 50.007 | 0.005 | 0.000 | 7.111 |
| Round trip total | 100.00 | 0.011 | 3.640 | 10.583 → **114.23 USDT = 0.23 R** |

Gross was 0.00 (an immediate close at an unchanged mid). Net was −114.23, and that figure was identical in the trade row, `/analytics/overview`, `/analytics/monthly` and `/portfolio`. The fee schedule warning `FEE_SCHEDULE_UNCONFIRMED` was raised as designed.

### 3.4 Backtests (real data 2026-02-01 → 2026-12-20, 10k equity, 0.5 % risk)

Net PnL in USDT, with profit factor in brackets.

| Symbol | Trades | NO_COSTS | OPTIMISTIC | NORMAL | CONSERVATIVE | Break-even |
|---|---|---|---|---|---|---|
| BTC | 93 | −171 (0.95) | −1,151 (0.69) | −1,630 (0.59) | −2,034 (0.52) | NO_GROSS_EDGE |
| ETH | 75 | **+132 (1.05)** | −475 (0.83) | −781 (0.74) | −1,046 (0.67) | edge lost at base costs |
| SOL | 82 | −218 (0.92) | −736 (0.77) | −1,000 (0.70) | −1,228 (0.64) | NO_GROSS_EDGE |
| BNB | 90 | −317 (0.90) | −1,190 (0.67) | −1,621 (0.58) | −1,986 (0.51) | NO_GROSS_EDGE |

**Walk-forward OOS** (contiguous 1-month test windows, 28 windows, trades pooled):

| Symbol | OOS trades | NO_COSTS | NORMAL | CONSERVATIVE |
|---|---|---|---|---|
| BTC | 97 | −58 (0.98) | −1,680 (0.60) | −2,158 (0.52) |
| ETH | 76 | +203 (1.08) | −747 (0.75) | −1,031 (0.68) |
| SOL | 80 | −163 (0.94) | −952 (0.70) | −1,189 (0.64) |
| BNB | 93 | −352 (0.89) | −1,790 (0.56) | −2,213 (0.49) |

### 3.8 Learning Engine
Read-only findings on real data:
- Costs consume or exceed gross profit on 4/4 symbols.
- 0/4 symbols are profitable under CONSERVATIVE costs.
- Order size and market impact are *not* the problem: median slippage stays below 5 bps up to 100k USDT, while median positions are 3.7k–5.8k.
- Cost per trade is 0.2–0.35 R because fees are large relative to 1.5×ATR(1h) stops.

All three proposals are PENDING; nothing was applied.

### 3.11 Scheduler reliability

APScheduler `AsyncIOScheduler` (UTC), jobs in memory.

| Window | Snapshot runs per symbol | Max gap | Candle collections | Strategy scans | Errors |
|---|---|---|---|---|---|
| 04:25–06:07 (API rebuilt several times during validation) | 15 runs to 05:50 (88 % of expected), then none until 06:07 | 17 min (05:50→06:07, restarts) | — | — | — |
| **06:02:48–06:33, undisturbed** | **6 of 6** | **5 min 04 s** | **32 of 32** (1h ×6, 4h ×2, ×4 symbols) | **12 of 12** | **0** |

The schedule is reliable while the process runs. It loses one interval at every restart, and any job due during downtime is skipped. Fix options for the owner:
- run each interval job once at startup (`next_run_time=now`);
- use a SQLAlchemy job store with `misfire_grace_time` and `coalesce`;
- move sync DB work out of the event loop.

## 4. Answers required by the roadmap

| Question | Answer |
|---|---|
| **What works** | Data collection and storage (verified against Binance); the cost engine; cost-aware backtests and walk-forward; paper execution on real public order books with safeguards; risk limits including Spot cash; net PnL accounting; read-only cost analysis in the learning engine; the dashboard and monthly analytics with honest null handling; migrations; the test harness. |
| **What is incomplete** | API authentication and TLS (12b). The scheduler page shows a hard-coded job list. Table timestamps are in browser-local time. Header search/notifications/settings do nothing. Sync DB calls run inside async scheduler jobs. `/health` is always 200. Fee rates are unconfirmed. Spread/slippage are not calibrated per symbol (only ~1.5 h of snapshots). The impact model `k` is uncalibrated. |
| **Tests passed / failed** | All automated suites pass (§2). The two failing checks (11b scheduler restart recovery, 12b network exposure) were fixed afterwards on `ops-hardening` (§7). No failing checks remain for local use. |
| **Positive net expectancy demonstrated?** | **No.** Expectancy is negative on all 4 symbols under every cost scenario, in-sample and OOS (NORMAL: −0.20 R to −0.40 R per trade). Only ETH has a small gross edge (+0.04 R in-sample, +0.06 R OOS), and costs remove it. |
| **Sample size sufficient?** | *For rejecting v1:* yes. 340 in-sample and 346 OOS trades, negative even under OPTIMISTIC costs. *For paper trading:* no. There are 0 closed paper trades on the dev system, so live behaviour is unmeasured. *For slippage conditions:* no. 8 hourly windows out of the 30 required. |
| **Cost assumptions reliable?** | Partly. Fees dominate (≈ 77 % of NORMAL costs) and are seeded at 0.1 %/0.1 % from a third-party source, `is_confirmed=false`; the owner must confirm the account tier. Backtest spread and slippage are assumed fallbacks. The observed books are tight (BTC ≈ 0.002 bps), so the fallbacks are conservative for BTC and ETH. The impact model is uncalibrated. The conclusion does not depend on these uncertainties, because v1 loses even under OPTIMISTIC (BNB-discounted fees, half the spread and slippage, no impact). |
| **More paper trading required?** | Yes, before *any* strategy can be considered. But paper trading v1 itself will not make it profitable. It only measures real fills and costs. A new candidate version must first show positive OOS expectancy under CONSERVATIVE costs (≥ 100 OOS trades), then accumulate paper trades. |
| **Critical risks remaining** | (1) The strategy has a negative edge, so it must not be traded with real money. (2) The API has no authentication or TLS. It is now reachable from localhost only (12b), but it must not be exposed on a network. (3) Jobs are still in memory. Restarts now recover (first runs within 3 min, missed cron runs caught up), but a job that was running at the moment of a crash is not resumed. (4) The fee tier is unconfirmed. (5) Order book history is too short to calibrate costs. |

## 5. Recommended next actions (all for the owner to decide)

1. **Network exposure.** Done for local use: nginx is bound to `127.0.0.1`. Add authentication and TLS before any network deployment; for remote access meanwhile, use an SSH tunnel.
2. **Confirm the Binance fee tier.** Set `fee_schedules.is_confirmed`, or correct the rates.
3. **Keep the stack running for ≥ 2 weeks** to collect order book snapshots, then calibrate per-symbol spread/slippage (Step 5 proposal 3).
4. **Strategy research as candidate versions.** Start from Step 5 proposals 1–2: wider stops/higher timeframe to cut cost per R, and entry-edge research. Validate each with walk-forward OOS under CONSERVATIVE costs before paper deployment. Do not lower thresholds to increase frequency, and do not promote anything automatically.
5. **Live trading:** not recommended. There is no evidence of edge.

## 7. Follow-up fixes (branch `ops-hardening`)

| Fix | Change | Evidence |
|---|---|---|
| nginx bound to localhost | `docker-compose.yml` publishes `${NGINX_BIND_ADDR:-127.0.0.1}:80/443`. `.env.example` documents the variable. `setup_vps.sh` no longer opens 80/443 in UFW and recommends an SSH tunnel until auth + TLS exist. | `docker port`: `127.0.0.1:80`, `127.0.0.1:443`. `http://192.168.8.13/…` is refused; `http://127.0.0.1/…` returns 200. |
| Scheduler first runs | Interval jobs get `next_run_time = start + 10 s…180 s`, ordered so that snapshots and collection run before the exit check and the scan | Live: snapshot +19 s; 1h/4h/1d collection +37/+67/+97 s; scan +150 s |
| Missed cron runs | `startup_catchup` (start + 4 min) compares each cron trigger's last due time with the newest `learning_runs.started_at` / `forward_paper_status.snapshot_date` and runs the missed ones once, in order | Live: weekly, monthly and forward snapshot caught up (daily had already run). A second restart reported "nothing missed". |
| Job defaults | `coalesce=True`, `max_instances=1`, `misfire_grace_time=300 s` | Unit test |
| Tests | 8 new tests in [`test_scheduler.py`](../../src/tests/test_scheduler.py). Mutation testing 7/7 caught (one boundary survivor fixed with a new case). | Full backend suite **214 passed** |

A persistent APScheduler job store was **not** used: it would create a table outside Alembic and make `alembic check` report drift.

## 6. Environment notes
- **Node.** Host Node (Homebrew 25.9) is broken (missing `libllhttp.9.3.dylib`). Frontend checks ran in `node:20-bookworm`. Fix: `brew reinstall node`.
- **Git.** During this step `/usr/bin/git` started refusing to run until the Xcode license is accepted (`sudo xcodebuild -license`). The Command Line Tools git (`/Library/Developer/CommandLineTools/usr/bin/git`) was used instead.
- **Containers.** The Docker stack (`investor_bot_*`) and the test container `aibot_test_pg` are still running.
