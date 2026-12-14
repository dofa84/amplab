#!/usr/bin/env bash
# Starts a throwaway local Postgres 16 on port 54329 and applies shim + migrations.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN=/usr/lib/postgresql/16/bin
DATA="${PGTEST_DIR:-$ROOT/.pgtest}"
PORT=54329
if [ ! -d "$DATA" ]; then
  mkdir -p "$DATA"; chown postgres "$DATA" 2>/dev/null || true
  su postgres -c "$PGBIN/initdb -D $DATA -A trust -U postgres" >/dev/null 2>&1 || $PGBIN/initdb -D "$DATA" -A trust -U postgres >/dev/null
fi
if ! $PGBIN/pg_isready -h localhost -p $PORT >/dev/null 2>&1; then
  (su postgres -c "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' -l $DATA/log start" || $PGBIN/pg_ctl -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/log" start) >/dev/null
  for i in $(seq 1 30); do $PGBIN/pg_isready -h localhost -p $PORT >/dev/null 2>&1 && break; sleep 0.3; done
fi
PSQL="psql -q -v ON_ERROR_STOP=1 -h localhost -p $PORT -U postgres"
$PSQL -d postgres -c "drop database if exists amplab_test" >/dev/null
$PSQL -d postgres -c "create database amplab_test" >/dev/null
$PSQL -d amplab_test -f "$ROOT/scripts/supabase-shim.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql; do [ -e "$f" ] && $PSQL -d amplab_test -f "$f" >/dev/null; done
[ -f "$ROOT/supabase/seed.sql" ] && $PSQL -d amplab_test -f "$ROOT/supabase/seed.sql" >/dev/null
echo "test db ready: postgres://postgres@localhost:$PORT/amplab_test"
