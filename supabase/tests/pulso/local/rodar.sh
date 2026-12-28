#!/usr/bin/env bash
# Testa o Pulso da Equipe (migrations 447 e 449) num Postgres 16 local e descartável. Nada toca a produção.
# rodar.sh --exemplo > tests/fixtures/pulso.json refaz os dados inventados dos testes de tela.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54347
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
"${PSQL[@]}" -f "$DIR/00_stub.sql"
# duas vezes: rodar de novo não pode quebrar nem duplicar
for _ in 1 2; do "${PSQL[@]}" -f "$RAIZ/supabase/migrations/447_pulso_equipe.sql"; done
"${PSQL[@]}" -f "$RAIZ/supabase/tests/tarefas/local/00_stub.sql" -f "$RAIZ/supabase/migrations/448_tarefas.sql"   # a 449 usa o setor de cada pessoa, que é da 448
for _ in 1 2; do "${PSQL[@]}" -f "$RAIZ/supabase/migrations/449_pulso_tarefas_por_setor.sql"; done
"${PSQL[@]}" -f "$DIR/05_setores.sql"
if [ "${1:-}" = "--exemplo" ]; then "${PSQL[@]}" -f "$DIR/90_exemplo.sql"; exit; fi
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_pulso.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
