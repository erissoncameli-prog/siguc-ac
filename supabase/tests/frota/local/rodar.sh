#!/usr/bin/env bash
# Testa as migrations 406, 407, 411, 412 e 416 (App Frota) num Postgres 16 local e descartável. Nada toca a produção.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54334
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
"${PSQL[@]}" -f "$DIR/00_stub.sql"
"${PSQL[@]}" -f "$RAIZ"/supabase/migrations/406_frota_hora_do_aparelho.sql -f "$RAIZ"/supabase/migrations/407_frota_funcoes_internas.sql
"${PSQL[@]}" -f "$DIR/10_hora_do_aparelho.sql"
"${PSQL[@]}" -f "$DIR/15_stub_avisos.sql"
sed -n '/^CREATE OR REPLACE FUNCTION frota_aprovar_viagem_multipla/,/^END;/p' "$RAIZ"/supabase/migrations/236_*.sql | sed '$a $$;' | "${PSQL[@]}"
"${PSQL[@]}" -f "$RAIZ"/supabase/migrations/411_app_erros.sql -f "$RAIZ"/supabase/migrations/412_frota_avisos_por_viagem.sql
"${PSQL[@]}" -f "$DIR/20_erros_e_avisos.sql"
echo "CREATE VIEW vw_frota_abastecimentos_detalhe WITH (security_invoker = true) AS SELECT a.*, v.placa, v.combustivel FROM frota_abastecimentos a JOIN frota_veiculos v ON v.id = a.veiculo_id;" | "${PSQL[@]}"
"${PSQL[@]}" -f "$RAIZ"/supabase/migrations/416_frota_cupom_fiscal.sql
"${PSQL[@]}" -f "$RAIZ"/supabase/migrations/416_frota_cupom_fiscal.sql
"${PSQL[@]}" -f "$DIR/30_cupom.sql"
