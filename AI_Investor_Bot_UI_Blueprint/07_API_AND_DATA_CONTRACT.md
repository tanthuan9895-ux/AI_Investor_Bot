# 07 — API and Data Contract

This document defines the proposed frontend integration contract. These routes are design targets, not a claim that the backend currently implements them. Confirm actual backend routes and schemas before wiring the UI.

## 1. API conventions

- Base path: `/api/v1`.
- JSON request/response.
- Timestamps transported as ISO 8601 UTC.
- Decimal financial values should be represented as decimal strings or a documented precise numeric format; avoid binary floating-point assumptions for money.
- Include stable IDs.
- Include pagination metadata for list endpoints.
- Return structured error codes and human-readable messages.
- Validate all user input on the backend.

Suggested list response:

```json
{
  "items": [],
  "page": 1,
  "page_size": 25,
  "total": 0
}
```

Suggested error response:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request could not be processed.",
    "details": {}
  },
  "request_id": "req_example"
}
```

## 2. Proposed endpoints

| Area | Method | Route | Purpose |
|---|---|---|---|
| Dashboard | GET | `/dashboard` | KPI and overview |
| Market | GET | `/market/overview` | Current market summary |
| Market | GET | `/market/candles` | Candle history |
| Signals | GET | `/signals` | Signal list |
| Signals | GET | `/signals/{id}` | Signal detail |
| Approval | POST | `/signals/{id}/approve` | Approve paper proposal |
| Approval | POST | `/signals/{id}/reject` | Reject proposal |
| Portfolio | GET | `/portfolio` | Paper account summary |
| Positions | GET | `/positions` | Open positions |
| Trades | GET | `/trades` | Trade history |
| Learning | GET | `/learning/reports` | Learning reports |
| Learning | GET | `/learning/insights` | Insights |
| Learning | GET | `/learning/patterns` | Patterns |
| Proposals | GET | `/strategies/proposals` | Strategy proposals |
| Experiments | GET | `/strategies/experiments` | Experiment list |
| Quality | GET | `/quality-gate` | Gate results |
| Replay | GET | `/replay/{signal_id}` | Decision replay |
| System | GET | `/system/health` | Health summary |
| System | GET | `/system/audit` | Audit events |

## 3. Signal object — proposed shape

```json
{
  "id": "sig_example",
  "symbol": "BTC/USDT",
  "direction": "LONG",
  "setup": "EMA_PULLBACK",
  "status": "PROPOSAL",
  "score": 82,
  "score_scale": 100,
  "entry_price": "65000.00",
  "stop_loss": "64000.00",
  "take_profit": "67000.00",
  "position_size": "0.05",
  "risk_amount": "50.00",
  "risk_reward": "2.0",
  "strategy_version": "baseline-1",
  "created_at": "2026-01-01T10:00:00Z",
  "data_status": "FRESH"
}
```

This is an illustrative contract. Align field names and enum values with the backend implementation.

## 4. Dashboard object — proposed shape

Include:
- Paper equity.
- Starting balance.
- Net realized PnL.
- Unrealized PnL.
- Win rate and its sample size.
- Profit factor.
- Max drawdown.
- Open position count.
- Market summary.
- Pending approval count.
- System health summary.
- Data freshness.

Every metric should define its calculation period and source.

## 5. Learning insight object — proposed shape

```json
{
  "id": "insight_example",
  "type": "OBSERVED_FACT",
  "title": "Example finding",
  "summary": "A measured observation, not a guarantee.",
  "sample_size": 42,
  "period_start": "2025-10-01T00:00:00Z",
  "period_end": "2025-12-31T23:59:59Z",
  "evidence": [],
  "limitations": ["Illustrative example only"],
  "created_at": "2026-01-01T00:00:00Z"
}
```

Allowed insight types:
- `OBSERVED_FACT`
- `HYPOTHESIS`
- `LIMITATION`

## 6. Quality Gate object — proposed shape

```json
{
  "candidate_version": "candidate-2",
  "baseline_version": "baseline-1",
  "status": "INCONCLUSIVE",
  "criteria": [
    {
      "name": "minimum_trade_count",
      "status": "FAIL",
      "actual": 8,
      "required": 30
    }
  ],
  "sample_size": 8,
  "evaluated_at": "2026-01-01T00:00:00Z"
}
```

## 7. WebSocket event proposal

Connection: `/ws/v1/events`

Potential event names:
- `market.price.updated`
- `market.data.stale`
- `signal.created`
- `signal.status.changed`
- `trade.opened`
- `trade.closed`
- `learning.completed`
- `learning.failed`
- `proposal.created`
- `quality_gate.updated`
- `system.health.changed`

Each event should include:
- `event_id`
- `event_type`
- `occurred_at`
- `entity_id`
- `payload`

Implement reconnection, heartbeat, stale connection indicator, and duplicate-event handling.

## 8. Frontend data integrity

- Never calculate authoritative PnL, position size, stop/target, risk, or strategy score in UI.
- Do not infer a missing field.
- Render unavailable values explicitly.
- Preserve exact precision from backend.
- Show `data_status` and timestamps.
- Do not treat an HTTP success response as proof that a background job completed; show job status separately.
