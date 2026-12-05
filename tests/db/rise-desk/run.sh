#!/usr/bin/env bash
# Prueba la migración de Rise Desk en un Postgres local desechable (sin Docker):
# simulación mínima de Supabase + migración + 46 comprobaciones + rollback + reaplicación.
set -euo pipefail
cd "$(dirname "$0")/../../.."
BIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
D=$(mktemp -d); PORT=${PGPORT_TEST:-5499}
cleanup(){ "$BIN/pg_ctl" -D "$D/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$D"; }
trap cleanup EXIT
RUN=""; if [ "$(id -u)" = 0 ]; then chown -R postgres "$D"; RUN="sudo -u postgres"; command -v sudo >/dev/null || RUN="su postgres -c"; fi
if [ "$RUN" = "su postgres -c" ]; then
  su postgres -c "$BIN/initdb -D $D/data -A trust -U postgres >/dev/null && $BIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log start >/dev/null"
else
  $RUN "$BIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null
  $RUN "$BIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D" -l "$D/log" start >/dev/null
fi
P="psql -h $D -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
for i in $(seq 1 20); do $P -d postgres -c 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
$P -d postgres -c 'create database t'
$P -d t -f tests/db/rise-desk/supabase-stub.sql
$P -d t -f supabase/pending/20261205090000_rise_desk_agent_layer.sql
$P -d t -o /dev/null -f tests/db/rise-desk/rise-desk.test.sql 2>&1 | sed -n 's/.*NOTICE:  //p;/TODAS/p'
$P -d t -f supabase/pending/20261205090000_rise_desk_agent_layer.rollback.sql 2>/dev/null
test "$($P -d t -tAc "select count(*) from pg_tables where tablename like 'hub\_%' escape '\\'")" = 0
$P -d t -f supabase/pending/20261205090000_rise_desk_agent_layer.sql
echo "Rise Desk DB: migración, 46 comprobaciones, rollback y reaplicación OK"
