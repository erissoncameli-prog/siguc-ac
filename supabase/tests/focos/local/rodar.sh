#!/usr/bin/env bash
# Testa os focos de calor (migrations 471, 475 e 477) num Postgres 16 local e descartável. Nada toca a produção nem a NASA.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; M="$(cd "$DIR/../../../.." && pwd)/supabase/migrations"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54371
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c jit=off -c fsync=off -c timezone=UTC' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
# duas vezes: rodar de novo não pode quebrar nem duplicar
"${PSQL[@]}" -f "$DIR/00_stub.sql" -f "$M/471_focos_satelites.sql" -f "$M/471_focos_satelites.sql" -f "$M/475_focos_terra_aqua.sql" -f "$M/475_focos_terra_aqua.sql" -f "$M/477_focos_so_viirs.sql" -f "$M/477_focos_so_viirs.sql"
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_focos.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
