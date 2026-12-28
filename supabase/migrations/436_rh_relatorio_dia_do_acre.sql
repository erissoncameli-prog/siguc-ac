-- 436: o relatório diário dos rios conta o dia do Acre, da meia-noite à meia-noite. Antes o dia era o de Londres (19h às 19h aqui).
-- Mesma assinatura e mesmas permissões; muda só a janela e o dia padrão. Teste: supabase/tests/rh/10_relatorio_diario.sql.
CREATE OR REPLACE FUNCTION public.rh_relatorio_diario(p_data date DEFAULT ((now() AT TIME ZONE 'America/Rio_Branco')::date))
 RETURNS TABLE(rio text, bacia text, n_estacoes bigint, nivel_medio_cm numeric, nivel_max_cm numeric, variacao_cm numeric, chuva_total_mm numeric, chuva_max_mm numeric, estacoes_em_cota bigint, pior_situacao text, detalhe jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH janela AS (
  SELECT m.*, e.rio AS e_rio, e.bacia AS e_bacia, e.nome AS e_nome, e.id AS eid,
         e.cota_atencao_cm, e.cota_alerta_cm, e.cota_inundacao_cm
    FROM rh_medicoes m
    JOIN rh_estacoes e ON e.id = m.estacao_id
   WHERE m.data_hora >= (p_data::timestamp AT TIME ZONE 'America/Rio_Branco')
     AND m.data_hora <  ((p_data + 1)::timestamp AT TIME ZONE 'America/Rio_Branco')
     AND e.ativo
),
por_estacao AS (
  SELECT j.eid, j.e_rio, j.e_bacia, j.e_nome,
         j.cota_atencao_cm, j.cota_alerta_cm, j.cota_inundacao_cm,
         MAX(j.nivel_cm) AS nivel_max,
         AVG(j.nivel_cm) AS nivel_medio,
         MAX(j.nivel_cm) - MIN(j.nivel_cm) AS amplitude,
         (SELECT j2.nivel_cm FROM janela j2 WHERE j2.eid = j.eid AND j2.nivel_cm IS NOT NULL
           ORDER BY j2.data_hora DESC LIMIT 1) AS nivel_fim,
         (SELECT j3.nivel_cm FROM janela j3 WHERE j3.eid = j.eid AND j3.nivel_cm IS NOT NULL
           ORDER BY j3.data_hora ASC LIMIT 1)  AS nivel_ini,
         SUM(j.chuva_mm) AS chuva
    FROM janela j
   GROUP BY j.eid, j.e_rio, j.e_bacia, j.e_nome, j.cota_atencao_cm, j.cota_alerta_cm, j.cota_inundacao_cm
),
com_situacao AS (
  SELECT p.*,
         CASE
           WHEN p.nivel_max IS NULL THEN NULL
           WHEN p.cota_inundacao_cm IS NOT NULL AND p.nivel_max >= p.cota_inundacao_cm THEN 'inundacao'
           WHEN p.cota_alerta_cm    IS NOT NULL AND p.nivel_max >= p.cota_alerta_cm    THEN 'alerta'
           WHEN p.cota_atencao_cm   IS NOT NULL AND p.nivel_max >= p.cota_atencao_cm   THEN 'atencao'
           WHEN p.cota_atencao_cm IS NULL AND p.cota_alerta_cm IS NULL AND p.cota_inundacao_cm IS NULL THEN NULL
           ELSE 'normal'
         END AS situacao
    FROM por_estacao p
)
SELECT COALESCE(cs.e_rio, 'Rio não informado')::text AS rio,
       MIN(cs.e_bacia)::text                         AS bacia,
       COUNT(*)                                      AS n_estacoes,
       ROUND(AVG(cs.nivel_medio), 1)                 AS nivel_medio_cm,
       MAX(cs.nivel_max)                             AS nivel_max_cm,
       ROUND(AVG(cs.nivel_fim - cs.nivel_ini), 1)    AS variacao_cm,
       ROUND(SUM(cs.chuva), 1)                       AS chuva_total_mm,
       MAX(cs.chuva)                                 AS chuva_max_mm,
       COUNT(*) FILTER (WHERE cs.situacao IN ('atencao','alerta','inundacao')) AS estacoes_em_cota,
       (ARRAY_AGG(cs.situacao ORDER BY CASE cs.situacao
          WHEN 'inundacao' THEN 1 WHEN 'alerta' THEN 2 WHEN 'atencao' THEN 3
          WHEN 'normal' THEN 4 ELSE 5 END) FILTER (WHERE cs.situacao IS NOT NULL))[1]::text AS pior_situacao,
       jsonb_agg(jsonb_build_object(
         'estacao_id', cs.eid, 'nome', cs.e_nome,
         'nivel_fim_cm', cs.nivel_fim, 'nivel_ini_cm', cs.nivel_ini,
         'variacao_cm', cs.nivel_fim - cs.nivel_ini,
         'amplitude_cm', cs.amplitude,
         'chuva_mm', cs.chuva, 'situacao', cs.situacao
       ) ORDER BY cs.e_nome) AS detalhe
  FROM com_situacao cs
 GROUP BY COALESCE(cs.e_rio, 'Rio não informado')
 ORDER BY 9 DESC, 7 DESC NULLS LAST, 1;
$function$;
