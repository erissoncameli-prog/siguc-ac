-- 445 · Biomonitor: as fotos do app nos relatórios.
-- Uma leitura só para o Painel, o Detalhado, o Relatório Científico, a ficha do ninho (PDF) e o mapa, com os mesmos filtros de
-- bio_taxas_temporada. Devolve o ENDEREÇO de cada foto (o arquivo segue privado: a tela pede a autorização na hora) e a legenda.
--   · Foto repetida sai uma vez: na soltura em lote o app guarda a mesma imagem em cada registro (em 17/12/2026, 2 imagens viraram
--     220 arquivos). O que diz que é a mesma é a impressão digital do arquivo (eTag). `registros` = em quantos registros ela está.
--   · Foto cujo arquivo não existe no Storage fica de fora: não há imagem quebrada no papel.
--   · p_ninho_ids (ficha e mapa): só esses ninhos, e cada foto traz em `ninhos` de quais deles é.
--   · p_por_etapa: teto por etapa, com as fotos espalhadas pela temporada; `totais` diz quantas há.
CREATE OR REPLACE FUNCTION public.bio_fotos_temporada(
  p_temporada_id uuid DEFAULT NULL, p_programa_id uuid DEFAULT NULL, p_uc_id uuid DEFAULT NULL, p_praia_id uuid DEFAULT NULL,
  p_tipo_localizacao tipo_localizacao_praia DEFAULT NULL, p_ninho_ids uuid[] DEFAULT NULL, p_por_etapa int DEFAULT 60)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(pode_ver('biomonitor'), false) THEN RETURN NULL; END IF;

  WITH base AS (
    SELECT n.id, n.numero_ninho AS numero, n.especie::text AS especie, n.data_encontro, n.foto_urls,
      po.nome AS origem, COALESCE(pa.nome, po.nome) AS atual
    FROM ninhos_quelonios n
    LEFT JOIN praias_monitoramento po ON po.id = n.praia_id
    LEFT JOIN praias_monitoramento pa ON pa.id = n.praia_atual_id
    LEFT JOIN grupos_biomonitor g ON g.id = n.grupo_id
    WHERE (p_ninho_ids IS NULL OR n.id = ANY (p_ninho_ids))
      AND (p_temporada_id IS NULL OR n.temporada_id = p_temporada_id)
      AND (p_programa_id IS NULL OR g.programa_id = p_programa_id)
      AND (p_uc_id IS NULL OR COALESCE(n.uc_id, po.uc_id) = p_uc_id)
      AND (p_praia_id IS NULL OR n.praia_id = p_praia_id OR n.praia_atual_id = p_praia_id)
      AND (p_tipo_localizacao IS NULL OR po.tipo_localizacao = p_tipo_localizacao)
  ), reg AS (
    SELECT 1 AS ord, 'encontro' AS etapa, b.id AS ninho, b.data_encontro AS data, b.origem AS praia, NULL::text AS lugar, NULL::int AS filhotes, b.foto_urls AS fotos
      FROM base b
    UNION ALL
    SELECT 2, 'transferencia', b.id, t.data_transferencia, COALESCE(pd.nome, t.local_destino, b.atual), NULL::text, NULL::int, t.foto_urls
      FROM transferencias_ninho t JOIN base b ON b.id = t.ninho_id LEFT JOIN praias_monitoramento pd ON pd.id = t.praia_destino_id
    UNION ALL
    SELECT 3, 'visita', b.id, vi.data_visita, b.atual, NULL::text, NULL::int, vi.foto_urls
      FROM visitas_ninho vi JOIN base b ON b.id = vi.ninho_id
    UNION ALL
    SELECT 4, 'nascimento', b.id, e.data_nascimento, b.atual, NULL::text, e.filhotes_vivos::int, e.foto_urls
      FROM eclosoes_ninho e JOIN base b ON b.id = e.ninho_id
    UNION ALL
    SELECT 5, 'bercario', b.id, oc.data_ocorrencia, NULL::text, l.bercario_nome, NULL::int, oc.foto_urls
      FROM ocorrencias_bercario oc JOIN lotes_bercario l ON l.id = oc.lote_id AND l.status <> 'cancelado' JOIN base b ON b.id = l.ninho_id
    UNION ALL
    SELECT 6, 'soltura', b.id, s.data_soltura, NULL::text, NULLIF(btrim(s.local_descricao), ''), s.qtd_soltada::int, s.foto_urls
      FROM solturas_filhotes s LEFT JOIN lotes_bercario l ON l.id = s.lote_bercario_id JOIN base b ON b.id = COALESCE(s.ninho_id, l.ninho_id)
      WHERE l.status IS DISTINCT FROM 'cancelado'
  ), foto AS (
    SELECT r.ord, r.etapa, r.data, r.ninho, r.praia, r.lugar, r.filhotes, b.numero, b.especie, u.url, COALESCE(o.metadata->>'eTag', o.name) AS imagem
    FROM reg r
    JOIN base b ON b.id = r.ninho
    CROSS JOIN LATERAL unnest(r.fotos) AS u(url)
    JOIN storage.objects o ON o.bucket_id = 'biomonitor-fotos' AND o.name = substring(u.url FROM '/biomonitor-fotos/([^?#]+)')
  ), unica AS (
    SELECT ord, etapa, data, imagem, min(url) AS url, count(*) AS registros, array_agg(DISTINCT ninho) AS ninhos,
      CASE WHEN count(DISTINCT ninho) = 1 THEN min(numero) END AS numero,
      CASE WHEN count(DISTINCT especie) = 1 THEN min(especie) END AS especie,
      CASE WHEN count(DISTINCT praia) = 1 THEN min(praia) END AS praia,
      CASE WHEN count(DISTINCT lugar) = 1 THEN min(lugar) END AS lugar,
      CASE WHEN count(DISTINCT ninho) = 1 THEN max(filhotes) END AS filhotes
    FROM foto GROUP BY ord, etapa, data, imagem
  ), conta AS (
    SELECT x.*, row_number() OVER (PARTITION BY etapa ORDER BY data, numero, url) AS pos, count(*) OVER (PARTITION BY etapa) AS total FROM unica x
  )
  SELECT jsonb_build_object(
    'fotos', COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('etapa', etapa, 'data', data, 'url', url, 'ninho', numero, 'especie', especie, 'praia', praia,
        'lugar', lugar, 'filhotes', filhotes, 'registros', registros, 'ninhos', CASE WHEN p_ninho_ids IS NOT NULL THEN to_jsonb(ninhos) END)) ORDER BY ord, data, numero, url)
      FILTER (WHERE total <= p_por_etapa OR pos * p_por_etapa / total <> (pos - 1) * p_por_etapa / total), '[]'::jsonb),
    'totais', COALESCE(jsonb_object_agg(etapa, total), '{}'::jsonb))
  INTO v FROM conta;
  RETURN v;
END $f$;
REVOKE ALL ON FUNCTION public.bio_fotos_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,uuid[],int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bio_fotos_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,uuid[],int) TO authenticated;
