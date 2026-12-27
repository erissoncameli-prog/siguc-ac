#!/usr/bin/env bash
# Testa a migration 435 (o registro de campo aceita toda atividade cadastrada) num Postgres 16 local e descartável. Nada toca a produção.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54337
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t -A)
OK=0
passa() { "${PSQL[@]}" -c "SET ROLE authenticated" -c "$2" >/dev/null 2>"$TMP/erro" && OK=$((OK+1)) || { echo "FALHOU: $1: $(head -1 "$TMP/erro")"; exit 1; }; }
recusa() { if "${PSQL[@]}" -c "SET ROLE authenticated" -c "$2" >/dev/null 2>"$TMP/erro"; then echo "FALHOU: $1 (foi aceito)"; exit 1; fi; grep -q "$3" "$TMP/erro" && OK=$((OK+1)) || { echo "FALHOU: $1: $(head -1 "$TMP/erro")"; exit 1; }; }
registro() { echo "INSERT INTO registros_campo (atividade) VALUES ('${1//\'/\'\'}')"; }
cadastro() { echo "INSERT INTO atividades_campo_catalogo (slug) VALUES ('${1//\'/\'\'}')"; }

# O que existia antes: tipo com valores fixos, catálogo com atividade que o tipo não conhece e a consulta que lê a coluna.
"${PSQL[@]}" <<'SQL'
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE TYPE atividade_campo AS ENUM ('fogo', 'outro');
CREATE TABLE atividades_campo_catalogo (id serial PRIMARY KEY, slug text UNIQUE NOT NULL, ordem int DEFAULT 1);
CREATE TABLE registros_campo (id serial PRIMARY KEY, atividade atividade_campo NOT NULL);
CREATE VIEW vw_registros_validacao WITH (security_invoker = on) AS SELECT * FROM registros_campo;
INSERT INTO atividades_campo_catalogo (slug) VALUES ('fogo'), ('fiscalizacao'), ('outro');
INSERT INTO registros_campo (atividade) VALUES ('fogo');
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated;
SQL
recusa "antes da 435 o registro é recusado" "$(registro fiscalizacao)" "invalid input value for enum"

# Duas vezes: a migration pode ser reaplicada.
for _ in 1 2; do "${PSQL[@]}" -1 -f "$RAIZ/supabase/migrations/435_brigadas_atividades_do_catalogo.sql"; done
passa  "atividade que já estava no catálogo" "$(registro fiscalizacao)"
passa  "cadastrar atividade nova" "$(cadastro ronda_a_noite)"
passa  "registro com a atividade nova" "$(registro ronda_a_noite)"
passa  "código com apóstrofo não quebra o comando" "$(cadastro "d'agua")"
passa  "registro com esse código" "$(registro "d'agua")"
passa  "mudar a ordem não mexe no tipo" "UPDATE atividades_campo_catalogo SET ordem = 9"
passa  "trocar o código" "UPDATE atividades_campo_catalogo SET slug = 'vigilancia' WHERE slug = 'fiscalizacao'"
passa  "registro com o código trocado" "$(registro vigilancia)"
passa  "registro antigo na fila, com o código de antes" "$(registro fiscalizacao)"
passa  "tirar do catálogo" "DELETE FROM atividades_campo_catalogo WHERE slug = 'ronda_a_noite'"
passa  "registro na fila com atividade que saiu do catálogo" "$(registro ronda_a_noite)"
recusa "atividade que nunca foi cadastrada" "$(registro inventada)" "invalid input value for enum"
recusa "código comprido demais" "$(cadastro "$(printf 'a%.0s' {1..64})")" "até 63 letras"
recusa "a função não é chamada de fora" "SELECT has_function_privilege('authenticated', 'trg_ativ_cat_liberar()', 'EXECUTE') OR 1/0 = 1" "division by zero"
[ "$("${PSQL[@]}" -c "SELECT count(*) || ' ' || count(*) FILTER (WHERE atividade = 'fogo') FROM vw_registros_validacao")" = "7 1" ] && OK=$((OK+1)) || { echo "FALHOU: a consulta não mostra os registros"; exit 1; }
echo "Brigadas, atividades do catálogo: $OK conferências"
