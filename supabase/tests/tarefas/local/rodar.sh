#!/usr/bin/env bash
# Testa o Painel de Tarefas (migrations 448 a 452, 457, 458, 461 e 463) num Postgres 16 local e descartável. Nada toca a produção.
# rodar.sh --exemplo > tests/fixtures/tarefas.json e rodar.sh --painel > tests/fixtures/reunioes.json refazem os dados inventados dos testes de tela.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54348
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c jit=off' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
# jit=off como em produção: ligado, cada consulta destas funções pequenas perde meio segundo compilando
export PGOPTIONS="-c client_min_messages=warning"
"${PSQL[@]}" -f "$RAIZ/supabase/tests/pulso/local/00_stub.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/447_pulso_equipe.sql"   # a 448 completa o sino que a 447 mudou
"${PSQL[@]}" -f "$DIR/00_stub.sql" -f "$DIR/05_pessoas.sql"
# duas vezes: rodar de novo não pode quebrar nem duplicar
for m in 448_tarefas 448_tarefas 449_pulso_tarefas_por_setor 449_pulso_tarefas_por_setor 450_tarefas_atividades 450_tarefas_atividades 451_reunioes_presenca 451_reunioes_presenca 452_comunicados 452_comunicados 457_presenca_modelo_sema 457_presenca_modelo_sema 458_painel_reunioes 458_painel_reunioes 461_estrutura_o_que_e_setor 461_estrutura_o_que_e_setor 463_estrutura_assessoria_do_gabinete; do "${PSQL[@]}" -f "$RAIZ/supabase/migrations/$m.sql"; done
if [ "${1:-}" = "--exemplo" ]; then "${PSQL[@]}" -f "$DIR/90_exemplo.sql"; exit; fi
if [ "${1:-}" = "--painel" ]; then "${PSQL[@]}" -f "$DIR/90_exemplo.sql" >/dev/null; "${PSQL[@]}" -f "$DIR/95_exemplo_painel.sql"; exit; fi
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_tarefas.sql" -f "$DIR/20_reunioes.sql" -f "$DIR/30_presenca.sql" -f "$DIR/40_comunicados.sql" -f "$DIR/50_painel.sql" -f "$DIR/60_o_que_e_setor.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
