# 04 — Screen Specifications

## 1. Overview (`/`)

### Purpose
Answer at a glance: Is the system healthy? What is the market doing? What requires attention?

### Layout
1. Page heading and selected period.
2. KPI row.
3. Equity curve.
4. Market overview for BTC/USDT and ETH/USDT.
5. Recent signals and recent trades.
6. Pending approvals.
7. Learning activity.
8. System health summary.

### KPI cards
- Paper Equity.
- Net PnL (after simulated costs).
- Win Rate.
- Profit Factor.
- Open Positions.
- Max Drawdown.

Each KPI should show:
- Value.
- Period/context.
- Comparison only if a valid comparison period exists.
- Tooltip/definition.

### States
- Initial loading.
- No trades yet.
- Partial data.
- Stale market data.
- Backend unavailable.
- Healthy populated dashboard.

Never fill missing metrics with invented zeroes if zero is not the actual value. Use `—` or an explicit unavailable state.

## 2. Market Intelligence (`/market`, `/market/[symbol]`)

### Purpose
Review market structure and technical context.

### Controls
- Symbol: BTC/USDT, ETH/USDT.
- Timeframe: 1D, 4H, 1H.
- Date range where supported.
- Indicator visibility controls.

### Main content
- Candlestick chart.
- EMA 20/50/200 overlays.
- Volume panel.
- RSI panel.
- MACD panel.
- ATR value.
- Market Regime summary.
- Data source and last update time.

### Requirements
- Show candle timezone and interval.
- Indicate incomplete/current candle if applicable.
- Do not use future data in historical snapshots.
- Show stale/missing data clearly.
- Indicator values must come from backend or be calculated by a validated shared implementation; backend remains authoritative for signal decisions.

## 3. Signal Center (`/signals`)

### Purpose
Review watchlist signals and trade proposals.

### List columns
- Created time.
- Symbol.
- Strategy/setup.
- Direction.
- Score.
- Status.
- Entry.
- Risk/reward.
- Data freshness.

### Filters
- Symbol.
- Status.
- Strategy version.
- Direction.
- Date range.
- Score range.

### Signal detail (`/signals/[id]`)
Display:
- Signal ID and status.
- Symbol and timeframe context.
- Setup name.
- Entry, stop loss, take profit.
- Position size and risk amount.
- Risk/reward.
- Score breakdown (Trend, Pullback Quality, Momentum, Volume, Risk/Reward if supported by backend).
- Indicator snapshot.
- Market regime.
- Strategy version.
- Created timestamp and data provenance.
- AI explanation, with facts and hypotheses separated.

### Actions
- Approve Paper Trade.
- Reject.
- Add/remove from watchlist where supported.

Approval must:
- Show a confirmation dialog.
- Explain that this is simulated paper execution only.
- Prevent duplicate submission.
- Disable the action while pending.
- Refresh signal and portfolio state after success.
- Show an actionable error on failure.

A signal score is not a win probability unless separately calibrated and explicitly labeled.

## 4. Approval Queue (`/approvals`)

Display proposals awaiting a human decision. Include age, symbol, strategy, risk amount, and status. Provide detail review before action. Expired or invalid proposals must not be approvable.

## 5. Paper Portfolio (`/portfolio`)

### Summary
- Starting paper balance.
- Current equity.
- Available balance.
- Realized PnL.
- Unrealized PnL.
- Fees and slippage.
- Exposure.
- Drawdown.

### Sections
- Open positions.
- Closed trades.
- Equity curve.
- PnL distribution.
- Asset allocation/exposure.
- Performance by symbol and strategy.

### Trade detail
- Entry/exit prices.
- Quantity.
- Fees.
- Slippage.
- Gross and net PnL.
- R multiple.
- Entry/exit timestamps.
- Related signal and strategy version.

Clearly label all values as simulated.

## 6. AI Learning Center (`/learning`)

### Tabs
- Overview.
- Reports.
- Patterns.
- Insights.
- Proposals.

### Overview metrics
- Learning runs completed/failed.
- Number of signals analyzed.
- Number of closed paper trades analyzed.
- Sample period.
- Last successful run.
- Data coverage and limitations.

### Learning report
- Summary.
- Metrics.
- Sample size.
- Analysis window.
- Breakdown by symbol, setup, and market regime where supported.
- Detected patterns.
- Evidence references.
- Limitations.

### Insight types
- `OBSERVED_FACT`: directly supported by measured data.
- `HYPOTHESIS`: proposition requiring validation.
- `LIMITATION`: data or methodology caveat.

Do not present correlation as causation. Include sample size and confidence/uncertainty where backend provides it.

## 7. Strategy Lab (`/strategy-lab`)

### Main sections
- Active/baseline strategy version.
- Candidate strategies.
- Experiment history.
- Comparison view.
- Validation results.

### Comparison metrics
- Net return/PnL.
- Profit Factor.
- Expectancy.
- Win Rate.
- Max Drawdown.
- Trade count.
- Fees/slippage assumptions.
- Out-of-sample and walk-forward results.

Comparisons must use comparable periods, data, and cost assumptions. Do not recommend a candidate based on one metric alone.

### Candidate lifecycle
- Draft.
- Experiment approved.
- Running.
- Validation complete.
- Quality Gate PASS / FAIL / INCONCLUSIVE.
- Deployment approval pending (only if deployment workflow is implemented).
- Archived.

Approving an experiment is not deployment approval.

## 8. Quality Gate (`/strategy-lab/quality-gate`)

Display:
- Candidate and baseline versions.
- Gate status.
- Individual criteria and thresholds.
- Actual measured values.
- Sample size.
- Validation period.
- Failed/unknown criteria.
- Run ID and timestamp.

Use `PASS`, `FAIL`, and `INCONCLUSIVE`. Missing evidence must not be silently treated as PASS.

## 9. Decision Replay (`/replay`, `/replay/[signalId]`)

### Purpose
Reconstruct the information available when a historical decision was made.

### Timeline
- Market snapshot.
- Indicator snapshot.
- Strategy version.
- Signal generation.
- Score and rationale.
- User decision.
- Simulated execution.
- Trade outcome.

### Controls
- Signal selector.
- Timeline scrubber.
- Play/pause/step controls if replay data supports them.
- Chart with event markers.
- Evidence panel.

### Critical rule
Use point-in-time data only. The replay must not expose future candles or later-computed features as if they were known at decision time.

## 10. System Management (`/system`)

### Health cards
- API.
- Database.
- Binance data connection.
- Collector.
- Scheduler.
- Learning worker.
- Storage/backup.

### Detail pages
- Data source status and last successful fetch.
- Scheduler job history.
- Application errors.
- Audit events.
- Configuration summary.

Do not expose secrets, private keys, raw credentials, or unrestricted infrastructure controls.

## 11. Shared page behavior

Every data page must support:
- Loading.
- Empty.
- Error.
- Partial-data.
- Stale-data.
- Populated states.

Use consistent page headings, filters, table density, timestamps, and status labels.
