# 13 — Acceptance Criteria

## 1. Foundation
- [ ] Application starts locally using documented commands.
- [ ] Production build succeeds.
- [ ] TypeScript strict checks pass.
- [ ] Lint passes.
- [ ] Global dark theme is consistent.
- [ ] Sidebar and header work at supported breakpoints.
- [ ] All implemented routes have page titles and descriptions.
- [ ] Unknown routes show a designed 404 page.

## 2. Data integrity
- [ ] Mock data is visibly labeled.
- [ ] Missing values are not fabricated.
- [ ] API errors are visible and actionable.
- [ ] Stale data is clearly indicated.
- [ ] Financial formatting is consistent.
- [ ] Backend remains authoritative for trading metrics and decisions.
- [ ] Timestamps are displayed in the configured timezone.

## 3. Trading workflows
- [ ] Signal list supports filters and pagination where available.
- [ ] Signal detail shows risk and evidence.
- [ ] Approval dialog states Paper Trading only.
- [ ] Duplicate approval is prevented.
- [ ] Reject action is distinct from a losing trade.
- [ ] Portfolio values reconcile with backend response.
- [ ] Trade details show simulated costs.

## 4. Learning and strategy
- [ ] Facts, hypotheses, and limitations are distinct.
- [ ] Sample sizes and periods are shown.
- [ ] Strategy comparisons use comparable assumptions.
- [ ] Quality Gate supports PASS, FAIL, INCONCLUSIVE.
- [ ] Experiment approval does not deploy a candidate.
- [ ] Candidate deployment cannot occur automatically.

## 5. Decision Replay
- [ ] Historical snapshot is point-in-time correct.
- [ ] Future data is not shown as known at decision time.
- [ ] Strategy version and decision timestamp are visible.
- [ ] Events are shown in correct chronological order.

## 6. Security
- [ ] No secrets are bundled into frontend assets.
- [ ] Session handling uses secure mechanisms.
- [ ] Backend enforces authorization and validation.
- [ ] Consequential actions are auditable.
- [ ] No live trading control exists in MVP.

## 7. Responsive and accessibility
- [ ] Desktop layout is usable at 1280px and wider.
- [ ] Tablet layout is usable.
- [ ] Mobile layout supports monitoring and essential review.
- [ ] Keyboard focus is visible.
- [ ] Dialogs are keyboard accessible.
- [ ] Status is not communicated by color alone.
- [ ] Reduced-motion preference is respected.
