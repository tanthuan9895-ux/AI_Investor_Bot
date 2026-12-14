# 09 — Security and Operational Requirements

## 1. Security boundaries

- Frontend is not a trusted environment.
- All authorization and validation must be enforced by backend.
- Never expose Binance API secrets or database credentials in browser code.
- Do not store secrets in localStorage, sessionStorage, URL parameters, or client-side state.
- Prefer secure HttpOnly cookies for session handling.
- Use HTTPS in production.
- Implement CSRF protection when cookie-based authentication requires it.
- Apply rate limits to sensitive endpoints.
- Audit approval/rejection and configuration changes.

## 2. Paper-only guarantee

The MVP must not:
- Send real orders to Binance.
- Ask users for trading-enabled Binance API keys.
- Include a live order-placement button.
- Allow a frontend flag to switch execution mode to live.
- Treat paper approval as authorization for live trading.

The backend must enforce paper-only behavior independently of the UI.

## 3. Operational UI

Show:
- API health.
- Database health.
- Binance public-data connection.
- Collector status.
- Scheduler status.
- Learning worker status.
- Last successful sync.
- Last successful learning run.
- Storage and backup status where available.

Do not expose shell access, arbitrary SQL, raw container control, or unrestricted server configuration through the MVP UI.

## 4. VPS constraints

Initial target environment:
- 2 vCPU.
- 4 GB RAM.
- 40 GB SSD.
- Ubuntu 24.04 LTS.
- Docker Compose.

Frontend performance guidance:
- Build Next.js production assets before deployment.
- Do not run `next dev` in production.
- Set container memory limits after measuring real usage.
- Avoid unnecessary background polling.
- Paginate large datasets.
- Avoid loading large historical candle sets at once.
- Keep logs rotated and bounded.
- Keep database backups outside the VPS as well as any provider backup.

## 5. Reliability

- Display API connection state.
- Handle WebSocket disconnect/reconnect.
- Prevent duplicate mutation submissions.
- Show request IDs on support/debug errors where available.
- Keep audit trail for consequential actions.
- Use explicit unavailable states instead of fabricated defaults.
