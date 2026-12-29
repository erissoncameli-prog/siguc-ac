#!/usr/bin/env bash
# Junta num texto só o ensaio do organograma: retrato do acesso, migrations 462 a 464 e a conferência. Termina com RAISE e ROLLBACK: nada fica gravado.
D="$(cd "$(dirname "$0")" && pwd)"; M="$D/../../migrations"
echo "BEGIN;"; cat "$D/05_retrato.sql"; echo "CREATE TEMP TABLE antes AS SELECT * FROM pg_temp.retrato();"
cat "$M/462_estrutura_organograma_sema.sql" "$M/463_estrutura_assessoria_do_gabinete.sql" "$M/464_estrutura_portaria_287.sql" "$D/10_organograma.sql"; echo "ROLLBACK;"
