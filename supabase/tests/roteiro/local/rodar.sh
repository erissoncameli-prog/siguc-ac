#!/usr/bin/env bash
# Testa o roteiro de primeiros cadastros (migrations 476, 479, 480, 485, 486, 487 e 489) num Postgres 16 local e descartável. Nada toca a produção.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; T="$RAIZ/supabase/tests"; P="$T/patrimonio/local"; M="$RAIZ/supabase/migrations"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA="${PORTA:-54374}"
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c jit=off -c fsync=off' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
# o mesmo banco dos testes do Patrimônio, com os Chamados de TI: setores e chefia (Tarefas), sino, itens do Fundo Amazônia e do ASL
"${PSQL[@]}" -f "$T/pulso/local/00_stub.sql" -f "$M/447_pulso_equipe.sql" -f "$T/tarefas/local/00_stub.sql" -f "$T/tarefas/local/05_pessoas.sql"
for m in 448_tarefas 450_tarefas_atividades 451_reunioes_presenca 452_comunicados; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$P/00_stub.sql" -f "$M/384_fundo_amazonia.sql" -f "$M/418_asl.sql" -f "$M/429_asl_temas.sql" -f "$P/05_dados.sql"
# duas vezes: rodar de novo não pode quebrar nem duplicar
for m in 463_patrimonio 463_patrimonio; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$P/07_modulos.sql"; for m in 467_patrimonio_modulos 467_patrimonio_modulos; do "${PSQL[@]}" -f "$M/$m.sql"; done
# os Chamados de TI leem o bem: a 470 mexe em duas funções deles, e a 472 (deles) vem depois
"${PSQL[@]}" -c "INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5('DITEC')::uuid, 'DITEC', 'Divisão de Tecnologia da Informação', 'divisao', id FROM unidades_organizacionais WHERE sigla = 'DAF'" -f "$M/457_presenca_modelo_sema.sql" -f "$M/458_painel_reunioes.sql" -f "$M/461_estrutura_o_que_e_setor.sql" -f "$M/466_chamados_ti.sql" -f "$M/469_chamados_qr.sql"
for m in 470_patrimonio_ocorrencia_baixa 470_patrimonio_ocorrencia_baixa 472_chamados_painel 473_patrimonio_inventario 473_patrimonio_inventario 474_chamados_vida_equipamento; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$P/06_apoio.sql"
"${PSQL[@]}" -f "$DIR/00_stub.sql"
for m in 476_roteiro_cadastros 476_roteiro_cadastros 479_roteiro_etapa2 479_roteiro_etapa2 480_roteiro_etapa3 480_roteiro_etapa3; do "${PSQL[@]}" -f "$M/$m.sql"; done
export PGOPTIONS="-c client_min_messages=notice"
# Depois das provas da 480, os módulos que vieram em seguida, de verdade e na ordem da produção (481 a 485): eles mexem nas funções do roteiro no lugar, e a 486 troca o que eles deixaram
modulos() {
  PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -c "DROP TABLE servidores" -c "INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5('ASPLAC')::uuid, 'ASPLAC', 'Assessoria de Planejamento', 'divisao', id FROM unidades_organizacionais WHERE sigla = 'DAF'" \
    -f "$T/projetos/local/05_dados.sql" -f "$M/481_projetos.sql" -f "$T/contratos/local/05_apoio.sql" -f "$M/465_organograma.sql" -f "$M/468_servidores_sem_conta.sql"
  for m in 482_quadro_pessoal 483_pessoal_relatorios 484_contratos 485_contratos_execucao; do PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -1 -f "$M/$m.sql"; done
}
{ "${PSQL[@]}" -f "$DIR/20_etapa2.sql" -f "$DIR/10_roteiro.sql" -f "$DIR/30_etapa3.sql" -f "$M/485_roteiro_pausa.sql" -f "$M/485_roteiro_pausa.sql" -f "$DIR/40_pausa.sql"
  modulos
  "${PSQL[@]}" -f "$M/486_roteiro_contratos_projetos.sql" -f "$M/486_roteiro_contratos_projetos.sql" -f "$DIR/50_contratos_projetos.sql"
  # a 487 com a Frota como está em produção, no lugar das duas tabelas resumidas do stub
  PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -c "DROP TABLE frota_contratos_combustivel, frota_fontes_recurso" -f "$T/contratos/local/06_frota.sql"
  for m in 487_contratos_ligacoes 487_contratos_ligacoes; do PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -1 -f "$M/$m.sql"; done
  "${PSQL[@]}" -f "$DIR/60_combustivel.sql"
  for m in 489_contratos_portal 489_contratos_portal; do PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -1 -f "$M/$m.sql"; done
  "${PSQL[@]}" -f "$DIR/70_portal.sql"; } 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
