-- 386 — Possível redeclaração de CAR cancelado em TODO o estoque das UCs estaduais
--
-- Até aqui a chance de redeclaração (car_sicar_comparar, 379) só era calculada
-- para CAR NOVO, visto depois da foto de base de 20/12/2026. Os CARs que já
-- existiam e foram inscritos sobre o desenho de um CAR cancelado nunca eram
-- olhados — e eram ~50 nas 9 UCs (medido em 22/12/2026). Pedido do dono:
-- "onde eu encontro os CAR que podem ter sido redeclarados, sob o mesmo polígono".
--
-- car_sicar_redeclaracoes = uma linha por CAR que segue valendo (ativo/pendente)
-- e que a MESMA regra do aviso diário (car_sicar_comparar) classifica com chance
-- média ou alta de redeclarar um CAR cancelado. Refeita por
-- car_sicar_redeclaracao_atualizar(), chamada todo dia pelo pós-processamento
-- da foto; CAR que deixa de entrar fica com ativo = false (nada se apaga).
-- Guarda também o desenho simplificado dos dois (dado público do WFS do SICAR)
-- para a tela desenhar um por cima do outro. Nada de titular: só mesmo/outro.

CREATE TABLE IF NOT EXISTS public.car_sicar_redeclaracoes (
  cod_imovel        text PRIMARY KEY,
  cod_cancelado     text NOT NULL,
  classe            text NOT NULL CHECK (classe IN ('alta', 'media')),
  relacao           text,
  titular           text,
  coincidencia      numeric,
  cobre_novo        numeric,
  cobre_cancelado   numeric,
  mesmo_tipo        boolean,
  mesmo_municipio   boolean,
  inscrito_em       timestamptz,
  cancelado_inscrito_em timestamptz,
  cancelado_desde   timestamptz,
  cancelado_desde_min timestamptz,
  motivos           text[] NOT NULL DEFAULT '{}',
  geom_imovel       jsonb,
  geom_cancelado    jsonb,
  ativo             boolean NOT NULL DEFAULT true,
  calculado_em      timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.car_sicar_redeclaracoes IS
  'Possível redeclaração de CAR cancelado (estoque das UCs estaduais). Regra = car_sicar_comparar; refeita por car_sicar_redeclaracao_atualizar (migration 386).';

ALTER TABLE public.car_sicar_redeclaracoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.car_sicar_redeclaracoes FROM anon, authenticated;
GRANT SELECT ON public.car_sicar_redeclaracoes TO authenticated;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'car_sicar_redeclaracoes' AND policyname = 'car_sicar_redeclaracoes_ver') THEN
    CREATE POLICY car_sicar_redeclaracoes_ver ON public.car_sicar_redeclaracoes
      FOR SELECT TO authenticated USING (pode_ver('monitoramento'));
  END IF;
END $$;

-- Por UC (a tela do CAR na UC filtra por uc_id).
CREATE OR REPLACE VIEW public.vw_car_sicar_redeclaracoes_uc
WITH (security_invoker = true) AS
SELECT x.uc_id, r.*
  FROM public.car_sicar_redeclaracoes r
  JOIN public.car_sicar_imovel_uc x ON x.cod_imovel = r.cod_imovel AND x.ativo
 WHERE r.ativo;
REVOKE ALL ON public.vw_car_sicar_redeclaracoes_uc FROM anon;
GRANT SELECT ON public.vw_car_sicar_redeclaracoes_uc TO authenticated;

