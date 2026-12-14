#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════
# AI Investor Bot — One-Click Start
# Usage: ./start.sh [command]
#
# Commands:
#   start     Start everything (default)
#   stop      Stop everything
#   restart   Restart everything
#   status    Check status of all services
#   logs      Follow all logs
#   backend   Start backend only
#   frontend  Start frontend only
# ═══════════════════════════════════════════════════════
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$PROJECT_DIR/src"
FRONTEND_DIR="$PROJECT_DIR/frontend"
FRONTEND_PORT=3000

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

info()  { echo -e "${BLUE}[INFO]${NC} $1"; }
ok()    { echo -e "${GREEN}[OK]${NC} $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
fail()  { echo -e "${RED}[ERROR]${NC} $1"; }

# ── Pre-flight checks ───────────────────────────────────

check_docker() {
    if ! command -v docker &>/dev/null; then
        fail "Docker is not installed. Install from https://docs.docker.com/get-docker/"
        exit 1
    fi
    if ! docker info &>/dev/null; then
        fail "Docker is not running. Please start Docker Desktop."
        exit 1
    fi
    ok "Docker is running"
}

check_node() {
    if ! command -v node &>/dev/null; then
        fail "Node.js is not installed. Install from https://nodejs.org/"
        exit 1
    fi
    ok "Node.js $(node -v)"
}

check_npm() {
    if ! command -v npm &>/dev/null; then
        fail "npm is not installed."
        exit 1
    fi
    ok "npm $(npm -v)"
}

# ── .env setup ───────────────────────────────────────────

setup_env() {
    if [ ! -f "$BACKEND_DIR/.env" ]; then
        info "Creating .env from template..."
        cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"

        # Generate secure passwords automatically
        SECRET_KEY=$(openssl rand -hex 32 2>/dev/null || head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
        DB_PASSWORD=$(openssl rand -hex 16 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')

        # Replace placeholders
        if [[ "$OSTYPE" == "darwin"* ]]; then
            sed -i '' "s/CHANGE_ME_TO_A_STRONG_PASSWORD/$DB_PASSWORD/" "$BACKEND_DIR/.env"
            sed -i '' "s/CHANGE_ME_GENERATE_WITH_openssl_rand_hex_32/$SECRET_KEY/" "$BACKEND_DIR/.env"
            sed -i '' "s/DEBUG=false/DEBUG=true/" "$BACKEND_DIR/.env"
        else
            sed -i "s/CHANGE_ME_TO_A_STRONG_PASSWORD/$DB_PASSWORD/" "$BACKEND_DIR/.env"
            sed -i "s/CHANGE_ME_GENERATE_WITH_openssl_rand_hex_32/$SECRET_KEY/" "$BACKEND_DIR/.env"
            sed -i "s/DEBUG=false/DEBUG=true/" "$BACKEND_DIR/.env"
        fi

        ok ".env created with secure auto-generated passwords"
    else
        ok ".env already exists"
    fi
}

# ── Frontend dependencies ────────────────────────────────

install_frontend_deps() {
    if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
        info "Installing frontend dependencies..."
        cd "$FRONTEND_DIR" && npm install --silent 2>&1 | tail -1
        ok "Frontend dependencies installed"
    else
        ok "Frontend dependencies already installed"
    fi
}

# ── Start services ───────────────────────────────────────

start_backend() {
    info "Starting backend (PostgreSQL + API + Nginx)..."
    cd "$BACKEND_DIR"
    docker compose up -d --build 2>&1 | tail -3

    # Wait for health check
    info "Waiting for API to be ready..."
    for i in $(seq 1 30); do
        if curl -s http://localhost:8000/health | grep -q '"status"' 2>/dev/null; then
            ok "Backend is healthy"
            return 0
        fi
        sleep 2
    done
    warn "Backend may still be starting. Check: curl http://localhost:8000/health"
}

start_frontend() {
    # Kill any existing frontend process on the port
    lsof -ti :$FRONTEND_PORT 2>/dev/null | xargs kill 2>/dev/null || true
    sleep 1

    info "Starting frontend on port $FRONTEND_PORT..."
    cd "$FRONTEND_DIR"
    npx next dev -p $FRONTEND_PORT > /tmp/ai_investor_bot_frontend.log 2>&1 &
    FRONTEND_PID=$!
    echo "$FRONTEND_PID" > /tmp/ai_investor_bot_frontend.pid

    # Wait for frontend to compile
    for i in $(seq 1 30); do
        if curl -s -o /dev/null -w "%{http_code}" http://localhost:$FRONTEND_PORT/ 2>/dev/null | grep -q "200"; then
            ok "Frontend is running at http://localhost:$FRONTEND_PORT"
            return 0
        fi
        sleep 2
    done
    warn "Frontend may still be compiling. Check: http://localhost:$FRONTEND_PORT"
}

# ── Stop services ────────────────────────────────────────

stop_backend() {
    info "Stopping backend..."
    cd "$BACKEND_DIR"
    docker compose down 2>&1 | tail -2
    ok "Backend stopped"
}

stop_frontend() {
    info "Stopping frontend..."
    if [ -f /tmp/ai_investor_bot_frontend.pid ]; then
        kill "$(cat /tmp/ai_investor_bot_frontend.pid)" 2>/dev/null || true
        rm -f /tmp/ai_investor_bot_frontend.pid
    fi
    lsof -ti :$FRONTEND_PORT 2>/dev/null | xargs kill 2>/dev/null || true
    ok "Frontend stopped"
}

# ── Status ───────────────────────────────────────────────

show_status() {
    echo ""
    echo "═══════════════════════════════════════"
    echo "  AI Investor Bot — Status"
    echo "═══════════════════════════════════════"
    echo ""

    # Backend
    echo "Backend:"
    for svc in investor_bot_db investor_bot_api investor_bot_nginx; do
        STATUS=$(docker inspect --format='{{.State.Status}}' "$svc" 2>/dev/null || echo "not running")
        if [ "$STATUS" = "running" ]; then
            echo -e "  ${GREEN}●${NC} $svc: running"
        else
            echo -e "  ${RED}●${NC} $svc: $STATUS"
        fi
    done

    # API health
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/health 2>/dev/null || echo "000")
    if [ "$HTTP" = "200" ]; then
        echo -e "  ${GREEN}●${NC} API health: OK"
    else
        echo -e "  ${RED}●${NC} API health: not responding (HTTP $HTTP)"
    fi

    echo ""

    # Frontend
    echo "Frontend:"
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:$FRONTEND_PORT/ 2>/dev/null || echo "000")
    if [ "$HTTP" = "200" ]; then
        echo -e "  ${GREEN}●${NC} Next.js: running at http://localhost:$FRONTEND_PORT"
    else
        echo -e "  ${RED}●${NC} Next.js: not running"
    fi

    echo ""
    echo "═══════════════════════════════════════"

    # Swagger docs
    if curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/docs 2>/dev/null | grep -q "200"; then
        echo -e "  API Docs:  ${BLUE}http://localhost:8000/docs${NC}"
    fi
    echo -e "  Dashboard: ${BLUE}http://localhost:$FRONTEND_PORT${NC}"
    echo ""
}

# ── Main ─────────────────────────────────────────────────

COMMAND="${1:-start}"

case "$COMMAND" in
    start)
        echo ""
        echo "═══════════════════════════════════════"
        echo "  AI Investor Bot — Starting"
        echo "═══════════════════════════════════════"
        echo ""
        check_docker
        check_node
        check_npm
        echo ""
        setup_env
        install_frontend_deps
        echo ""
        start_backend
        start_frontend
        echo ""
        show_status
        ;;
    stop)
        stop_frontend
        stop_backend
        ;;
    restart)
        stop_frontend
        stop_backend
        sleep 2
        $0 start
        ;;
    status)
        show_status
        ;;
    logs)
        cd "$BACKEND_DIR" && docker compose logs -f --tail=50
        ;;
    backend)
        check_docker
        setup_env
        start_backend
        ;;
    frontend)
        check_node
        install_frontend_deps
        start_frontend
        ;;
    *)
        echo "Usage: $0 {start|stop|restart|status|logs|backend|frontend}"
        exit 1
        ;;
esac
