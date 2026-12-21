# AI Investor Bot

Personal AI-assisted crypto trading research system.

## Phase 1 — Infrastructure

### Quick Start (Local Development)

```bash
# 1. Create environment file
cp .env.example .env
# Edit .env with real passwords

# 2. Build and start
make build
make up

# 3. Verify
make health
make monitor
```

### VPS Deployment

```bash
# 1. On fresh Ubuntu 24.04 VPS (as root):
sudo bash scripts/setup_vps.sh

# 2. As botadmin, copy project to /opt/investor_bot
# 3. Create .env, then:
make build && make up
```

### Common Commands

| Command | Description |
|---------|-------------|
| `make up` | Start all services |
| `make down` | Stop all services |
| `make logs` | Follow all logs |
| `make status` | Show container status |
| `make health` | Check API health |
| `make monitor` | Full system health check |
| `make backup` | Run database backup |
| `make db-shell` | Open PostgreSQL shell |

### Architecture

```
nginx (port 80/443) → api (port 8000) → postgres (private network)
```

- PostgreSQL is **never** exposed publicly
- API binds to localhost only; Nginx handles external access
- All timestamps stored in UTC; scheduler uses Asia/Ho_Chi_Minh

### Database migrations

Schema changes are managed with Alembic (`alembic/versions/`). Migrations run automatically
on API startup (`init_db()` → `alembic upgrade head`). To create a new migration:

```bash
alembic revision --autogenerate -m "describe change"   # review the generated file!
```

### Tests

```bash
pip install -r requirements-dev.txt
make test        # starts a disposable PostgreSQL on 127.0.0.1:55432, then runs pytest
```

Tests refuse to run against any database whose name does not end in `_test`.
