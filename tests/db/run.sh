#!/usr/bin/env bash
# Runs the database security tests against a throwaway local Postgres.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres tests/db/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=olc_test_$$
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/supabase-stub.sql >/dev/null
for f in supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null
done
for t in tests/db/*.test.sql; do
  echo "== $t"
  psql -q -v ON_ERROR_STOP=1 -o /dev/null -d "$DB" -f "$t" 2>&1 | sed "s/^psql:[^ ]* NOTICE:  /  /"
done
echo "All database tests passed."