CREATE OR REPLACE FUNCTION public.car_sicar_redeclaracao_atualizar(p_execucao uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r      record;
  j      jsonb;
  c      jsonb;
  v_ok   text[] := '{}';
  v_n    int := 0;
  v_cand int := 0;
  v_ini  timestamptz := clock_timestamp();
BEGIN
  -- Candidatos baratos: CAR que segue valendo, dentro de UC monitorada, com um
  -- cancelado (não AST, inscrito antes ou junto) de desenho parecido o bastante
  -- para a regra dar chance média ou alta (≥ 50% de coincidência ou de um dentro do outro).
  FOR r IN
    WITH ativos AS (
      SELECT DISTINCT i.cod_imovel, i.geom, i.dat_criacao, ST_Area(i.geom::geography) aa
        FROM car_sicar_imoveis i
        JOIN car_sicar_imovel_uc u ON u.cod_imovel = i.cod_imovel AND u.ativo
       WHERE i.situacao IS DISTINCT FROM 'CA' AND i.sumiu_em IS NULL AND i.geom IS NOT NULL
    ), pares AS (
      SELECT a.cod_imovel, a.aa, ST_Area(c.geom::geography) ca,
             ST_Area(ST_Intersection(ST_MakeValid(a.geom), ST_MakeValid(c.geom))::geography) inter
        FROM ativos a
        JOIN car_sicar_imoveis c ON c.geom && a.geom AND c.situacao = 'CA' AND c.cod_imovel <> a.cod_imovel
         AND coalesce(c.tipo_imovel, '') <> 'AST'
         AND (c.dat_criacao IS NULL OR a.dat_criacao IS NULL OR c.dat_criacao <= a.dat_criacao)
       WHERE ST_Intersects(c.geom, a.geom)
    )
    SELECT DISTINCT cod_imovel FROM pares
     WHERE inter / nullif(aa + ca - inter, 0) >= 0.5 OR inter / nullif(aa, 0) >= 0.5 OR inter / nullif(ca, 0) >= 0.5
  LOOP
    v_cand := v_cand + 1;
    j := car_sicar_comparar(r.cod_imovel, p_execucao);
    IF j IS NULL OR j->>'classe' NOT IN ('alta', 'media') THEN CONTINUE; END IF;
    SELECT e INTO c FROM jsonb_array_elements(j->'relacionados') e WHERE e->>'situacao' = 'CA' LIMIT 1;
    IF c IS NULL THEN CONTINUE; END IF;

    INSERT INTO car_sicar_redeclaracoes AS t (
      cod_imovel, cod_cancelado, classe, relacao, titular, coincidencia, cobre_novo, cobre_cancelado,
      mesmo_tipo, mesmo_municipio, inscrito_em, cancelado_inscrito_em, cancelado_desde, cancelado_desde_min,
      motivos, geom_imovel, geom_cancelado, ativo, calculado_em)
    SELECT r.cod_imovel, c->>'cod', j->>'classe', c->>'relacao', j->>'titular',
           (c->>'coincidencia')::numeric, (c->>'cobre_novo')::numeric, (c->>'cobre_outro')::numeric,
           (c->>'tipo') IS NOT DISTINCT FROM i.tipo_imovel, (c->>'municipio') IS NOT DISTINCT FROM i.municipio,
           i.dat_criacao, nullif(c->>'inscrito_em', '')::timestamptz,
           nullif(c->>'situacao_desde', '')::timestamptz, nullif(c->>'situacao_desde_min', '')::timestamptz,
           coalesce(ARRAY(SELECT jsonb_array_elements_text(j->'motivos')), '{}'),
           ST_AsGeoJSON(ST_SimplifyPreserveTopology(i.geom, 0.00002), 6)::jsonb,
           ST_AsGeoJSON(ST_SimplifyPreserveTopology(k.geom, 0.00002), 6)::jsonb,
           true, now()
      FROM car_sicar_imoveis i, car_sicar_imoveis k
     WHERE i.cod_imovel = r.cod_imovel AND k.cod_imovel = c->>'cod'
    ON CONFLICT (cod_imovel) DO UPDATE SET
      cod_cancelado = EXCLUDED.cod_cancelado, classe = EXCLUDED.classe, relacao = EXCLUDED.relacao,
      titular = EXCLUDED.titular, coincidencia = EXCLUDED.coincidencia, cobre_novo = EXCLUDED.cobre_novo,
      cobre_cancelado = EXCLUDED.cobre_cancelado, mesmo_tipo = EXCLUDED.mesmo_tipo,
      mesmo_municipio = EXCLUDED.mesmo_municipio, inscrito_em = EXCLUDED.inscrito_em,
      cancelado_inscrito_em = EXCLUDED.cancelado_inscrito_em, cancelado_desde = EXCLUDED.cancelado_desde,
      cancelado_desde_min = EXCLUDED.cancelado_desde_min, motivos = EXCLUDED.motivos,
      geom_imovel = EXCLUDED.geom_imovel, geom_cancelado = EXCLUDED.geom_cancelado,
      ativo = true, calculado_em = EXCLUDED.calculado_em;
    v_ok := array_append(v_ok, r.cod_imovel);
    v_n := v_n + 1;
  END LOOP;

  UPDATE car_sicar_redeclaracoes SET ativo = false, calculado_em = now()
   WHERE ativo AND NOT (cod_imovel = ANY (v_ok));

  RETURN jsonb_build_object('candidatos', v_cand, 'redeclaracoes', v_n,
                            'segundos', round(extract(epoch FROM clock_timestamp() - v_ini)::numeric, 1));
END $$;
REVOKE ALL ON FUNCTION public.car_sicar_redeclaracao_atualizar(uuid) FROM PUBLIC, anon, authenticated;

-- Pós-processamento da foto diária: análise do CAR novo, aviso e o estoque.
CREATE OR REPLACE FUNCTION public.car_sicar_pos_processar(p_execucao uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_exec car_sicar_execucoes%ROWTYPE; v_an int; v_av jsonb; v_re jsonb;
BEGIN
  SELECT * INTO v_exec FROM car_sicar_execucoes WHERE id = p_execucao;
  IF NOT FOUND OR v_exec.situacao <> 'processada' THEN
    RAISE EXCEPTION 'car_sicar: execução % não está processada', p_execucao;
  END IF;
  v_re := car_sicar_redeclaracao_atualizar(NULL);
  IF v_exec.linha_base THEN RETURN jsonb_build_object('linha_base', true, 'estoque', v_re); END IF;
  v_an := car_sicar_analisar(p_execucao);
  v_av := car_sicar_avisar(p_execucao);
  RETURN jsonb_build_object('analisados', v_an, 'estoque', v_re) || v_av;
END $$;
REVOKE ALL ON FUNCTION public.car_sicar_pos_processar(uuid) FROM PUBLIC, anon, authenticated;

-- Painel das UCs: quantos CARs com possível redeclaração cada UC tem (estoque).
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
  redecl AS (
    SELECT x.uc_id, count(*) AS n, count(*) FILTER (WHERE r.classe = 'alta') AS alta
      FROM car_sicar_redeclaracoes r JOIN car_sicar_imovel_uc x ON x.cod_imovel = r.cod_imovel AND x.ativo
     WHERE r.ativo AND x.uc_id IN (SELECT uc_id FROM m)
     GROUP BY x.uc_id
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
              'car_novos_30d', coalesce(novos.novos_30d, 0), 'car_alta_30d', coalesce(novos.alta_30d, 0),
              'car_redecl', coalesce(redecl.n, 0), 'car_redecl_alta', coalesce(redecl.alta, 0)
            ) ORDER BY u.codigo), '[]'::jsonb)
              FROM u LEFT JOIN car ON car.uc_id = u.id LEFT JOIN novos ON novos.uc_id = u.id
                     LEFT JOIN redecl ON redecl.uc_id = u.id),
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
