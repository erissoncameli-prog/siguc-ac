#!/usr/bin/env bash
# Testa os Chamados de TI (migrations 466, 469 e 472) num Postgres 16 local e descartável. Nada toca a produção.
# rodar.sh --exemplo > tests/fixtures/chamados.json refaz os dados inventados dos testes de tela.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; T="$RAIZ/supabase/tests"; M="$RAIZ/supabase/migrations"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54366
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c jit=off -c fsync=off' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
# o que os chamados usam do resto do sistema: setores e chefia (Tarefas), sino e os bens do Patrimônio
"${PSQL[@]}" -f "$T/pulso/local/00_stub.sql" -f "$M/447_pulso_equipe.sql" -f "$T/tarefas/local/00_stub.sql" -f "$T/tarefas/local/05_pessoas.sql"
for m in 448_tarefas 450_tarefas_atividades 451_reunioes_presenca 452_comunicados; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$DIR/00_stub.sql" -f "$M/457_presenca_modelo_sema.sql" -f "$M/458_painel_reunioes.sql" -f "$M/461_estrutura_o_que_e_setor.sql"
for m in 384_fundo_amazonia 418_asl 429_asl_temas 463_patrimonio; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$DIR/05_dados.sql"
# duas vezes: rodar de novo não pode quebrar nem duplicar
# a ordem de produção: a 467 e a 470 do Patrimônio entram no meio
# (as pessoas 17 a 19 de lá têm outro número aqui, onde já são outras)
sed -E "s/0000000000(1[789])'/0000000090\1'/g" "$T/patrimonio/local/07_modulos.sql" | "${PSQL[@]}" -f - -f "$M/467_patrimonio_modulos.sql"
for m in 466_chamados_ti 466_chamados_ti 469_chamados_qr 469_chamados_qr 470_patrimonio_ocorrencia_baixa 472_chamados_painel 472_chamados_painel 473_patrimonio_inventario 474_chamados_vida_equipamento 474_chamados_vida_equipamento; do "${PSQL[@]}" -f "$M/$m.sql"; done
"${PSQL[@]}" -f "$DIR/06_apoio.sql"
if [ "${1:-}" = "--exemplo" ]; then "${PSQL[@]}" -f "$DIR/90_exemplo.sql"; exit; fi
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_chamados.sql" -f "$DIR/20_equipamentos.sql" -f "$DIR/30_qr.sql" -f "$DIR/40_painel.sql" -f "$DIR/50_vida.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
