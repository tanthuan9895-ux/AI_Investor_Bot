.PHONY: up down build logs restart status backup restore monitor setup-env test test-db test-db-stop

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

# ── Tests ────────────────────────────────────────────
# Disposable PostgreSQL for tests (port 55432, never the production DB)
TEST_PG = aibot_test_pg
test-db:
	@docker inspect $(TEST_PG) >/dev/null 2>&1 || docker run -d --name $(TEST_PG) \
		-e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=aibot_test \
		-p 127.0.0.1:55432:5432 postgres:16-alpine
	@docker start $(TEST_PG) >/dev/null
	@until docker exec $(TEST_PG) pg_isready -U test >/dev/null 2>&1; do sleep 1; done
	@echo "Test DB ready on 127.0.0.1:55432"

test: test-db
	python -m pytest

test-db-stop:
	docker rm -f $(TEST_PG)
