#!/usr/bin/env bash
# Testa o Organograma e os servidores sem conta (migrations 465 e 468) num Postgres 16 local e descartável. Nada toca a produção. Pessoas e setores inventados: os do Painel de Tarefas.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"; T="$RAIZ/supabase/tests"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54365
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
"${PSQL[@]}" -f "$T/pulso/local/00_stub.sql" -f "$T/tarefas/local/00_stub.sql" -f "$T/tarefas/local/05_pessoas.sql" -f "$DIR/00_stub.sql"
for m in 465_organograma 465_organograma 468_servidores_sem_conta 468_servidores_sem_conta; do "${PSQL[@]}" -f "$RAIZ/supabase/migrations/$m.sql"; done   # duas vezes: rodar de novo não pode quebrar nem duplicar
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_organograma.sql" -f "$DIR/20_servidores.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
