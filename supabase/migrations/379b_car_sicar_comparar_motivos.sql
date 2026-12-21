-- 379b_car_sicar_comparar_motivos.sql
-- Correção achada no teste da 379: `text[] || 'literal'` lê o literal como ARRAY
-- ("malformed array literal"). Os motivos passam a entrar por array_append.
-- O arquivo 379 já está corrigido; isto reaplica a função em produção.
CREATE OR REPLACE FUNCTION public.car_sicar_comparar(p_cod text, p_execucao uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_geom     geometry;
  v_tipo     text;
  v_mun      text;
  v_criacao  timestamptz;
  v_area     float8;
  v_docs     text[];
  v_rel      jsonb;
  b          jsonb;      -- mais parecido (qualquer situação)
  c          jsonb;      -- mais parecido entre os cancelados
  d          jsonb;      -- mais parecido entre os que seguem valendo
  v_classe   text := 'baixa';
  v_relacao  text := 'sem_relacao';
  v_titular  text := 'desconhecido';
  v_mot      text[] := '{}';
  v_dias     int;
  v_cob      numeric;
BEGIN
  SELECT x.geom, x.tipo, x.mun, x.cri INTO v_geom, v_tipo, v_mun, v_criacao FROM (
    SELECT i.geom, i.tipo_imovel tipo, i.municipio mun, i.dat_criacao cri, 1 ord FROM car_sicar_imoveis i WHERE i.cod_imovel = p_cod
    UNION ALL
    SELECT s.geom, s.props->>'tipo_imovel', s.props->>'municipio', nullif(s.props->>'dat_criacao', '')::timestamptz, 2
      FROM car_sicar_staging s WHERE s.execucao_id = p_execucao AND s.cod_imovel = p_cod
  ) x ORDER BY x.ord LIMIT 1;
  IF v_geom IS NULL THEN RETURN NULL; END IF;
  v_area := ST_Area(v_geom::geography);
  v_docs := _car_docs(p_cod);

  WITH univ AS (
    SELECT i.cod_imovel, i.situacao, i.tipo_imovel, i.municipio, i.dat_criacao, i.data_atualizacao,
           i.situacao_desde, i.situacao_desde_min, i.geom
      FROM car_sicar_imoveis i
    UNION ALL
    SELECT s.cod_imovel, s.props->>'status_imovel', s.props->>'tipo_imovel', s.props->>'municipio',
           nullif(s.props->>'dat_criacao', '')::timestamptz, nullif(s.props->>'data_atualizacao', '')::timestamptz,
           NULL::timestamptz, NULL::timestamptz, s.geom
      FROM car_sicar_staging s
     WHERE s.execucao_id = p_execucao
       AND NOT EXISTS (SELECT 1 FROM car_sicar_imoveis i WHERE i.cod_imovel = s.cod_imovel)
  ), cand AS (
    SELECT u.*, ST_Area(ST_Intersection(u.geom, v_geom)::geography) inter, ST_Area(u.geom::geography) ao
      FROM univ u
     WHERE u.cod_imovel <> p_cod
       AND ST_Intersects(u.geom, v_geom)
       AND coalesce(u.tipo_imovel, '') <> 'AST'           -- lote dentro de assentamento é esperado
       AND (u.dat_criacao IS NULL OR v_criacao IS NULL OR u.dat_criacao <= v_criacao)
  ), m AS (
    SELECT cand.*, inter / nullif(v_area + ao - inter, 0) iou, inter / nullif(v_area, 0) cob_novo,
           inter / nullif(ao, 0) cob_outro
      FROM cand
  ), sel AS (
    SELECT m.*, CASE WHEN iou >= 0.95 THEN 'mesmo_desenho'
                     WHEN iou >= 0.80 THEN 'desenho_retificado'
                     WHEN greatest(cob_novo, cob_outro) >= 0.50 THEN 'parte_de_outro'
                     ELSE 'sobreposicao' END rel
      FROM m WHERE iou >= 0.50 OR greatest(cob_novo, cob_outro) >= 0.10
     ORDER BY iou DESC, greatest(cob_novo, cob_outro) DESC
     LIMIT 10
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'cod', cod_imovel, 'situacao', situacao, 'tipo', tipo_imovel, 'municipio', municipio,
           'inscrito_em', dat_criacao, 'ultima_atualizacao_sicar', data_atualizacao,
           'situacao_desde', situacao_desde, 'situacao_desde_min', situacao_desde_min,
           'coincidencia', round(iou::numeric, 3), 'cobre_novo', round(cob_novo::numeric, 3),
           'cobre_outro', round(cob_outro::numeric, 3), 'relacao', rel,
           'titular', CASE WHEN cardinality(v_docs) = 0 OR cardinality(_car_docs(cod_imovel)) = 0 THEN 'desconhecido'
                           WHEN v_docs && _car_docs(cod_imovel) THEN 'mesmo' ELSE 'outro' END
         ) ORDER BY iou DESC, greatest(cob_novo, cob_outro) DESC), '[]'::jsonb)
    INTO v_rel FROM sel;

  b := v_rel->0;
  SELECT e INTO c FROM jsonb_array_elements(v_rel) e WHERE e->>'situacao' = 'CA' LIMIT 1;
  SELECT e INTO d FROM jsonb_array_elements(v_rel) e WHERE e->>'situacao' IN ('AT', 'PE', 'SU') LIMIT 1;
  IF b IS NOT NULL THEN v_relacao := b->>'relacao'; END IF;

  -- Chance de redeclaração: só existe com um CAR CANCELADO de desenho parecido.
  IF c IS NOT NULL THEN
    v_cob := greatest((c->>'cobre_novo')::numeric, (c->>'cobre_outro')::numeric);
    IF (c->>'coincidencia')::numeric >= 0.80 THEN
      v_classe := CASE WHEN c->>'tipo' IS NOT DISTINCT FROM v_tipo AND c->>'municipio' IS NOT DISTINCT FROM v_mun
                       THEN 'alta' ELSE 'media' END;
    ELSIF (c->>'coincidencia')::numeric >= 0.50 OR v_cob >= 0.50 THEN
      v_classe := 'media';
    END IF;

    v_mot := array_append(v_mot, CASE c->>'relacao'
      WHEN 'mesmo_desenho' THEN format('Mesmo desenho do CAR %s, cancelado (%s%% de coincidência).',
                                       c->>'cod', round(100 * (c->>'coincidencia')::numeric))
      WHEN 'desenho_retificado' THEN format('Desenho do CAR %s, cancelado, com ajustes (%s%% de coincidência).',
                                       c->>'cod', round(100 * (c->>'coincidencia')::numeric))
      WHEN 'parte_de_outro' THEN
        CASE WHEN (c->>'cobre_novo')::numeric >= (c->>'cobre_outro')::numeric
             THEN format('%s%% da área fica dentro do CAR %s, cancelado.', round(100 * (c->>'cobre_novo')::numeric), c->>'cod')
             ELSE format('Cobre %s%% do CAR %s, cancelado.', round(100 * (c->>'cobre_outro')::numeric), c->>'cod') END
      ELSE format('Sobrepõe em parte o CAR %s, cancelado.', c->>'cod') END);

    IF c->>'situacao_desde' IS NOT NULL THEN
      v_dias := CASE WHEN v_criacao IS NOT NULL
                     THEN floor(extract(epoch FROM v_criacao - (c->>'situacao_desde')::timestamptz) / 86400)::int END;
      v_mot := array_append(v_mot, format('Cancelamento visto pelo SIGUC entre %s e %s%s.',
                 to_char((c->>'situacao_desde_min')::timestamptz AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY'),
                 to_char((c->>'situacao_desde')::timestamptz AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY'),
                 CASE WHEN v_dias IS NOT NULL AND v_dias >= -1 THEN format('; a nova inscrição veio %s dia(s) depois', greatest(v_dias, 0)) ELSE '' END));
      IF v_classe = 'media' AND v_dias IS NOT NULL AND v_dias BETWEEN -1 AND 30 THEN
        v_classe := 'alta';
        v_mot := array_append(v_mot, 'Nova inscrição até 30 dias depois do cancelamento.');
      END IF;
    ELSE
      v_mot := array_append(v_mot, format('Data do cancelamento desconhecida (cancelado antes da 1ª foto do SIGUC; última atualização no SICAR: %s).',
                 coalesce(to_char((c->>'ultima_atualizacao_sicar')::timestamptz AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY'), '—')));
    END IF;
    IF c->>'tipo' IS DISTINCT FROM v_tipo THEN
      v_mot := array_append(v_mot, format('Tipo diferente do cancelado (%s × %s).', coalesce(v_tipo, '—'), coalesce(c->>'tipo', '—')));
    END IF;
    IF c->>'municipio' IS DISTINCT FROM v_mun THEN
      v_mot := array_append(v_mot, 'Município diferente do cancelado.');
    END IF;
    v_titular := c->>'titular';
  ELSE
    v_mot := array_append(v_mot, 'Nenhum CAR cancelado com desenho parecido.');
    IF b IS NOT NULL THEN v_titular := b->>'titular'; END IF;
  END IF;

  -- Duplicidade: desenho parecido com um CAR que continua valendo.
  IF d IS NOT NULL AND (d->>'coincidencia')::numeric >= 0.80 THEN
    v_mot := array_append(v_mot, format('Desenho %s%% igual ao do CAR %s, que continua %s — possível duplicidade.',
               round(100 * (d->>'coincidencia')::numeric), d->>'cod',
               CASE d->>'situacao' WHEN 'AT' THEN 'ativo' WHEN 'PE' THEN 'pendente' ELSE 'suspenso' END));
  ELSIF d IS NOT NULL THEN
    v_mot := array_append(v_mot, format('Sobrepõe %s CAR(s) que continuam valendo.',
               (SELECT count(*) FROM jsonb_array_elements(v_rel) e WHERE e->>'situacao' IN ('AT', 'PE', 'SU'))));
  END IF;

  v_mot := array_append(v_mot, CASE v_titular
    WHEN 'mesmo' THEN 'Mesmo titular do CAR anterior no cadastro local — reforça a redeclaração.'
    WHEN 'outro' THEN 'Outro titular no cadastro local: mesmo terreno declarado por outra pessoa (venda, herança ou ocupação — conferir).'
    ELSE 'Titular não comparado: um dos dois não está no cadastro local de titulares.' END);

  RETURN jsonb_build_object('classe', v_classe, 'relacao', v_relacao, 'titular', v_titular,
                            'motivos', to_jsonb(v_mot), 'relacionados', v_rel);
END $$;
