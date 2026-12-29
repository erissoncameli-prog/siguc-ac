#!/usr/bin/env bash
# Testa as migrations 399/400 (fluxo da pesquisa) num Postgres 16 local e descartável. Nada toca a produção.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54333
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
"${PSQL[@]}" -f "$DIR/00_stub.sql"
for f in "$RAIZ"/supabase/migrations/399_*.sql "$RAIZ"/supabase/migrations/40[0-9]*_pesquisa_*.sql "$RAIZ"/supabase/migrations/4[1-9][0-9]*_pesquisa_*.sql; do grep -q lgpd_documento_versoes "$f" && continue; echo "· $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f "$DIR/20_fluxo.sql"
"${PSQL[@]}" -f "$DIR/30_campo.sql"
"${PSQL[@]}" -f "$DIR/40_acervo_pdf.sql"
"${PSQL[@]}" -f "$DIR/50_acervo_capa.sql"
"${PSQL[@]}" -f "$DIR/60_autorizacoes.sql"
"${PSQL[@]}" -f "$DIR/70_assuntos.sql"
"${PSQL[@]}" -f "$DIR/80_coleta_foto_correcao.sql"
"${PSQL[@]}" -f "$DIR/90_app_equipe.sql"
