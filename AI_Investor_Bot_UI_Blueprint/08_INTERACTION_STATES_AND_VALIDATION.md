# 08 — Interaction States and Validation

## 1. Standard page states

Every API-backed screen should handle:

1. Initial loading.
2. Refetching/background refresh.
3. Empty result.
4. Partial result.
5. Stale data.
6. API error.
7. Permission denied.
8. Populated result.

Do not display a blank screen or fake data when the API is unavailable.

## 2. Signal lifecycle UI

Potential statuses:
- `WATCHLIST`
- `PROPOSAL`
- `APPROVED`
- `REJECTED`
- `EXPIRED`
- `INVALID`
- `EXECUTED` (paper execution only, if backend uses this state)

Use the backend's canonical enum values. Do not silently map unknown values to a positive state.

## 3. Approval flow

1. User clicks Approve Paper Trade.
2. Open confirmation dialog.
3. Dialog clearly states this is simulated paper trading and no live order is sent.
4. Show the key risk summary.
5. User confirms.
6. Disable controls and show pending state.
7. Send one mutation with an idempotency key if supported by backend.
8. On success, refresh signal, positions, portfolio, and audit data.
9. On failure, show actionable error and preserve context.

Reject flow should optionally collect a reason if supported. Rejection must not be counted as a losing trade.

## 4. Strategy experiment approval

- Distinguish “Approve Experiment” from “Approve Deployment”.
- Experiment approval permits testing only.
- A candidate must not become active automatically after a PASS.
- If deployment workflow is not implemented, do not show an active deployment control.

## 5. Forms and validation

- Use React Hook Form + Zod for client-side usability validation.
- Backend remains authoritative.
- Show inline field errors.
- Do not clear form data on recoverable server errors.
- Confirm irreversible or consequential actions.
- Use accessible labels and descriptions.

## 6. Numeric display

- Format prices with symbol-appropriate precision.
- Format percentages consistently.
- Use tabular numerals.
- Show sign for PnL.
- Distinguish gross from net PnL.
- Distinguish realized from unrealized PnL.
- Label simulated values as Paper.
- Never use a rounded display value for a backend mutation.

## 7. Time and freshness

- Store/transport UTC.
- Display in configured timezone; default can be Asia/Ho_Chi_Minh.
- Show last update time.
- Define freshness thresholds with backend/product configuration.
- If data is stale, show a visible warning and prevent misleading “current market” wording.

## 8. Accessibility

- Keyboard navigable controls.
- Visible focus states.
- Dialog focus management.
- Accessible names for icon-only buttons.
- Do not rely on color alone.
- Respect reduced-motion preferences.
