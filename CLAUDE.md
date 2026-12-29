# AI Investor Bot

Personal crypto bot running **PAPER TRADING ONLY** (virtual balances, Binance public market data) on BTC, ETH, SOL, BNB.
Active strategy: **v12** = SMA50 daily long (25% cap per coin) + RS-1 short ("Short giả định"), live on paper since 2026-12-22.
Current goal: collect forward paper results for v12, plus offline strategy research in `research/`.

**Always reply to the owner in Vietnamese.** Code, commits, docs and comments are in English.
The whole dashboard UI is in Vietnamese. Only these stay as they are: Profit Factor, Long/Short, SMA50, USDT, PAPER, R.

## Layout
- `src/`: FastAPI + Postgres backend. It covers the collector, the strategy (`app/strategy/sma_trend.py`), the paper executor, the scheduler, Telegram notifications (`app/notify/`), Alembic migrations and `tests/`.
- `frontend/`: Next.js dashboard (vitest).
- `research/`: offline backtest engine and research rounds (`r4_*` to `r7_*`). It never imports `src/` and never writes to the production DB. Reports are in `docs/research/`. The registry `research/registry/trials.jsonl` is append-only and hash-chained: never edit past lines.
- `docs/`: audits, the security guide (`docs/live-trading-security.md`) and research reports.

## Runtime (Docker, all on this Mac)
| Container | What it is |
|---|---|
| `investor_bot_api` | API on 127.0.0.1:8000, built from `src/`, env from `src/.env` |
| `investor_bot_db` | production Postgres (user and db `investor_bot`) |
| `investor_bot_nginx` | reverse proxy |
| `investor_bot_frontend` | `node:20` running `npm run build && npm start` on :3000; `frontend/` is bind-mounted |
| `aibot_test_pg` | throwaway test DB on 127.0.0.1:55432 (never production) |

## Commands (checked 2026-12-29)
- Status: `docker ps`, `curl -s localhost:8000/health`, `cd src && make status`.
- Production SQL, read-only unless asked: `docker exec investor_bot_db psql -U investor_bot -d investor_bot -c "..."`. The `postgres` role does not exist.
- Backend tests (about 4 min, run in background): `cd src && make test-db && ../.venv/bin/python -m pytest -q`.
  - `make test` alone calls the system `python` (3.15, no dependencies), so use the venv.
- Research tests: `.venv/bin/python -m pytest -q research/tests` from the repo root (about 15 min, run in background). Run heavy research jobs with `nice -n 19`.
- Frontend checks: `cd frontend && npm test && npm run typecheck && npm run lint`.
- Deploy backend: `cd src && docker compose up -d --build api`, wait for `(healthy)`, then check `/health` and the logs (`docker logs --tail 50 investor_bot_api`). Migrations run automatically on startup.
- Deploy frontend: `docker restart investor_bot_frontend` (it rebuilds on start; wait about 1–2 min, then `curl -sI localhost:3000`).
- One-click local start or stop: `./start.sh [start|stop|status|logs]`.
- New migration: `cd src && ../.venv/bin/alembic revision --autogenerate -m "..."`. Never change the production schema by hand.

## Python environment
- `.venv/` is at the repo root (git-ignored). It is Python 3.12 managed by uv, with `src/requirements-dev.txt`, numpy and pandas installed.
- The system Python 3.15 has no dependencies installed.
- If `.venv/` is missing, recreate it: `uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r src/requirements-dev.txt numpy pandas`.

## Daily workflow
1. Work only on branch `develop`.
2. Make one clear commit per task. The message says what was done. End it with the Co-Authored-By line.
3. Order of steps: tests pass → commit → deploy → live check → fast-forward `main` to `develop` → push both.
4. Commit, push and the merge into main are automatic: don't ask, unless the owner says otherwise for that task.
   - If `/usr/bin/git` complains about the Xcode license, use `/Library/Developer/CommandLineTools/usr/bin/git`.
   - Pushing needs a GitHub token. None is stored on this machine (by design).
   - If there is no token, commit locally and tell the owner a push is waiting. Never save a token in git config, files or memory.
5. Fix backend bugs without asking when they do not affect the strategy logic. Analyse the bug first.
6. Research phases may run on their own. **Ask before implementing or activating a new strategy in the bot.** Only the owner changes the active strategy.
7. Keep entry conditions strict. Never loosen them to get more trades. Never tune parameters just to make a backtest look profitable.
8. Report before and after each step. Never claim completion without test output.

## Hard rules
- PAPER ONLY. Never enable real-money trading, never send real Binance orders and never ask for withdrawal or trading API permissions.
- Secrets: never print, `cat`, echo, log or commit `src/.env` or any token or key. This includes the Telegram bot token, DB passwords and the GitHub token.
  - To check that a setting exists, test whether it is set without showing its value.
  - Tests blank `TELEGRAM_*` in `src/tests/conftest.py`, so a test run never sends real messages. Keep it that way.
- **Ask the owner first** before any of these:
  - anything that costs money;
  - deleting or resetting data (production DB rows, `backups/`, `research_data/`, docker volumes);
  - irreversible git operations (force-push, rewriting history, deleting branches, `reset --hard` on shared work);
  - publishing or sending anything to outside services or people, other than the existing Telegram entry and exit alerts.
- Stop only the processes you started. Do not stop the production containers unless you are deploying them.

## Gotchas
- Daily signals appear only after the 00:00 UTC daily close (07:00 Vietnam time). Scans run every 10 min, so "no trades for days" is normal in a bear market.
- Times are stored in UTC; the scheduler uses Asia/Ho_Chi_Minh.
- zsh does not run a whole command stored in a variable. Use a shell function instead, for example `q(){ docker exec investor_bot_db psql -U investor_bot -d investor_bot -c "$1"; }`.
- Host Node is v25. If `npm` or `next` breaks, run frontend tools in Docker: `docker run --rm -v $PWD/frontend:/app -v aibot_fe_node_modules:/app/node_modules -w /app node:20-bookworm npm test`.
- `research_data/` (frozen data snapshot, about 230 MB) and `backups/*.dump` are git-ignored. They exist only in this folder, not in a fresh clone or worktree.
- The settings class ignores unknown `.env` keys (`extra="ignore"`).
