-- ============================================================
-- 376_car_sicar_foto.sql
-- Foto diária do SICAR nas UCs estaduais (Fase 1 de
-- docs/car/plano-alerta-car-novo.md).
--
-- Por que existe: o SIGUC só lia o CAR AO VIVO (WFS do SICAR, pelo
-- navegador). Sem a foto de ontem não dá para dizer o que é NOVO, nem
-- QUANDO um CAR foi cancelado — o SICAR não publica a data do cancelamento
-- e a data_atualizacao dele não serve (reprocessamento em massa em
-- 04/12/2026 alterou 43% dos registros do Acre).
--
-- Quem baixa: scripts/car_sicar_foto.py no workflow
-- .github/workflows/car-sicar.yml (mesmo padrão de embargos/TerraClass:
-- polígono de camada vetorial grande NUNCA entra pelo pg_net — regra dura
-- do CLAUDE.md). O script grava em car_sicar_staging pela API de
-- gerenciamento e chama car_sicar_processar(); a decisão do que é novo,
-- cancelado, mudou de desenho ou sumiu é TODA desta função (um lugar só).
--
-- Escopo (decisão do dono, 20/12/2026): só as UCs ESTADUAIS e só o que
-- cai DENTRO da UC — sem zona de amortecimento, sem entorno.
--
-- 1ª execução = linha de base: grava tudo sem gerar evento (senão o aviso
-- da Fase 3 mandaria milhares de "novos").
--
-- Sem dado pessoal: o WFS público não traz nome nem CPF/CNPJ.
-- ============================================================

-- ── Escopo: definição única das UCs monitoradas ─────────────
CREATE OR REPLACE FUNCTION public.car_sicar_ucs_monitoradas()
RETURNS TABLE (uc_id uuid, codigo text, nome text, xmin float8, ymin float8, xmax float8, ymax float8)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id, u.codigo::text, u.nome::text,
         ST_XMin(u.geom), ST_YMin(u.geom), ST_XMax(u.geom), ST_YMax(u.geom)
    FROM unidades_conservacao u
   WHERE u.esfera = 'estadual' AND coalesce(u.ativo, true) AND u.geom IS NOT NULL
   ORDER BY u.codigo
$$;
COMMENT ON FUNCTION public.car_sicar_ucs_monitoradas() IS
  'UCs cobertas pela foto diária do SICAR: estaduais, ativas, com limite. Fonte única do escopo (migration 376).';

-- ── Execuções ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.car_sicar_execucoes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iniciada_em    timestamptz NOT NULL DEFAULT now(),
  concluida_em   timestamptz,
  situacao       text NOT NULL DEFAULT 'baixando' CHECK (situacao IN ('baixando', 'processada', 'falhou')),
  linha_base     boolean NOT NULL DEFAULT false,
  ucs            jsonb,          -- por UC: {codigo, total_sicar, baixados}
  baixados       int,            -- imóveis distintos recebidos (todos os retângulos)
  na_area        int,            -- imóveis que tocam alguma UC monitorada
  eventos        int,
  resumo         jsonb,          -- contagem por tipo de evento
  origem         text NOT NULL DEFAULT 'github',
  observacao     text
);
COMMENT ON TABLE public.car_sicar_execucoes IS
  'Cada rodada da foto diária do SICAR (scripts/car_sicar_foto.py). Falha também fica registrada. Migration 376.';

-- ── Área de passagem (o script grava, a função processa e o script limpa) ──
-- Sem tabela temporária: a função pode rodar duas vezes na mesma transação
-- (é como os testes rodam, em produção, com tudo desfeito no fim).
CREATE UNLOGGED TABLE IF NOT EXISTS public.car_sicar_staging (
  execucao_id  uuid NOT NULL REFERENCES public.car_sicar_execucoes(id),
  cod_imovel   text NOT NULL,
  props        jsonb NOT NULL,
  geom         geometry(MultiPolygon, 4326) NOT NULL,
  geom_hash    text GENERATED ALWAYS AS (md5(ST_AsEWKB(geom))) STORED,
  PRIMARY KEY (execucao_id, cod_imovel)
);
CREATE INDEX IF NOT EXISTS car_sicar_staging_geom_gix ON public.car_sicar_staging USING gist (geom);

-- Quanto de cada imóvel do staging cai em cada UC (calculado por car_sicar_processar).
CREATE UNLOGGED TABLE IF NOT EXISTS public.car_sicar_staging_uc (
  execucao_id  uuid NOT NULL REFERENCES public.car_sicar_execucoes(id),
  cod_imovel   text NOT NULL,
  uc_id        uuid NOT NULL,
  area_ha      numeric NOT NULL,
  pct          numeric,
  PRIMARY KEY (execucao_id, cod_imovel, uc_id)
);

