#!/usr/bin/env bash
# ──────────────────────────────────────────────
# PostgreSQL restore script
# Usage: ./restore_db.sh /backups/investor_bot_20260101_030000.sql.gz
# ──────────────────────────────────────────────
set -euo pipefail

if [ $# -ne 1 ]; then
    echo "Usage: $0 <backup_file.sql.gz>"
    exit 1
fi

BACKUP_FILE="$1"
CONTAINER_NAME="investor_bot_db"
DB_NAME="${POSTGRES_DB:-investor_bot}"
DB_USER="${POSTGRES_USER:-investor_bot}"

if [ ! -f "$BACKUP_FILE" ]; then
    echo "ERROR: Backup file not found: $BACKUP_FILE" >&2
    exit 1
fi

echo "⚠  WARNING: This will DROP and recreate the database '${DB_NAME}'."
echo "   Backup file: $BACKUP_FILE"
read -p "   Continue? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then
    echo "Aborted."
    exit 0
fi

echo "[$(date -Iseconds)] Dropping and recreating database..."
docker exec "$CONTAINER_NAME" psql -U "$DB_USER" -d postgres \
    -c "DROP DATABASE IF EXISTS ${DB_NAME};" \
    -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"

echo "[$(date -Iseconds)] Restoring from backup..."
gunzip -c "$BACKUP_FILE" | docker exec -i "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME"

echo "[$(date -Iseconds)] Restore complete."
