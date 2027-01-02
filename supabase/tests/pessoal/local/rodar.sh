#!/usr/bin/env bash
# Testa o Quadro de pessoal (migrations 482, 483 e 488) num Postgres 16 local e descartável. Nada toca a produção. Pessoas, empresas, valores e CPF inventados.
# --exemplo refaz tests/fixtures/pessoal.json, os dados das telas.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"; T="$RAIZ/supabase/tests"; M="$RAIZ/supabase/migrations"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA="${PORTA:-54381}"
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c fsync=off' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
export PGOPTIONS="-c client_min_messages=warning"
"${PSQL[@]}" -f "$T/pulso/local/00_stub.sql" -f "$T/tarefas/local/00_stub.sql" -f "$T/tarefas/local/05_pessoas.sql" -f "$T/organograma/local/00_stub.sql" -f "$DIR/00_stub.sql"
for m in 465_organograma 468_servidores_sem_conta 482_quadro_pessoal 482_quadro_pessoal; do "${PSQL[@]}" -1 -f "$M/$m.sql"; done   # a 482 duas vezes: rodar de novo não pode quebrar nem duplicar
# A 483 ajusta duas funções da 480 no lugar: primeiro com as verdadeiras, para provar que acha o trecho; depois com as de 05_avisos.sql, que rodam sem as tabelas dos outros módulos
funcao() { sed -n "/^CREATE OR REPLACE FUNCTION $1(/,/^\(END \)\?\$\$;\$/p" "$M/${2:-480_roteiro_etapa3}.sql"; }
{ echo "SET check_function_bodies = off;"; funcao _renova_itens; funcao _rot_pode; funcao _rot_gente 479_roteiro_etapa2; cat "$M/483_pessoal_relatorios.sql" "$M/483_pessoal_relatorios.sql"; } > "$TMP/483a.sql"; "${PSQL[@]}" -1 -f "$TMP/483a.sql"
{ funcao renovacoes_rotina; } > "$TMP/rotina.sql"; "${PSQL[@]}" -f "$DIR/05_avisos.sql" -f "$TMP/rotina.sql"; "${PSQL[@]}" -1 -f "$M/483_pessoal_relatorios.sql"
for i in 1 2; do "${PSQL[@]}" -1 -f "$M/488_lei_528.sql"; done
if [ "${1:-}" = "--exemplo" ]; then   # refaz os dados inventados das telas
  "${PSQL[@]}" -f "$DIR/30_exemplo.sql" | sed '1,/^EXEMPLO$/d' > "$TMP/e.json"; python3 -c "import json,sys; json.dump(json.load(open(sys.argv[1])), open(sys.argv[2], 'w'), ensure_ascii=False, indent=1, sort_keys=True)" "$TMP/e.json" "$RAIZ/tests/fixtures/pessoal.json"; echo "tests/fixtures/pessoal.json refeito"; exit 0
fi
export PGOPTIONS="-c client_min_messages=notice"
"${PSQL[@]}" -f "$DIR/10_pessoas.sql" -f "$DIR/20_contratos.sql" -f "$DIR/25_lei_e_planilha.sql" -v "lei=$M/488_lei_528.sql" -f "$DIR/40_relatorios.sql" -f "$DIR/50_lei_528.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok|FALHOU|ERROR|TUDO CERTO'