-- ── Foto: um imóvel por linha ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.car_sicar_imoveis (
  cod_imovel              text PRIMARY KEY,
  situacao                text,          -- AT | PE | SU | CA (status_imovel do SICAR)
  condicao                text,
  tipo_imovel             text,          -- IRU | AST | PCT
  municipio               text,
  cod_municipio_ibge      text,
  area_ha                 numeric,       -- área declarada no SICAR
  modulos_fiscais         numeric,
  dat_criacao             timestamptz,   -- inscrição (SICAR)
  data_atualizacao        timestamptz,   -- última alteração no SICAR (NÃO é data de cancelamento)
  geom                    geometry(MultiPolygon, 4326) NOT NULL,
  geom_hash               text NOT NULL,
  primeiro_visto_em       timestamptz NOT NULL,
  na_linha_base           boolean NOT NULL,
  -- Desde quando o SIGUC vê a situação atual. Mudança observada: a troca
  -- aconteceu entre situacao_desde_min (foto anterior) e situacao_desde.
  -- NULL = já estava assim na linha de base (data desconhecida).
  situacao_desde          timestamptz,
  situacao_desde_min      timestamptz,
  ultimo_visto_em         timestamptz NOT NULL,
  sumiu_em                timestamptz,
  atualizado_em           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS car_sicar_imoveis_geom_gix ON public.car_sicar_imoveis USING gist (geom);
CREATE INDEX IF NOT EXISTS car_sicar_imoveis_situacao_idx ON public.car_sicar_imoveis (situacao);
COMMENT ON TABLE public.car_sicar_imoveis IS
  'Foto diária do SICAR: imóveis que tocam alguma UC estadual (inclusive cancelados). situacao_desde = data OBSERVADA pelo SIGUC. Migration 376.';

-- ── Imóvel × UC (só dentro da UC) ───────────────────────────
CREATE TABLE IF NOT EXISTS public.car_sicar_imovel_uc (
  cod_imovel         text NOT NULL REFERENCES public.car_sicar_imoveis(cod_imovel),
  uc_id              uuid NOT NULL REFERENCES public.unidades_conservacao(id),
  area_na_uc_ha      numeric NOT NULL,
  pct_imovel_na_uc   numeric,
  ativo              boolean NOT NULL DEFAULT true,
  primeiro_visto_em  timestamptz NOT NULL,
  ultimo_visto_em    timestamptz NOT NULL,
  PRIMARY KEY (cod_imovel, uc_id)
);
CREATE INDEX IF NOT EXISTS car_sicar_imovel_uc_uc_idx ON public.car_sicar_imovel_uc (uc_id) WHERE ativo;

-- ── Eventos (só inclusão) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.car_sicar_eventos (
  id               bigserial PRIMARY KEY,
  execucao_id      uuid NOT NULL REFERENCES public.car_sicar_execucoes(id),
  cod_imovel       text NOT NULL,
  uc_id            uuid REFERENCES public.unidades_conservacao(id),
  tipo             text NOT NULL CHECK (tipo IN (
                     'novo',            -- inscrição nova que cai na UC
                     'entrou_na_uc',    -- CAR antigo que passou a cair na UC (desenho mudou ou 1ª vez visto)
                     'saiu_da_uc',      -- continua no SICAR, mas não cai mais na UC
                     'cancelado', 'reativado', 'situacao_mudou',
                     'poligono_mudou',
                     'sumiu',           -- não veio mais do SICAR
                     'voltou')),
  situacao_antes   text,
  situacao_depois  text,
  detalhes         jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS car_sicar_eventos_uc_idx ON public.car_sicar_eventos (uc_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS car_sicar_eventos_cod_idx ON public.car_sicar_eventos (cod_imovel);

-- ── Segurança: leitura pelo grupo Gestão; escrita só pela função ──
ALTER TABLE public.car_sicar_execucoes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_sicar_staging    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_sicar_staging_uc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_sicar_imoveis    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_sicar_imovel_uc  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_sicar_eventos    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.car_sicar_execucoes, public.car_sicar_staging, public.car_sicar_staging_uc, public.car_sicar_imoveis,
              public.car_sicar_imovel_uc, public.car_sicar_eventos FROM anon, authenticated;
GRANT SELECT ON public.car_sicar_execucoes, public.car_sicar_imoveis,
                public.car_sicar_imovel_uc, public.car_sicar_eventos TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'car_sicar_execucoes' AND policyname = 'car_sicar_execucoes_ver') THEN
    CREATE POLICY car_sicar_execucoes_ver ON public.car_sicar_execucoes FOR SELECT TO authenticated USING (pode_ver('monitoramento'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'car_sicar_imoveis' AND policyname = 'car_sicar_imoveis_ver') THEN
    CREATE POLICY car_sicar_imoveis_ver ON public.car_sicar_imoveis FOR SELECT TO authenticated USING (pode_ver('monitoramento'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'car_sicar_imovel_uc' AND policyname = 'car_sicar_imovel_uc_ver') THEN
    CREATE POLICY car_sicar_imovel_uc_ver ON public.car_sicar_imovel_uc FOR SELECT TO authenticated USING (pode_ver('monitoramento'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'car_sicar_eventos' AND policyname = 'car_sicar_eventos_ver') THEN
    CREATE POLICY car_sicar_eventos_ver ON public.car_sicar_eventos FOR SELECT TO authenticated USING (pode_ver('monitoramento'));
  END IF;
END $$;

-- ── Processamento: a regra inteira mora aqui ────────────────
-- Recebe a execução com o staging completo (o script só chama depois de
-- conferir, por UC, que baixou exatamente o totalFeatures do SICAR).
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
       AND i.sumiu_em IS NULL   -- quem sumiu e voltou gera só 'voltou'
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

-- Só o dono (postgres, pela API de gerenciamento) executa. O ALTER DEFAULT
-- PRIVILEGES do projeto concede EXECUTE por NOME a anon/authenticated:
-- revogar pelo nome (lição da 165/252b/297).
REVOKE ALL ON FUNCTION public.car_sicar_processar(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.car_sicar_ucs_monitoradas() FROM PUBLIC, anon, authenticated;  -- 376d
