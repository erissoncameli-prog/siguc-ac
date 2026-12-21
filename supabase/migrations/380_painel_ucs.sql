-- 380 — Painel das UCs estaduais (Gestão › Painel das UCs)
--
-- Uma chamada com tudo o que o painel compara entre as UCs monitoradas
-- (car_sicar_ucs_monitoradas: as 9 estaduais): área, desmatamento por
-- ano (prodes_uc_ano), focos por temporada (focos_uc_mes), anos
-- publicados de cada fonte e o CAR da foto diária (car_sicar_*).
--
-- A função só AGREGA. Índice (ha por 1.000 ha), variação e tendência
-- (Mann-Kendall + Sen) são calculados na tela pelas MESMAS funções do
-- Painel de Fogo e Desmatamento (pfdTendencia, js/painel-fogo-
-- desmatamento.js) — nunca uma segunda conta.
--
-- Focos: só a série consolidada (origem 'serie_historica') é ano
-- fechado; ano que só tem o FIRMS diário sai como preliminar (a
-- temporada 2026 tem 1.390 focos no Acre na base, contra 14.527 em
-- 2025 — o diário está incompleto).
--
-- Acesso: o mesmo grupo Gestão (pode_ver('monitoramento')). SECURITY
-- DEFINER porque car_sicar_ucs_monitoradas não é executável pelo
-- cliente; nada de dado pessoal sai daqui (só contagens).

CREATE OR REPLACE FUNCTION public.painel_ucs_dados()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT coalesce(pode_ver('monitoramento'), false) THEN
    RAISE EXCEPTION 'painel: sem acesso ao grupo Gestão' USING ERRCODE = '42501';
  END IF;

  WITH m AS (SELECT uc_id FROM car_sicar_ucs_monitoradas()),
  u AS (
    SELECT uc.id, uc.codigo, uc.nome, uc.categoria::text AS categoria,
           round((st_area(uc.geom::geography) / 10000)::numeric, 0) AS area_ha
      FROM unidades_conservacao uc JOIN m ON m.uc_id = uc.id
  ),
  car AS (
    SELECT x.uc_id,
           count(*) FILTER (WHERE i.situacao IS DISTINCT FROM 'CA') AS vigentes,
           count(*) FILTER (WHERE i.situacao = 'CA') AS cancelados
      FROM car_sicar_imovel_uc x JOIN car_sicar_imoveis i USING (cod_imovel)
     WHERE x.ativo AND x.uc_id IN (SELECT uc_id FROM m)
     GROUP BY x.uc_id
  ),
  novos AS (
    SELECT a.uc_id, count(*) AS novos_30d, count(*) FILTER (WHERE a.classe = 'alta') AS alta_30d
      FROM car_sicar_analises a
     WHERE a.criado_em >= now() - interval '30 days' AND a.uc_id IN (SELECT uc_id FROM m)
     GROUP BY a.uc_id
  ),
  car_mes AS (
    SELECT x.uc_id, to_char(i.dat_criacao, 'YYYY-MM') AS mes, count(*) AS n
      FROM car_sicar_imovel_uc x JOIN car_sicar_imoveis i USING (cod_imovel)
     WHERE x.ativo AND i.dat_criacao IS NOT NULL AND x.uc_id IN (SELECT uc_id FROM m)
     GROUP BY 1, 2
  )
  SELECT jsonb_build_object(
    'ucs', (SELECT coalesce(jsonb_agg(jsonb_build_object(
              'id', u.id, 'codigo', u.codigo, 'nome', u.nome, 'categoria', u.categoria, 'area_ha', u.area_ha,
              'car_vigentes', coalesce(car.vigentes, 0), 'car_cancelados', coalesce(car.cancelados, 0),
              'car_novos_30d', coalesce(novos.novos_30d, 0), 'car_alta_30d', coalesce(novos.alta_30d, 0)
            ) ORDER BY u.codigo), '[]'::jsonb)
              FROM u LEFT JOIN car ON car.uc_id = u.id LEFT JOIN novos ON novos.uc_id = u.id),
    'prodes', (SELECT coalesce(jsonb_agg(jsonb_build_object('uc_id', p.uc_id, 'ano', p.ano, 'ha', round(p.area_ha::numeric, 1)) ORDER BY p.ano), '[]'::jsonb)
                 FROM prodes_uc_ano p WHERE p.uc_id IN (SELECT uc_id FROM m)),
    'prodes_anos', (SELECT coalesce(jsonb_agg(r.ano ORDER BY r.ano), '[]'::jsonb) FROM prodes_resumo_ano r),
    'focos', (SELECT coalesce(jsonb_agg(jsonb_build_object('uc_id', f.uc_id, 'ano', f.ano, 'n', f.n) ORDER BY f.ano), '[]'::jsonb)
                FROM (SELECT uc_id, ano, sum(focos)::int AS n FROM focos_uc_mes
                       WHERE uc_id IN (SELECT uc_id FROM m) GROUP BY 1, 2) f),
    'focos_anos', (SELECT coalesce(jsonb_agg(jsonb_build_object('ano', r.ano, 'origem', r.origem,
                     'ini', r.periodo_ini, 'fim', r.periodo_fim) ORDER BY r.ano), '[]'::jsonb) FROM focos_resumo_ano r),
    'car_mes', (SELECT coalesce(jsonb_agg(jsonb_build_object('uc_id', c.uc_id, 'mes', c.mes, 'n', c.n) ORDER BY c.mes), '[]'::jsonb) FROM car_mes c),
    'foto_em', (SELECT max(e.concluida_em) FROM car_sicar_execucoes e WHERE e.situacao = 'processada'),
    'gerado_em', now()
  ) INTO v;
  RETURN v;
END;
$$;

REVOKE ALL ON FUNCTION public.painel_ucs_dados() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.painel_ucs_dados() FROM anon;
GRANT EXECUTE ON FUNCTION public.painel_ucs_dados() TO authenticated;
