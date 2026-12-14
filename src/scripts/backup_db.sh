#!/usr/bin/env bash
# ──────────────────────────────────────────────
# PostgreSQL backup script
# Run via cron: 0 3 * * * /path/to/backup_db.sh
# ──────────────────────────────────────────────
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
CONTAINER_NAME="investor_bot_db"
DB_NAME="${POSTGRES_DB:-investor_bot}"
DB_USER="${POSTGRES_USER:-investor_bot}"

BACKUP_FILE="${BACKUP_DIR}/investor_bot_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

echo "[$(date -Iseconds)] Starting PostgreSQL backup..."

docker exec "$CONTAINER_NAME" \
    pg_dump -U "$DB_USER" "$DB_NAME" \
    | gzip > "$BACKUP_FILE"

if [ $? -eq 0 ] && [ -s "$BACKUP_FILE" ]; then
    echo "[$(date -Iseconds)] Backup successful: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
else
    echo "[$(date -Iseconds)] ERROR: Backup failed or empty!" >&2
    exit 1
fi

# Clean up old backups
echo "[$(date -Iseconds)] Removing backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -name "investor_bot_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete

echo "[$(date -Iseconds)] Backup complete."
