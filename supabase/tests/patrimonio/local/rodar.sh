#!/usr/bin/env bash
# Testa o Patrimônio (migrations 463, 467, 470, 473 e o que a 474 dos Chamados e a 481 dos Projetos mudam nele) num Postgres 16 local e descartável. Nada toca a produção.
# rodar.sh --exemplo > tests/fixtures/patrimonio.json refaz os dados inventados dos testes de tela.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; T="$RAIZ/supabase/tests"; M="$RAIZ/supabase/migrations"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA="${PORTA:-54360}"
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c jit=off -c fsync=off' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
# o que o patrimônio usa do resto do sistema: setores e chefia (Tarefas), sino, itens do Fundo Amazônia e do ASL
"${PSQL[@]}" -f "$T/pulso/local/00_stub.sql" -f "$M/447_pulso_equipe.sql" -f "$T/tarefas/local/00_stub.sql" -f "$T/tarefas/local/05_pessoas.sql"
for m in 448_tarefas 450_tarefas_atividades 451_reunioes_presenca 452_comunicados; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$DIR/00_stub.sql" -f "$M/384_fundo_amazonia.sql" -f "$M/418_asl.sql" -f "$M/429_asl_temas.sql" -f "$DIR/05_dados.sql"
# duas vezes: rodar de novo não pode quebrar nem duplicar
for m in 463_patrimonio 463_patrimonio; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$DIR/07_modulos.sql"; for m in 467_patrimonio_modulos 467_patrimonio_modulos; do "${PSQL[@]}" -f "$M/$m.sql"; done
# os Chamados de TI leem o bem: a 470 mexe em duas funções deles, a 472 e a 474 (deles) vêm depois
"${PSQL[@]}" -c "INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5('DITEC')::uuid, 'DITEC', 'Divisão de Tecnologia da Informação', 'divisao', id FROM unidades_organizacionais WHERE sigla = 'DAF'" -f "$M/457_presenca_modelo_sema.sql" -f "$M/458_painel_reunioes.sql" -f "$M/461_estrutura_o_que_e_setor.sql" -f "$M/466_chamados_ti.sql" -f "$M/469_chamados_qr.sql"
for m in 470_patrimonio_ocorrencia_baixa 470_patrimonio_ocorrencia_baixa 472_chamados_painel 473_patrimonio_inventario 473_patrimonio_inventario 474_chamados_vida_equipamento 474_chamados_vida_equipamento; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$DIR/06_apoio.sql"
if [ "${1:-}" = "--exemplo" ]; then "${PSQL[@]}" -f "$DIR/90_exemplo.sql"; exit; fi
"${PSQL[@]}" -f "$M/481_projetos.sql"   # a lista de projetos é a mesma: mais três, e quem cuida de um projeto vê os bens dele
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_cadastro.sql" -f "$DIR/20_guarda.sql" -f "$DIR/30_modulos.sql" -f "$DIR/40_ocorrencia.sql" -f "$DIR/50_inventario.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
