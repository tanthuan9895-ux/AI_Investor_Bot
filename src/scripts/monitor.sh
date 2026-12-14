#!/usr/bin/env bash
# ──────────────────────────────────────────────
# System monitoring script
# Checks: containers, disk, memory, CPU, DB connectivity
# ──────────────────────────────────────────────
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

pass() { echo -e "  ${GREEN}✓${NC} $1"; }
warn() { echo -e "  ${YELLOW}⚠${NC} $1"; }
fail() { echo -e "  ${RED}✗${NC} $1"; ERRORS=$((ERRORS + 1)); }

ERRORS=0

echo "═══════════════════════════════════════"
echo "  AI Investor Bot — System Health"
echo "  $(date -Iseconds)"
echo "═══════════════════════════════════════"
echo ""

# ── Docker containers ──
echo "Docker Containers:"
for svc in investor_bot_db investor_bot_api investor_bot_nginx; do
    STATUS=$(docker inspect --format='{{.State.Status}}' "$svc" 2>/dev/null || echo "not_found")
    HEALTH=$(docker inspect --format='{{.State.Health.Status}}' "$svc" 2>/dev/null || echo "unknown")
    if [ "$STATUS" = "running" ] && [ "$HEALTH" = "healthy" ]; then
        pass "$svc: running (healthy)"
    elif [ "$STATUS" = "running" ]; then
        warn "$svc: running (health: $HEALTH)"
    else
        fail "$svc: $STATUS"
    fi
done
echo ""

# ── Disk usage ──
echo "Disk Usage:"
DISK_PERCENT=$(df / | awk 'NR==2 {gsub("%",""); print $5}')
if [ "$DISK_PERCENT" -lt 80 ]; then
    pass "Root disk: ${DISK_PERCENT}% used"
elif [ "$DISK_PERCENT" -lt 90 ]; then
    warn "Root disk: ${DISK_PERCENT}% used (getting full)"
else
    fail "Root disk: ${DISK_PERCENT}% used (CRITICAL)"
fi
echo ""

# ── Memory ──
echo "Memory:"
if command -v free &>/dev/null; then
    MEM_AVAILABLE=$(free -m | awk '/Mem:/ {print $7}')
    MEM_TOTAL=$(free -m | awk '/Mem:/ {print $2}')
    if [ "$MEM_AVAILABLE" -gt 500 ]; then
        pass "Available: ${MEM_AVAILABLE}MB / ${MEM_TOTAL}MB total"
    else
        warn "Available: ${MEM_AVAILABLE}MB / ${MEM_TOTAL}MB total (low)"
    fi
else
    warn "free command not available (macOS — check Activity Monitor)"
fi
echo ""

# ── API health ──
echo "API Health:"
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/health 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ]; then
    pass "API responding (HTTP 200)"
else
    fail "API not responding (HTTP $HTTP_CODE)"
fi
echo ""

# ── Database connectivity ──
echo "Database:"
DB_CHECK=$(docker exec investor_bot_db pg_isready -U "${POSTGRES_USER:-investor_bot}" 2>/dev/null || echo "failed")
if echo "$DB_CHECK" | grep -q "accepting connections"; then
    pass "PostgreSQL accepting connections"
else
    fail "PostgreSQL not ready"
fi
echo ""

# ── Summary ──
echo "═══════════════════════════════════════"
if [ "$ERRORS" -eq 0 ]; then
    echo -e "  ${GREEN}All checks passed${NC}"
else
    echo -e "  ${RED}${ERRORS} check(s) failed${NC}"
fi
echo "═══════════════════════════════════════"

exit "$ERRORS"
