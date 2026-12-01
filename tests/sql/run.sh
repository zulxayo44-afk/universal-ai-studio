#!/usr/bin/env bash
# Runs the migration against a local PostgreSQL with Supabase stubs, then the credit/RLS behaviour checks.
# Requires: local postgres + psql, run as a user that can `sudo -u postgres` (or set PSQL to your own command).
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL=${PSQL:-"sudo -u postgres psql"}
$PSQL -q -f tests/sql/supabase_stub.sql >/dev/null
$PSQL -q -v ON_ERROR_STOP=1 -d uas_test -f supabase/migrations/0001_init.sql >/dev/null
$PSQL -q -v ON_ERROR_STOP=1 -d uas_test -f supabase/migrations/0001_init.sql >/dev/null   # idempotent re-run
out=$($PSQL -At -F ' | ' -d uas_test -f tests/sql/behaviour.sql | grep ' | ')
echo "$out"
if echo "$out" | grep -q ' | f$'; then echo "FAILED"; exit 1; fi
echo "All database checks passed."
