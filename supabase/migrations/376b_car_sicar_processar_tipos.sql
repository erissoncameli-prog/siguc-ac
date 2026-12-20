-- ============================================================
-- 376b_car_sicar_processar_tipos.sql
-- Correção da 376, achada pelo teste em produção (transação desfeita):
-- NULL sem tipo nos ramos do UNION ALL vira text e não casa com uc_id
-- (uuid) — "UNION types text and uuid cannot be matched" em toda execução
-- que não fosse a linha de base. O arquivo da 376 já foi corrigido para
-- bancos novos; aqui só se recria a função.
-- ============================================================
CREATE OR REPLACE FUNCTION public.car_sicar_processar(p_execucao uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_exec       car_sicar_execucoes%ROWTYPE;
  v_agora      timestamptz := clock_timestamp();
  v_base       boolean;
  v_anterior   timestamptz;
  v_novo_desde timestamptz;
  v_baixados   int;
  v_na_area    int;
  v_eventos    int;
  v_resumo     jsonb;
BEGIN
  SELECT * INTO v_exec FROM car_sicar_execucoes WHERE id = p_execucao FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'car_sicar: execução % não existe', p_execucao; END IF;
  IF v_exec.situacao <> 'baixando' THEN RAISE EXCEPTION 'car_sicar: execução já está %', v_exec.situacao; END IF;

  SELECT count(*) INTO v_baixados FROM car_sicar_staging WHERE execucao_id = p_execucao;
  IF coalesce(v_baixados, 0) = 0 THEN RAISE EXCEPTION 'car_sicar: nada baixado — nada processado'; END IF;

  -- Linha de base = nunca houve execução processada.
  SELECT max(concluida_em) INTO v_anterior FROM car_sicar_execucoes WHERE situacao = 'processada';
  v_base := v_anterior IS NULL;
  -- "Novo" = inscrito depois da foto anterior (7 dias de folga para execução que falhou).
  v_novo_desde := coalesce(v_anterior, v_agora) - interval '7 days';

  -- Quanto de cada imóvel cai em cada UC monitorada. UC em pedaços: interseção
  -- rápida e área exata (os pedaços não se sobrepõem). Abaixo de 0,01 ha é
  -- ruído de divisa.
  INSERT INTO car_sicar_staging_uc (execucao_id, cod_imovel, uc_id, area_ha, pct)
  WITH uc AS (
    SELECT u.id AS uc_id, ST_Subdivide(u.geom, 256) AS geom
      FROM unidades_conservacao u JOIN car_sicar_ucs_monitoradas() m ON m.uc_id = u.id
  ), x AS (
    SELECT s.cod_imovel, uc.uc_id,
           sum(ST_Area(ST_Intersection(s.geom, uc.geom)::geography)) / 10000 AS area_ha,
           max(ST_Area(s.geom::geography)) AS area_imovel_m2
      FROM car_sicar_staging s JOIN uc ON ST_Intersects(s.geom, uc.geom)
     WHERE s.execucao_id = p_execucao
     GROUP BY s.cod_imovel, uc.uc_id
  )
  SELECT p_execucao, cod_imovel, uc_id, round(area_ha::numeric, 4),
         CASE WHEN area_imovel_m2 > 0 THEN round((100 * area_ha * 10000 / area_imovel_m2)::numeric, 2) END
    FROM x WHERE area_ha >= 0.01;

  SELECT count(DISTINCT cod_imovel) INTO v_na_area FROM car_sicar_staging_uc WHERE execucao_id = p_execucao;

  -- Eventos são gravados ANTES de mexer na foto (comparam com o estado anterior).
  IF NOT v_base THEN
    INSERT INTO car_sicar_eventos (execucao_id, cod_imovel, uc_id, tipo, situacao_antes, situacao_depois, detalhes, criado_em)
    -- situação mudou (só de quem continua na área)
    SELECT p_execucao, s.cod_imovel, NULL::uuid,
           CASE WHEN s.props->>'status_imovel' = 'CA' THEN 'cancelado'
                WHEN i.situacao = 'CA' THEN 'reativado' ELSE 'situacao_mudou' END,
           i.situacao, s.props->>'status_imovel',
           jsonb_build_object('entre', i.ultimo_visto_em, 'e', v_agora,
                              'data_atualizacao_sicar', s.props->>'data_atualizacao'), v_agora
      FROM car_sicar_staging s JOIN car_sicar_imoveis i USING (cod_imovel)
     WHERE s.execucao_id = p_execucao
       AND EXISTS (SELECT 1 FROM car_sicar_staging_uc h WHERE h.execucao_id = p_execucao AND h.cod_imovel = s.cod_imovel)
       AND i.situacao IS DISTINCT FROM s.props->>'status_imovel'
    UNION ALL
    -- desenho mudou
    SELECT p_execucao, s.cod_imovel, NULL::uuid, 'poligono_mudou', NULL::text, NULL::text,
           jsonb_build_object('area_antes_ha', round((ST_Area(i.geom::geography) / 10000)::numeric, 4),
                              'area_depois_ha', round((ST_Area(s.geom::geography) / 10000)::numeric, 4),
                              'iou', round((ST_Area(ST_Intersection(i.geom, s.geom)::geography)
                                     / nullif(ST_Area(ST_Union(i.geom, s.geom)::geography), 0))::numeric, 4)), v_agora
      FROM car_sicar_staging s JOIN car_sicar_imoveis i USING (cod_imovel)
     WHERE s.execucao_id = p_execucao
       AND EXISTS (SELECT 1 FROM car_sicar_staging_uc h WHERE h.execucao_id = p_execucao AND h.cod_imovel = s.cod_imovel)
       AND i.geom_hash <> s.geom_hash
    UNION ALL
    -- voltou depois de sumir
    SELECT p_execucao, i.cod_imovel, NULL::uuid, 'voltou', NULL, s.props->>'status_imovel',
           jsonb_build_object('sumiu_em', i.sumiu_em), v_agora
      FROM car_sicar_imoveis i JOIN car_sicar_staging s ON s.cod_imovel = i.cod_imovel AND s.execucao_id = p_execucao
     WHERE i.sumiu_em IS NOT NULL
       AND EXISTS (SELECT 1 FROM car_sicar_staging_uc h WHERE h.execucao_id = p_execucao AND h.cod_imovel = s.cod_imovel)
    UNION ALL
    -- entrou numa UC: inscrição nova ou CAR antigo que passou a cair nela
    SELECT p_execucao, h.cod_imovel, h.uc_id,
           CASE WHEN i.cod_imovel IS NULL AND nullif(s.props->>'dat_criacao', '')::timestamptz >= v_novo_desde
                THEN 'novo' ELSE 'entrou_na_uc' END,
           NULL, s.props->>'status_imovel',
           jsonb_build_object('area_na_uc_ha', h.area_ha, 'pct_imovel_na_uc', h.pct,
                              'dat_criacao', s.props->>'dat_criacao', 'ja_visto', i.cod_imovel IS NOT NULL), v_agora
      FROM car_sicar_staging_uc h
      JOIN car_sicar_staging s ON s.execucao_id = h.execucao_id AND s.cod_imovel = h.cod_imovel
      LEFT JOIN car_sicar_imoveis i ON i.cod_imovel = h.cod_imovel
      LEFT JOIN car_sicar_imovel_uc iu ON iu.cod_imovel = h.cod_imovel AND iu.uc_id = h.uc_id
     WHERE h.execucao_id = p_execucao AND (iu.cod_imovel IS NULL OR NOT iu.ativo)
    UNION ALL
    -- saiu da UC: estava nela e não cai mais (mas o imóvel continua no SICAR)
    SELECT p_execucao, iu.cod_imovel, iu.uc_id, 'saiu_da_uc', NULL, s.props->>'status_imovel',
           jsonb_build_object('area_na_uc_antes_ha', iu.area_na_uc_ha), v_agora
      FROM car_sicar_imovel_uc iu
      JOIN car_sicar_staging s ON s.cod_imovel = iu.cod_imovel AND s.execucao_id = p_execucao
     WHERE iu.ativo
       AND NOT EXISTS (SELECT 1 FROM car_sicar_staging_uc h
                        WHERE h.execucao_id = p_execucao AND h.cod_imovel = iu.cod_imovel AND h.uc_id = iu.uc_id)
    UNION ALL
    -- sumiu: estava na foto e não veio de nenhum retângulo
    SELECT p_execucao, i.cod_imovel, NULL::uuid, 'sumiu', i.situacao, NULL,
           jsonb_build_object('ultimo_visto_em', i.ultimo_visto_em), v_agora
      FROM car_sicar_imoveis i
     WHERE i.sumiu_em IS NULL
       AND NOT EXISTS (SELECT 1 FROM car_sicar_staging s WHERE s.execucao_id = p_execucao AND s.cod_imovel = i.cod_imovel);
  END IF;

  -- ── Grava a foto ──
  INSERT INTO car_sicar_imoveis AS i (
    cod_imovel, situacao, condicao, tipo_imovel, municipio, cod_municipio_ibge, area_ha, modulos_fiscais,
    dat_criacao, data_atualizacao, geom, geom_hash, primeiro_visto_em, na_linha_base,
    situacao_desde, situacao_desde_min, ultimo_visto_em, sumiu_em, atualizado_em)
  SELECT s.cod_imovel, s.props->>'status_imovel', s.props->>'condicao', s.props->>'tipo_imovel',
         s.props->>'municipio', s.props->>'cod_municipio_ibge',
         nullif(s.props->>'area', '')::numeric, nullif(s.props->>'m_fiscal', '')::numeric,
         nullif(s.props->>'dat_criacao', '')::timestamptz, nullif(s.props->>'data_atualizacao', '')::timestamptz,
         s.geom, s.geom_hash, v_agora, v_base,
         CASE WHEN v_base THEN NULL ELSE v_agora END, NULL, v_agora, NULL, v_agora
    FROM car_sicar_staging s
   WHERE s.execucao_id = p_execucao
     AND EXISTS (SELECT 1 FROM car_sicar_staging_uc h WHERE h.execucao_id = p_execucao AND h.cod_imovel = s.cod_imovel)
  ON CONFLICT (cod_imovel) DO UPDATE SET
    situacao_desde     = CASE WHEN i.situacao IS DISTINCT FROM EXCLUDED.situacao THEN v_agora ELSE i.situacao_desde END,
    situacao_desde_min = CASE WHEN i.situacao IS DISTINCT FROM EXCLUDED.situacao THEN i.ultimo_visto_em ELSE i.situacao_desde_min END,
    situacao           = EXCLUDED.situacao,
    condicao           = EXCLUDED.condicao,
    tipo_imovel        = EXCLUDED.tipo_imovel,
    municipio          = EXCLUDED.municipio,
    cod_municipio_ibge = EXCLUDED.cod_municipio_ibge,
    area_ha            = EXCLUDED.area_ha,
    modulos_fiscais    = EXCLUDED.modulos_fiscais,
    dat_criacao        = EXCLUDED.dat_criacao,
    data_atualizacao   = EXCLUDED.data_atualizacao,
    geom               = EXCLUDED.geom,
    geom_hash          = EXCLUDED.geom_hash,
    ultimo_visto_em    = v_agora,
    sumiu_em           = NULL,
    atualizado_em      = v_agora;

  -- Continua no SICAR mas saiu da área: atualiza a situação (o desenho guardado fica).
  UPDATE car_sicar_imoveis i SET
    situacao_desde     = CASE WHEN i.situacao IS DISTINCT FROM s.props->>'status_imovel' THEN v_agora ELSE i.situacao_desde END,
    situacao_desde_min = CASE WHEN i.situacao IS DISTINCT FROM s.props->>'status_imovel' THEN i.ultimo_visto_em ELSE i.situacao_desde_min END,
    situacao = s.props->>'status_imovel', ultimo_visto_em = v_agora, sumiu_em = NULL, atualizado_em = v_agora
    FROM car_sicar_staging s
   WHERE s.execucao_id = p_execucao AND s.cod_imovel = i.cod_imovel
     AND NOT EXISTS (SELECT 1 FROM car_sicar_staging_uc h WHERE h.execucao_id = p_execucao AND h.cod_imovel = s.cod_imovel);

  UPDATE car_sicar_imoveis i SET sumiu_em = v_agora, atualizado_em = v_agora
   WHERE i.sumiu_em IS NULL
     AND NOT EXISTS (SELECT 1 FROM car_sicar_staging s WHERE s.execucao_id = p_execucao AND s.cod_imovel = i.cod_imovel);

  INSERT INTO car_sicar_imovel_uc AS iu (cod_imovel, uc_id, area_na_uc_ha, pct_imovel_na_uc, ativo, primeiro_visto_em, ultimo_visto_em)
  SELECT h.cod_imovel, h.uc_id, h.area_ha, h.pct, true, v_agora, v_agora
    FROM car_sicar_staging_uc h WHERE h.execucao_id = p_execucao
  ON CONFLICT (cod_imovel, uc_id) DO UPDATE SET
    area_na_uc_ha = EXCLUDED.area_na_uc_ha, pct_imovel_na_uc = EXCLUDED.pct_imovel_na_uc,
    ativo = true, ultimo_visto_em = v_agora;

  UPDATE car_sicar_imovel_uc iu SET ativo = false
   WHERE iu.ativo
     AND NOT EXISTS (SELECT 1 FROM car_sicar_staging_uc h
                      WHERE h.execucao_id = p_execucao AND h.cod_imovel = iu.cod_imovel AND h.uc_id = iu.uc_id);

  SELECT coalesce(sum(n), 0), coalesce(jsonb_object_agg(tipo, n), '{}'::jsonb) INTO v_eventos, v_resumo
    FROM (SELECT tipo, count(*) n FROM car_sicar_eventos WHERE execucao_id = p_execucao GROUP BY tipo) t;

  UPDATE car_sicar_execucoes SET
    situacao = 'processada', concluida_em = v_agora, linha_base = v_base,
    baixados = v_baixados, na_area = v_na_area, eventos = v_eventos, resumo = v_resumo
   WHERE id = p_execucao;

  RETURN jsonb_build_object('linha_base', v_base, 'baixados', v_baixados, 'na_area', v_na_area,
                            'eventos', v_eventos, 'resumo', v_resumo);
END $$;
COMMENT ON FUNCTION public.car_sicar_processar(uuid) IS
  'Compara o staging de uma execução com a foto anterior e grava foto + eventos. Só o script (postgres) chama. Migration 376.';

REVOKE ALL ON FUNCTION public.car_sicar_processar(uuid) FROM PUBLIC, anon, authenticated;
