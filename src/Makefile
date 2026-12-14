.PHONY: up down build logs restart status backup restore monitor setup-env

# ── Docker commands ──────────────────────────────────
up:
	docker compose up -d

down:
	docker compose down

build:
	docker compose build --no-cache

restart:
	docker compose restart

logs:
	docker compose logs -f --tail=100

logs-api:
	docker compose logs -f --tail=100 api

logs-db:
	docker compose logs -f --tail=100 postgres

# ── Status ───────────────────────────────────────────
status:
	docker compose ps

monitor:
	./scripts/monitor.sh

health:
	curl -s http://localhost:8000/health | python3 -m json.tool

# ── Database ─────────────────────────────────────────
backup:
	./scripts/backup_db.sh

restore:
	@echo "Usage: make restore FILE=/backups/investor_bot_XXXXXX.sql.gz"
	@test -n "$(FILE)" && ./scripts/restore_db.sh $(FILE)

db-shell:
	docker exec -it investor_bot_db psql -U investor_bot -d investor_bot

# ── Setup ────────────────────────────────────────────
setup-env:
	@test -f .env || (cp .env.example .env && echo "Created .env — edit it with real values!")
	@test -f .env && echo ".env already exists"
