#!/usr/bin/env bash
# Testa as migrations 409 (testes) e 459 (cadastros) da limpeza do Frota num Postgres 16 local e descartável, com dados inventados. Nada toca a produção.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../../../.." && pwd)"; BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"; MIG="$RAIZ/supabase/migrations"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"; PORTA=54335
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t)
"${PSQL[@]}" -f "$DIR/00_base.sql"
# Os gatilhos de verdade: saldo do contrato, código e veículo em manutenção, tirados das próprias migrations
python3 - "$MIG" <<'P' > "$TMP/gatilhos.sql"
import re, sys, pathlib
m = pathlib.Path(sys.argv[1])
for arq, nomes in (('157_frota_manutencao.sql', ['frota_os_sync_veiculo']), ('168_frota_os_codigo.sql', ['frota_gerar_codigo_os']),
                   ('175_frota_abastecimentos.sql', ['frota_gerar_codigo_abastecimento']), ('185_frota_saldo_contrato.sql', ['frota_inicializar_saldo_contrato', 'frota_ajustar_saldo_contrato'])):
    s = (m / arq).read_text()
    for n in nomes:
        print(re.search(r'CREATE OR REPLACE FUNCTION ' + n + r'\(\).*?AS (\$\w*\$).*?\1;?', s, re.S).group(0).rstrip(';') + ';')
        for t in re.findall(r'CREATE TRIGGER [^;]*?EXECUTE FUNCTION ' + n + r'\(\);', s): print(t[t.rindex('CREATE TRIGGER'):])
P
"${PSQL[@]}" -f "$TMP/gatilhos.sql" -f "$RAIZ/supabase/migrations/409_frota_limpeza_testes.sql"
"${PSQL[@]}" -f "$DIR/10_limpeza.sql" -f "$DIR/20_cadastros.sql" 2>&1 | sed -n 's/^.*NOTICE:  //p; /ERROR\|FALHOU\|DETAIL\|CONTEXT/p' | tee "$TMP/saida"
! grep -q 'ERROR\|FALHOU' "$TMP/saida" && echo "$(grep -c '^ok' "$TMP/saida") conferências ok"
