#!/usr/bin/env bash
set -euo pipefail

# Backup terkompresi PostgreSQL PasalAI dengan retensi 14 hari
BACKUP_DIR="${BACKUP_DIR:-/var/backups/pasalai}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_FILE="${BACKUP_DIR}/pasalai_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

if [[ -z "${PGHOST:-}" || -z "${PGUSER:-}" || -z "${PGDATABASE:-}" ]]; then
  echo "Error: PGHOST, PGUSER, dan PGDATABASE wajib diset." >&2
  exit 1
fi

pg_dump --no-owner --no-acl --format=plain | gzip -9 > "${TARGET_FILE}"
find "${BACKUP_DIR}" -type f -name "pasalai_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete

echo "Backup selesai: ${TARGET_FILE}"
