#!/usr/bin/env bash
# Testa as migrations 410, 415, 416, 425 e 426 (Qualidade da Água) num Postgres 16 local e descartável. Nada toca a produção.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54336
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
"${PSQL[@]}" -f "$DIR/00_stub.sql"
[ -n "${SEM_410:-}" ] || "${PSQL[@]}" -f "$RAIZ"/supabase/migrations/410_agua_fechar_banco.sql
"${PSQL[@]}" -A -f "$DIR/10_fechar_banco.sql" | grep -v "^$"

# Entrega 3: as funções de cálculo são as de verdade, tiradas das migrations delas.
fn() { awk -v n="FUNCTION (public\\.)?$2\\(" '$0 ~ "^CREATE OR REPLACE " n {f=1} f {print} f && /^\$(function)?\$;?( |$)|^\$\$ LANGUAGE/ {print ";"; exit}' "$RAIZ"/supabase/migrations/$1; }
{ for f in agua_od_saturacao agua_iqa_q agua_calcular_iqa agua_iqa_faixa agua_conama_violacoes; do fn '249_*.sql' $f; done
  fn '254_*.sql' agua_valor_plausivel; fn '273_*.sql' agua_gps_faixa; fn '302_*.sql' agua_parametro_log; for f in agua_num_br agua_avaliar_coleta; do fn '302b_*.sql' $f; done; } > "$TMP/funcoes.sql"
"${PSQL[@]}" -c "DROP VIEW vw_agua_coletas_detalhe, vw_agua_baseline_ponto, vw_agua_valores_longos" -f "$TMP/funcoes.sql" -f "$DIR/19_antes_da_416.sql" -f "$RAIZ/supabase/migrations/415_agua_ordem_quatro_epocas.sql"
"${PSQL[@]}" -1 -f "$RAIZ/supabase/migrations/416_agua_campanhas_e_conama.sql"
"${PSQL[@]}" -A -f "$DIR/20_campanhas.sql" | grep -v "^$"
# A regra da data existe também no app (js/agua-campo.js, sem internet): as duas têm de dizer a mesma campanha em todos os dias.
"${PSQL[@]}" -A -F' ' -c "SELECT d::date, k.ano, k.ordem, c.nome, c.rotulo FROM generate_series('2026-01-01'::date, '2028-12-31', '1 day') d, _agua_campanha_da_data(d::date) k JOIN agua_campanhas c USING (ano, ordem) ORDER BY 1" > "$TMP/sql.txt"
node -e "const {aCampanhaDaData:f}=require('$RAIZ/js/agua-campo.js');for(let d=new Date('2026-01-01T12:00Z');d<new Date('2029-01-01');d=new Date(+d+864e5)){const s=d.toISOString().slice(0,10),c=f(s);console.log(s,c.ano,c.ordem,c.nome,c.rotulo)}" > "$TMP/js.txt"
diff "$TMP/sql.txt" "$TMP/js.txt" >/dev/null && echo "regra da data igual no banco e no app ($(wc -l < "$TMP/js.txt") dias)" || { echo "FALHOU: a regra da data difere entre o banco e o app"; diff "$TMP/sql.txt" "$TMP/js.txt" | head; exit 1; }
# Entrega 4: motivo quando falta GPS, foto ou medição. Duas vezes: a migration pode ser reaplicada.
"${PSQL[@]}" -f "$DIR/29_antes_da_425.sql"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$RAIZ/supabase/migrations/425_agua_motivo_de_falta.sql"; done
"${PSQL[@]}" -A -f "$DIR/30_motivo_de_falta.sql" | grep -v "^$"
# Entrega 5: mesa nova.
{ fn '270_*.sql' agua_excluir_coleta; } > "$TMP/excluir.sql"
"${PSQL[@]}" -f "$DIR/39_antes_da_426.sql" -f "$TMP/excluir.sql"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$RAIZ/supabase/migrations/426_agua_mesa_nova.sql"; done
"${PSQL[@]}" -A -f "$DIR/40_mesa_nova.sql" | grep -v "^$"
