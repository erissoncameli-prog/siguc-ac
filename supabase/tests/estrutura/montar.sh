#!/usr/bin/env bash
# Junta num texto só o ensaio do organograma: retrato do acesso, migration 462 e a conferência. Termina com RAISE e ROLLBACK: nada fica gravado.
D="$(cd "$(dirname "$0")" && pwd)"; M="$D/../../migrations"
echo "BEGIN;"; cat "$D/05_retrato.sql"; echo "CREATE TEMP TABLE antes AS SELECT * FROM pg_temp.retrato();"
cat "$M/462_estrutura_organograma_sema.sql" "$D/10_organograma.sql"; echo "ROLLBACK;"
