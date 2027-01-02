#!/usr/bin/env bash
# Testa os Contratos (migrations 484, 485, 487 e 488) num Postgres 16 local e descartável. Nada toca a produção.
# rodar.sh --exemplo > tests/fixtures/contratos.json refaz os dados inventados dos testes de tela; --exemplo-ligacoes > tests/fixtures/contratos-ligacoes.json, os da etapa 4.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; T="$RAIZ/supabase/tests"; M="$RAIZ/supabase/migrations"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA="${PORTA:-54381}"
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c jit=off -c fsync=off' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
# o que os contratos usam do resto do sistema, na ordem em que nasceu: setores e reuniões, Fundo Amazônia, ASL, Patrimônio Chamados (o sino) e Quadro de pessoal
"${PSQL[@]}" -f "$T/pulso/local/00_stub.sql" -f "$M/447_pulso_equipe.sql" -f "$T/tarefas/local/00_stub.sql" -f "$T/tarefas/local/05_pessoas.sql"
for m in 448_tarefas 450_tarefas_atividades 451_reunioes_presenca 452_comunicados; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$T/patrimonio/local/00_stub.sql" -f "$M/384_fundo_amazonia.sql" -f "$M/385_fundo_amazonia_relatorio.sql" -f "$M/418_asl.sql" -f "$M/429_asl_temas.sql" -f "$T/patrimonio/local/05_dados.sql" -f "$M/463_patrimonio.sql" -f "$T/patrimonio/local/07_modulos.sql" -f "$M/467_patrimonio_modulos.sql"
"${PSQL[@]}" -c "INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5(s)::uuid, s, n, 'divisao', id FROM unidades_organizacionais, (VALUES ('DITEC', 'Divisão de Tecnologia da Informação'), ('ASPLAC', 'Assessoria de Planejamento e Convênios')) z(s, n) WHERE sigla = 'DAF'" \
  -f "$M/457_presenca_modelo_sema.sql" -f "$M/458_painel_reunioes.sql" -f "$M/461_estrutura_o_que_e_setor.sql" -f "$M/466_chamados_ti.sql" -f "$M/469_chamados_qr.sql" -f "$M/470_patrimonio_ocorrencia_baixa.sql" -f "$M/472_chamados_painel.sql" -f "$M/473_patrimonio_inventario.sql" -f "$M/474_chamados_vida_equipamento.sql" -f "$T/projetos/local/05_dados.sql"
# as duas, duas vezes: rodar de novo não pode quebrar nem duplicar
"${PSQL[@]}" -f "$M/481_projetos.sql" -f "$DIR/05_apoio.sql" -f "$M/465_organograma.sql" -f "$M/468_servidores_sem_conta.sql" -f "$M/482_quadro_pessoal.sql"
"${PSQL[@]}" -f "$DIR/06_frota.sql"
# a 487 tira um trecho de _renova_itens (480): aqui basta o texto da função
"${PSQL[@]}" -c "SET check_function_bodies = off; $(sed -n '/^CREATE OR REPLACE FUNCTION _renova_itens/,/^\$\$;/p' "$M/480_roteiro_etapa3.sql")"
for m in 484_contratos 485_contratos_execucao 485_contratos_execucao; do "${PSQL[@]}" -1 -f "$M/$m.sql"; done
"${PSQL[@]}" -1 -c "SET check_function_bodies = off" -f "$M/487_contratos_ligacoes.sql"; "${PSQL[@]}" -1 -f "$M/487_contratos_ligacoes.sql"
for m in 488_contratos_portal 488_contratos_portal; do "${PSQL[@]}" -1 -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$T/patrimonio/local/06_apoio.sql"
if [ "${1:-}" = "--exemplo" ]; then "${PSQL[@]}" -f "$DIR/90_exemplo.sql"; exit; fi
if [ "${1:-}" = "--exemplo-ligacoes" ]; then "${PSQL[@]}" -o /dev/null -f "$DIR/90_exemplo.sql"; "${PSQL[@]}" -f "$DIR/91_exemplo_ligacoes.sql" | tail -n 2 | grep '^ *{'; exit; fi
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_contratos.sql" -f "$DIR/20_execucao.sql" -f "$DIR/30_ligacoes.sql" -f "$DIR/40_portal.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
