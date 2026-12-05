#!/usr/bin/env bash
# Prueba la función de My Finance en un Postgres local desechable: stub + migración + pruebas + rollback.
set -euo pipefail
cd "$(dirname "$0")/../../.."
BIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1); D=$(mktemp -d); PORT=${PGPORT_TEST:-5497}
cleanup(){ "$BIN/pg_ctl" -D "$D/data" stop -m immediate >/dev/null 2>&1 || su postgres -c "$BIN/pg_ctl -D $D/data stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$D"; }
trap cleanup EXIT
if [ "$(id -u)" = 0 ]; then chown -R postgres "$D"; su postgres -c "$BIN/initdb -D $D/data -A trust -U postgres >/dev/null && $BIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log start >/dev/null"
else "$BIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null; "$BIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D" -l "$D/log" start >/dev/null; fi
P="psql -h $D -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
for i in $(seq 1 20); do $P -d postgres -c 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
$P -d postgres -c 'create database t'
$P -d t -f tests/db/finance-agent/stub.sql
$P -d t -f supabase/pending/20261205120000_finance_agent.sql
$P -d t -o /dev/null -f tests/db/finance-agent/test.sql 2>&1 | sed -n 's/.*NOTICE:  //p;/TODAS/p'
$P -d t -f supabase/pending/20261205120000_finance_agent.rollback.sql
test "$($P -d t -tAc "select count(*) from pg_namespace where nspname='finance_agent'")" = 0
test "$($P -d t -tAc "select count(*) from public.hub_records where record_type='bank_tx'")" = 1
echo "Finance agent DB: migración, pruebas y rollback OK"
