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
