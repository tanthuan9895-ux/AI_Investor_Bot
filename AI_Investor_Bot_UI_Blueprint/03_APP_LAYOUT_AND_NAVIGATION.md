# 03 — App Layout and Navigation

## 1. Global shell

The authenticated application uses:
- Left navigation sidebar.
- Top application header.
- Main route content.
- Global notification panel/drawer.
- Optional contextual detail drawer.

### Desktop
- Sidebar: approximately 240–264px expanded.
- Header: approximately 64px high.
- Main content: fluid width with 24px page padding.
- Sidebar can collapse to icon rail.

### Tablet
- Sidebar collapses to a drawer or compact rail.
- Main content uses a 16–20px gutter.
- Dense tables may scroll horizontally or switch to compact row cards.

### Mobile
- Sidebar becomes a navigation drawer or bottom navigation for primary destinations.
- Header keeps page title, notifications, and menu access.
- Tables become stacked cards where appropriate.
- Chart interactions remain touch-friendly.

## 2. Header

Include:
- Product mark/name.
- Breadcrumb or current page title.
- Global mode indicator: `PAPER MODE`.
- Selected market context where relevant.
- Data connection/freshness indicator.
- Notification trigger.
- User menu/settings.

Do not add a LIVE mode switch in the MVP.

## 3. Navigation tree

1. **Overview**
   - `/`

2. **Market Intelligence**
   - `/market`
   - `/market/[symbol]`

3. **Trading Center**
   - `/signals`
   - `/signals/[id]`
   - `/approvals`
   - `/portfolio`
   - `/trades`

4. **AI Learning Center**
   - `/learning`
   - `/learning/reports`
   - `/learning/patterns`
   - `/learning/insights`
   - `/learning/proposals`

5. **Strategy Lab**
   - `/strategy-lab`
   - `/strategy-lab/versions`
   - `/strategy-lab/experiments`
   - `/strategy-lab/backtests`
   - `/strategy-lab/quality-gate`

6. **Decision Replay**
   - `/replay`
   - `/replay/[signalId]`

7. **System Management**
   - `/system`
   - `/system/health`
   - `/system/data-sources`
   - `/system/scheduler`
   - `/system/audit`
   - `/system/settings`

## 4. Navigation behavior

- Active route must be visually clear.
- Group headings can collapse.
- Preserve relevant filters when navigating between list and detail where practical.
- Breadcrumbs should support returning to parent lists.
- Unknown routes show a designed 404 state.
- Unauthorized routes show an access-denied state.
- Navigation should not expose unfinished pages as if they were functional; mark planned modules clearly or keep them out of the active menu.

## 5. Global notification panel

Notification categories:
- New signal.
- Approval required.
- Paper trade opened/closed.
- Learning run completed/failed.
- Candidate/Quality Gate updated.
- Market data stale.
- Exchange/API connectivity issue.
- System health warning.

Each notification should have:
- Type and severity.
- Human-readable title.
- Timestamp.
- Related entity link.
- Read/unread state.
