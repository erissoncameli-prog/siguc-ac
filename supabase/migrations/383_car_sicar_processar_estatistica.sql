-- 383 — Foto do SICAR: processamento não depende mais da sorte da estatística
--
-- A coleta agendada de 21/12/2026 19:24 UTC falhou com "statement timeout" ao
-- calcular quanto de cada imóvel cai em cada UC. As execuções anteriores (20 a
-- 40 s) passaram por SORTE: a rotina automática de estatística do Postgres
-- rodou no meio da gravação do staging. Quando ela não roda a tempo, o
-- planejador acha que car_sicar_staging tem 1 linha, põe o staging como laço
-- externo e refaz o ST_Subdivide das 9 UCs uma vez POR IMÓVEL (7.230 vezes) —
-- passa dos 2 minutos. Conferido com EXPLAIN em produção (transação desfeita):
-- sem ANALYZE, "Nested Loop … ProjectSet (st_subdivide)" por dentro; com ANALYZE,
-- o recorte sai uma vez e cada pedaço consulta o índice GIST do staging.
--
-- Duas travas, cada uma resolve sozinha:
--   1. ANALYZE car_sicar_staging antes da conta (estatística sempre atual — vale
--      também para car_sicar_comparar, que lê o staging logo depois);
--   2. WITH uc AS MATERIALIZED: o recorte das UCs é calculado uma vez, qualquer
--      que seja o plano.
--
-- Troca pontual no corpo ATUAL de produção (padrão da 349): aborta se o trecho
-- não aparecer exatamente uma vez — nunca recopia um corpo antigo.

DO $mig$
DECLARE
  v_def text := pg_get_functiondef('public.car_sicar_processar(uuid)'::regprocedure);
  v_ins text := 'INSERT INTO car_sicar_staging_uc (execucao_id, cod_imovel, uc_id, area_ha, pct)';
  v_with text := 'WITH uc AS (';
BEGIN
  IF (length(v_def) - length(replace(v_def, v_ins, ''))) / length(v_ins) <> 1 THEN
    RAISE EXCEPTION '383: trecho do INSERT não aparece exatamente 1 vez';
  END IF;
  IF (length(v_def) - length(replace(v_def, v_with, ''))) / length(v_with) <> 1 THEN
    RAISE EXCEPTION '383: trecho do WITH não aparece exatamente 1 vez';
  END IF;
  IF position('ANALYZE car_sicar_staging' IN v_def) > 0 THEN
    RAISE NOTICE '383: já aplicada'; RETURN;
  END IF;

  v_def := replace(v_def, v_ins,
    'ANALYZE car_sicar_staging;  -- 383: estatística atual antes da conta' || E'\n  ' || v_ins);
  v_def := replace(v_def, v_with, 'WITH uc AS MATERIALIZED (');
  EXECUTE v_def;
END
$mig$;
