#!/usr/bin/env bash
# Applies every migration to a throw-away local PostgreSQL cluster (with a minimal
# Supabase stand-in for auth/storage/roles) and runs the SQL security tests.
#
# Requirements: PostgreSQL 15+ server binaries (initdb, pg_ctl, psql) with the
# pg_trgm and unaccent extensions. Nothing touches a real Supabase project.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(pg_config --bindir 2>/dev/null || echo /usr/lib/postgresql/16/bin)}"
PORT="${PGTEST_PORT:-54329}"
WORK="$(mktemp -d /tmp/pilotehub-dbtest.XXXXXX)"
chmod 755 "$WORK"

run_pg() {
  # initdb refuses to run as root; use the postgres OS user when we are root.
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}

cleanup() {
  run_pg "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

if [ "$(id -u)" = "0" ]; then chown postgres "$WORK"; fi
run_pg "$PGBIN/initdb" -D "$WORK/data" -U postgres --auth=trust --encoding=UTF8 --locale=C.UTF-8 >/dev/null
run_pg "$PGBIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

PSQL=(psql -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)

echo "→ Supabase stand-in"
"${PSQL[@]}" -f "$ROOT/supabase/tests/stubs/supabase_stub.sql"

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "→ migration $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done

"${PSQL[@]}" -f "$ROOT/supabase/tests/stubs/test_helpers.sql"

status=0
for t in "$ROOT"/supabase/tests/*.sql; do
  echo "→ test $(basename "$t")"
  if ! "${PSQL[@]}" -o /dev/null -f "$t" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR): +/  \1 /'; then status=1; fi
done

if [ "${DB_TYPES_OUT:-}" != "" ]; then
  node "$ROOT/scripts/gen-db-types.mjs" "postgresql://postgres@localhost:$PORT/postgres?host=$WORK" > "$DB_TYPES_OUT"
  echo "→ wrote $DB_TYPES_OUT"
fi

if [ $status -ne 0 ]; then echo "✗ database tests failed"; exit 1; fi
echo "✓ all database tests passed"
