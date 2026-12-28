-- 443 — Biomonitor: uma fórmula só para as taxas e a taxa da temporada.
--
-- Problema (conferido em produção, 28/12/2026): os relatórios mostravam ~70%
-- de sucesso. Esse número saía só dos 147 ninhos abertos e conferidos pela
-- equipe; os outros 409 entraram apenas pelo total de filhotes soltos. E havia
-- três contas diferentes para a mesma pergunta.
--
-- 1. vw_ninho_eclosao = o que aconteceu com os ovos de cada ninho aberto.
--    `incubados` = ovos viáveis ou a contagem da abertura, o que for maior.
--    taxa_eclosao_pct passa a ser vivos ÷ incubados em TODAS as leituras (era
--    vivos ÷ contados, que ignorava ovo sem destino anotado). Mesmo nome de
--    campo, para o aplicativo já instalado mostrar o mesmo número.
-- 2. bio_taxas_temporada() = taxa da temporada (filhotes ÷ ovos postos), com a
--    parte estimada separada, e a dos ninhos conferidos.
-- 3. Filtro por praia igual em todos: entram os ninhos achados nela e os que
--    ela recebeu.

CREATE OR REPLACE VIEW public.vw_ninho_eclosao WITH (security_invoker = true) AS
SELECT e.ninho_id, o.postura, o.viaveis, e.data_nascimento,
  COALESCE(e.filhotes_vivos, 0)    AS vivos,
  COALESCE(e.filhotes_mortos, 0)   AS mortos,
  COALESCE(e.ovos_nao_nascidos, 0) AS nao_nascidos,
  GREATEST(o.viaveis, COALESCE(e.filhotes_vivos, 0) + COALESCE(e.filhotes_mortos, 0) + COALESCE(e.ovos_nao_nascidos, 0)) AS incubados,
  o.viaveis - (COALESCE(e.filhotes_vivos, 0) + COALESCE(e.filhotes_mortos, 0) + COALESCE(e.ovos_nao_nascidos, 0)) AS sem_destino
FROM eclosoes_ninho e JOIN vw_ninho_ovos o ON o.ninho_id = e.ninho_id;
COMMENT ON VIEW public.vw_ninho_eclosao IS
  'Fórmula única da eclosão por ninho aberto. sem_destino: > 0 = ovos da postura sem destino anotado; < 0 = contagem na abertura maior que a postura.';
REVOKE ALL ON public.vw_ninho_eclosao FROM anon, authenticated;
GRANT SELECT ON public.vw_ninho_eclosao TO authenticated;

-- Trocas pontuais no corpo ATUAL de produção: aborta se a contagem não bater.
CREATE FUNCTION pg_temp.trocar(corpo text, de text, para text, vezes int DEFAULT 1) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE n int := (length(corpo) - length(replace(corpo, de, ''))) / length(de);
BEGIN
  IF n <> vezes THEN RAISE EXCEPTION '443: esperava % vez(es), achei %: %', vezes, n, left(de, 90); END IF;
  RETURN replace(corpo, de, para);
END $f$;

DO $m$
DECLARE v text;
  c_inc text := '(SELECT ve.incubados FROM vw_ninho_eclosao ve WHERE ve.ninho_id = ';
BEGIN
  -- ── Relatório oficial ───────────────────────────────────────────────
  v := pg_get_functiondef('public.bio_relatorio_completo(uuid,uuid,uuid,uuid,tipo_localizacao_praia)'::regprocedure);
  v := pg_temp.trocar(v, $a$SELECT filhotes_vivos, filhotes_mortos, ovos_nao_nascidos, filhotes_anomalia,$a$,
                         $a$SELECT $a$ || c_inc || $a$n.id) AS incubados, filhotes_vivos, filhotes_mortos, ovos_nao_nascidos, filhotes_anomalia,$a$);
  v := pg_temp.trocar(v, $a$      e.filhotes_vivos, e.filhotes_mortos,$a$, $a$      e.incubados, e.filhotes_vivos, e.filhotes_mortos,$a$);
  v := pg_temp.trocar(v, $a$SUM(filhotes_vivos + filhotes_mortos + ovos_nao_nascidos)$a$, $a$SUM(incubados)$a$, 5);
  v := pg_temp.trocar(v, $a$      (p_praia_id IS NULL OR n.praia_id = p_praia_id)       AS conta_nidif,$a$,      $a$      true AS conta_nidif,$a$);
  v := pg_temp.trocar(v, $a$      (p_praia_id IS NULL OR n.praia_atual_id = p_praia_id) AS conta_ecl,$a$, $a$      true AS conta_ecl,$a$);
  v := pg_temp.trocar(v, $a$      COUNT(*) FILTER (WHERE status = 'encerrado') AS encerrados_todos,$a$,
$a$      COUNT(*) FILTER (WHERE status = 'encerrado') AS encerrados_todos,
      COUNT(incubados)                         AS ninhos_conferidos,
      COUNT(*) FILTER (WHERE filhotes_vivos > 0) AS com_filhote,
      COALESCE(SUM(incubados), 0)              AS total_ovos_incubados,$a$);
  v := pg_temp.trocar(v, $a$NULLIF(a.total_filhotes_vivos + a.total_filhotes_mortos + a.total_ovos_nao_nascidos, 0)$a$, $a$NULLIF(a.total_ovos_incubados, 0)$a$, 2);
  v := pg_temp.trocar(v, $a$ROUND(100.0 * a.eclodidos / NULLIF(a.total_ninhos - a.encerrados_todos, 0), 1)$a$,
                         $a$ROUND(100.0 * a.com_filhote / NULLIF(a.total_ninhos - a.encerrados_todos, 0), 1)$a$);
  v := pg_temp.trocar(v, $a$        'encerrados',               a.encerrados,$a$,
$a$        'encerrados',               a.encerrados,
        'ninhos_conferidos',        a.ninhos_conferidos,
        'ninhos_com_filhote',       a.com_filhote,
        'total_ovos_incubados',     a.total_ovos_incubados,$a$);
  EXECUTE v;

  -- ── Relatório Científico ────────────────────────────────────────────
  v := pg_get_functiondef('public.bio_analise_cientifica(uuid,uuid,uuid,uuid,date)'::regprocedure);
  v := pg_temp.trocar(v, $a$(p_praia_id IS NULL OR n.praia_id = p_praia_id)$a$, $a$(p_praia_id IS NULL OR n.praia_id = p_praia_id OR n.praia_atual_id = p_praia_id)$a$);
  v := pg_temp.trocar(v, $a$SUM(b.filhotes_vivos + b.filhotes_mortos + b.ovos_nao_nascidos)$a$, $a$SUM($a$ || c_inc || $a$b.id))$a$, 2);
  EXECUTE v;

  v := pg_get_functiondef('public.bio_analise_detalhada(uuid,uuid,uuid,uuid)'::regprocedure);
  v := pg_temp.trocar(v, $a$(p_praia_id IS NULL OR n.praia_id = p_praia_id)$a$, $a$(p_praia_id IS NULL OR n.praia_id = p_praia_id OR n.praia_atual_id = p_praia_id)$a$);
  v := pg_temp.trocar(v, $a$    SELECT COALESCE(SUM(GREATEST(COALESCE(o.viaveis, 0), en.vivos + en.mortos + en.nao_nasc)), 0) AS n
    FROM ecl_ninho en
    LEFT JOIN vw_ninho_ovos o ON o.ninho_id = en.ninho_id$a$,
$a$    SELECT COALESCE(SUM(ve.incubados), 0) AS n
    FROM vw_ninho_eclosao ve JOIN base_ids bi ON bi.id = ve.ninho_id$a$);
  v := pg_temp.trocar(v, $a$NULLIF(ec.vivos + ec.mortos + ec.nao_nasc, 0)$a$, $a$NULLIF((SELECT n FROM incubados), 0)$a$, 2);
  EXECUTE v;

  v := pg_get_functiondef('public.bio_analise_complementar(uuid,uuid,uuid,uuid)'::regprocedure);
  v := pg_temp.trocar(v, $a$(p_praia_id IS NULL OR n.praia_id = p_praia_id)$a$, $a$(p_praia_id IS NULL OR n.praia_id = p_praia_id OR n.praia_atual_id = p_praia_id)$a$);
  v := pg_temp.trocar(v, $a$      GREATEST(o.viaveis, en.vivos + en.mortos + en.nao_nasc) AS incubados
    FROM ovo o JOIN ecl_ninho en ON en.ninho_id = o.id$a$,
$a$      ve.incubados
    FROM ovo o JOIN ecl_ninho en ON en.ninho_id = o.id JOIN vw_ninho_eclosao ve ON ve.ninho_id = o.id$a$);
  EXECUTE v;

  -- Com uma praia escolhida, o resultado é o dos ninhos dela, onde quer que
  -- tenham incubado; sem filtro, segue contado onde o ninho incubou.
  v := pg_get_functiondef('public.bio_analise_praias(uuid,uuid,uuid,uuid)'::regprocedure);
  v := pg_temp.trocar(v, $a$    SELECT n.praia_atual_id AS praia_id,$a$, $a$    SELECT COALESCE(p_praia_id, n.praia_atual_id) AS praia_id,$a$);
  v := pg_temp.trocar(v, $a$    GROUP BY n.praia_atual_id$a$, $a$    GROUP BY 1$a$);
  v := pg_temp.trocar(v, $a$      COALESCE(SUM(e.ovos_nao_nascidos), 0)       AS ovos_nao_nascidos$a$,
$a$      COALESCE(SUM(e.ovos_nao_nascidos), 0)       AS ovos_nao_nascidos,
      SUM($a$ || c_inc || $a$n.id))                AS incubados,
      COUNT(e.filhotes_vivos)                     AS conferidos$a$);
  v := pg_temp.trocar(v, $a$NULLIF(COALESCE(ec.filhotes_vivos, 0) + COALESCE(ec.filhotes_mortos, 0) + COALESCE(ec.ovos_nao_nascidos, 0), 0)
      , 1)                               AS taxa_eclosao_pct,$a$,
$a$NULLIF(ec.incubados, 0)
      , 1)                               AS taxa_eclosao_pct,
      COALESCE(ec.conferidos, 0)         AS ninhos_conferidos,$a$);
  EXECUTE v;

  -- ── Aplicativo ──────────────────────────────────────────────────────
  v := pg_get_functiondef('public.bio_dados_aba(uuid,especie_quelonio)'::regprocedure);
  v := pg_temp.trocar(v, $a$      SELECT filhotes_vivos, filhotes_mortos, ovos_nao_nascidos, filhotes_anomalia,$a$,
                         $a$      SELECT $a$ || c_inc || $a$n.id) AS incubados, filhotes_vivos, filhotes_mortos, ovos_nao_nascidos, filhotes_anomalia,$a$);
  v := pg_temp.trocar(v, $a$      e.filhotes_vivos,
$a$, $a$      e.incubados,
      e.filhotes_vivos,
$a$);
  v := pg_temp.trocar(v, $a$SUM(filhotes_vivos + filhotes_mortos + ovos_nao_nascidos)$a$, $a$SUM(incubados)$a$);
  v := pg_temp.trocar(v, $a$      COUNT(*) FILTER (WHERE ja_transferido)                AS ja_transferidos,$a$,
$a$      COUNT(*) FILTER (WHERE ja_transferido)                AS ja_transferidos,
      COUNT(*) FILTER (WHERE filhotes_vivos > 0)            AS com_filhote,
      COALESCE(SUM(incubados), 0)                           AS ovos_incubados,$a$);
  v := pg_temp.trocar(v, $a$NULLIF(a.filhotes_vivos + a.filhotes_mortos + a.ovos_nao_nascidos, 0)$a$, $a$NULLIF(a.ovos_incubados, 0)$a$);
  v := pg_temp.trocar(v, $a$ROUND(100.0 * a.eclodidos / NULLIF(a.total_ninhos - a.encerrados, 0), 1)$a$,
                         $a$ROUND(100.0 * a.com_filhote / NULLIF(a.total_ninhos - a.encerrados, 0), 1)$a$);
  EXECUTE v;

  SELECT pg_get_functiondef(oid) INTO STRICT v FROM pg_proc WHERE proname = 'bio_dashboard_praias' AND pronamespace = 'public'::regnamespace;
  v := pg_temp.trocar(v, $a$SUM(b.filhotes_vivos + b.filhotes_mortos + b.ovos_nao_nascidos)$a$, $a$SUM($a$ || c_inc || $a$b.id))$a$);
  EXECUTE v;
  SELECT pg_get_functiondef(oid) INTO STRICT v FROM pg_proc WHERE proname = 'bio_meus_dados' AND pronamespace = 'public'::regnamespace;
  v := pg_temp.trocar(v, $a$SUM(e.filhotes_vivos + e.filhotes_mortos + e.ovos_nao_nascidos)$a$, $a$SUM($a$ || c_inc || $a$e.ninho_id))$a$);
  EXECUTE v;
  SELECT pg_get_functiondef(oid) INTO STRICT v FROM pg_proc WHERE proname = 'bio_monitoramento_eclosao' AND pronamespace = 'public'::regnamespace;
  v := pg_temp.trocar(v, $a$SUM(e.filhotes_vivos + e.filhotes_mortos + e.ovos_nao_nascidos)$a$, $a$SUM($a$ || c_inc || $a$e.ninho_id))$a$);
  EXECUTE v;

  -- ── Mapa ────────────────────────────────────────────────────────────
  SELECT pg_get_functiondef(oid) INTO STRICT v FROM pg_proc WHERE proname = 'bio_mapa_praias' AND pronamespace = 'public'::regnamespace;
  v := pg_temp.trocar(v, $a$SUM(nf.filhotes_vivos + nf.filhotes_mortos + nf.ovos_nao_nascidos)$a$, $a$SUM($a$ || c_inc || $a$nf.id))$a$);
  EXECUTE v;
  SELECT pg_get_functiondef(oid) INTO STRICT v FROM pg_proc WHERE proname = 'bio_mapa_ninhos' AND pronamespace = 'public'::regnamespace;
  v := pg_temp.trocar(v, $a$NULLIF(e.filhotes_vivos + e.filhotes_mortos + e.ovos_nao_nascidos, 0)$a$, $a$NULLIF($a$ || c_inc || $a$e.ninho_id), 0)$a$);
  EXECUTE v;
  v := pg_get_viewdef('public.vw_praias_biomonitor'::regclass);
  v := pg_temp.trocar(v, $a$sum(((e.filhotes_vivos + e.filhotes_mortos) + e.ovos_nao_nascidos))$a$, $a$sum($a$ || c_inc || $a$e.ninho_id))$a$);
  EXECUTE 'CREATE OR REPLACE VIEW public.vw_praias_biomonitor WITH (security_invoker = true) AS ' || v;

  -- ── Fechamento: quantos ninhos encerrados tiveram filhote (estimativa) ─
  v := pg_get_functiondef('public.bio_fechamento_temporada(uuid,uuid,uuid)'::regprocedure);
  v := pg_temp.trocar(v, $a$      COALESCE(SUM(e.filhotes_vivos), 0)                                AS vivos_contados,$a$,
$a$      COALESCE(SUM(e.filhotes_vivos), 0)                                AS vivos_contados,
      COUNT(e.id) FILTER (WHERE e.filhotes_vivos > 0)                   AS com_filhote_contados,
      COALESCE(SUM(o.postura), 0)                                       AS postura,$a$);
  v := pg_temp.trocar(v, $a$    SELECT f.*, c.ninhos, c.ninhos_conferidos, c.vivos_contados,$a$,
                         $a$    SELECT f.*, c.ninhos, c.ninhos_conferidos, c.vivos_contados, c.com_filhote_contados, c.postura,$a$);
  v := pg_temp.trocar(v, $a$  h AS (
    SELECT g.*, GREATEST(g.ovos_encerrados - g.ovos_predados_estimados - g.soltos_estimados, 0) AS ovos_gorados_estimados FROM g
  )$a$,
$a$  -- Filhotes por ninho que teve filhote, na temporada inteira: é o que se sabe
  -- dos ninhos que a equipe abriu e contou.
  m AS (
    SELECT n.temporada_id, SUM(e.filhotes_vivos)::numeric / COUNT(*) AS media
    FROM ninhos_quelonios n JOIN eclosoes_ninho e ON e.ninho_id = n.id
    WHERE e.filhotes_vivos > 0 AND n.temporada_id IN (SELECT temporada_id FROM f) GROUP BY 1
  ),
  lim AS (
    SELECT g.*, m.media,
      LEAST(g.ninhos_encerrados - g.predados_estimados, g.soltos_estimados) AS com_filhote_max,
      CEIL(g.soltos_estimados * g.ninhos_encerrados / NULLIF(g.ovos_encerrados, 0)::numeric) AS com_filhote_piso
    FROM g LEFT JOIN m ON m.temporada_id = g.temporada_id
  ),
  h AS (
    SELECT lim.*, GREATEST(ovos_encerrados - ovos_predados_estimados - soltos_estimados, 0) AS ovos_gorados_estimados,
      LEAST(COALESCE(com_filhote_piso, 0), com_filhote_max) AS com_filhote_min,
      LEAST(GREATEST(ROUND(soltos_estimados / media), COALESCE(com_filhote_piso, 0)), com_filhote_max) AS com_filhote_estimados
    FROM lim
  )$a$);
  v := pg_temp.trocar(v, $a$      'praia_id', praia_id, 'praia', praia, 'ninhos', ninhos,$a$,
$a$      'praia_id', praia_id, 'praia', praia, 'ninhos', ninhos,
      'fechamento_id', id, 'postura', postura,
      'taxa_pct', ROUND(100.0 * (vivos_contados + soltos_estimados) / NULLIF(postura, 0), 1),
      'com_filhote_contados', com_filhote_contados, 'com_filhote_estimados', com_filhote_estimados,
      'com_filhote_min', com_filhote_min, 'com_filhote_max', com_filhote_max,
      'media_filhotes_ninho', ROUND(media, 1),$a$);
  EXECUTE v;
END $m$;

-- ── Taxas da temporada: leitura única ────────────────────────────────
-- `conferidos` = ninhos abertos e contados. `temporada` = todos os ovos postos,
-- somando a parte estimada do fechamento. Quando não dá para calcular,
-- `temporada` vem nula e `motivo` diz por quê:
--   em_andamento  há ninho sem desfecho e sem fechamento;
--   recorte       o filtro corta ninhos encerrados que só têm total por berçário.
CREATE OR REPLACE FUNCTION public.bio_taxas_temporada(
  p_temporada_id uuid DEFAULT NULL, p_programa_id uuid DEFAULT NULL, p_uc_id uuid DEFAULT NULL, p_praia_id uuid DEFAULT NULL,
  p_tipo_localizacao tipo_localizacao_praia DEFAULT NULL, p_especie especie_quelonio DEFAULT NULL, p_meu_grupo boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE
  v_mesa boolean := COALESCE(pode_ver('biomonitor'), false) AND NOT COALESCE(p_meu_grupo, false);
  a record; f record; v_motivo text; v_temp jsonb;
  v_filhotes bigint; v_gorados bigint; v_perdidos bigint;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  WITH base AS (
    SELECT n.status, n.fechamento_id, o.postura, o.viaveis, o.perdas_total, o.perda_predacao,
      e.ninho_id IS NOT NULL AS aberto, e.vivos, e.mortos, e.nao_nascidos, e.incubados, e.sem_destino
    FROM ninhos_quelonios n
    JOIN vw_ninho_ovos o ON o.ninho_id = n.id
    LEFT JOIN vw_ninho_eclosao e ON e.ninho_id = n.id
    LEFT JOIN praias_monitoramento p ON p.id = n.praia_id
    LEFT JOIN grupos_biomonitor g ON g.id = n.grupo_id
    WHERE (v_mesa OR n.grupo_id IN (SELECT bio_meu_grupo_ids()))
      AND (p_temporada_id IS NULL OR n.temporada_id = p_temporada_id)
      AND (p_programa_id IS NULL OR g.programa_id = p_programa_id)
      AND (p_uc_id IS NULL OR COALESCE(n.uc_id, p.uc_id) = p_uc_id)
      AND (p_praia_id IS NULL OR n.praia_id = p_praia_id OR n.praia_atual_id = p_praia_id)
      AND (p_tipo_localizacao IS NULL OR p.tipo_localizacao = p_tipo_localizacao)
      AND (p_especie IS NULL OR n.especie = p_especie)
  )
  SELECT COUNT(*) AS ninhos,
    COUNT(*) FILTER (WHERE aberto)                                                       AS conferidos,
    COUNT(*) FILTER (WHERE vivos > 0)                                                    AS com_filhote,
    COUNT(*) FILTER (WHERE status = 'perdido' AND NOT aberto)                            AS perdidos,
    COUNT(*) FILTER (WHERE status = 'perdido' AND NOT aberto AND perda_predacao > 0)     AS predados,
    COUNT(*) FILTER (WHERE status = 'encerrado')                                         AS encerrados,
    COUNT(*) FILTER (WHERE NOT aberto AND status NOT IN ('perdido', 'encerrado'))        AS sem_desfecho,
    COUNT(*) FILTER (WHERE sem_destino <> 0)                                             AS a_conferir,
    COALESCE(SUM(postura), 0)                                                            AS postura,
    COALESCE(SUM(perdas_total), 0) + COALESCE(SUM(viaveis) FILTER (WHERE status = 'perdido' AND NOT aberto), 0) AS ovos_perdidos,
    COALESCE(SUM(incubados), 0) AS incubados, COALESCE(SUM(vivos), 0) AS vivos,
    COALESCE(SUM(mortos), 0) AS mortos, COALESCE(SUM(nao_nascidos), 0) AS nao_nascidos,
    (SELECT jsonb_object_agg(COALESCE(x.fechamento_id::text, ''), x.n)
       FROM (SELECT fechamento_id, COUNT(*) AS n FROM base WHERE status = 'encerrado' GROUP BY 1) x) AS enc
  INTO a FROM base;

  -- Só entra o fechamento cujos ninhos encerrados estão TODOS no recorte.
  SELECT COALESCE(SUM((x->>'ninhos_encerrados')::int), 0)       AS encerrados,
    COALESCE(SUM((x->>'soltos_estimados')::int), 0)             AS filhotes,
    COALESCE(SUM((x->>'ovos_gorados_estimados')::int), 0)       AS gorados,
    COALESCE(SUM((x->>'ovos_predados_estimados')::int), 0)      AS ovos_predados,
    COALESCE(SUM((x->>'predados_estimados')::int), 0)           AS predados,
    COALESCE(SUM((x->>'com_filhote_estimados')::int), 0)        AS com_filhote,
    COALESCE(bool_and(x->>'com_filhote_estimados' IS NOT NULL), true) AS tem_media,
    COALESCE(SUM((x->>'com_filhote_min')::int), 0)              AS com_min,
    COALESCE(SUM((x->>'com_filhote_max')::int), 0)              AS com_max,
    MAX((x->>'media_filhotes_ninho')::numeric)                  AS media,
    jsonb_agg(jsonb_build_object('praia_id', x->'praia_id', 'praia', x->'praia', 'ninhos', x->'ninhos',
      'ninhos_conferidos', x->'ninhos_conferidos', 'ovos_postos', x->'postura', 'taxa_pct', x->'taxa_pct') ORDER BY x->>'praia') AS praias
  INTO f
  FROM jsonb_array_elements(COALESCE(bio_fechamento_temporada(p_temporada_id, NULL, p_programa_id)->'praias', '[]'::jsonb)) x
  WHERE (a.enc->>(x->>'fechamento_id'))::int = (x->>'ninhos_encerrados')::int;

  v_motivo := CASE WHEN a.ninhos = 0 THEN 'vazio' WHEN a.sem_desfecho > 0 THEN 'em_andamento'
                   WHEN a.encerrados <> f.encerrados THEN 'recorte' END;

  IF v_motivo IS NULL THEN
    v_filhotes := a.vivos + f.filhotes;
    v_gorados  := a.nao_nascidos + f.gorados;
    v_perdidos := a.ovos_perdidos + f.ovos_predados;
    v_temp := jsonb_build_object(
      'estimada', a.encerrados > 0, 'ovos_postos', a.postura,
      'taxa_pct', ROUND(100.0 * v_filhotes / NULLIF(a.postura, 0), 1),
      'filhotes', v_filhotes, 'filhotes_contados', a.vivos, 'filhotes_estimados', f.filhotes,
      'goraram', v_gorados, 'goraram_contados', a.nao_nascidos, 'goraram_estimados', f.gorados,
      'perdidos', v_perdidos, 'perdidos_contados', a.ovos_perdidos, 'perdidos_estimados', f.ovos_predados,
      'mortos', a.mortos,
      'diferenca', a.postura - v_filhotes - v_gorados - v_perdidos - a.mortos,
      'viaveis', a.postura - v_perdidos,
      'com_filhote', CASE WHEN f.tem_media THEN a.com_filhote + f.com_filhote END,
      'com_filhote_contados', a.com_filhote,
      'com_filhote_estimados', CASE WHEN f.tem_media THEN f.com_filhote END,
      'com_filhote_min', a.com_filhote + f.com_min, 'com_filhote_max', a.com_filhote + f.com_max,
      'nidificacao_pct', CASE WHEN f.tem_media THEN ROUND(100.0 * (a.com_filhote + f.com_filhote) / a.ninhos, 1) END,
      'nidificacao_min_pct', ROUND(100.0 * (a.com_filhote + f.com_min) / a.ninhos, 1),
      'nidificacao_max_pct', ROUND(100.0 * (a.com_filhote + f.com_max) / a.ninhos, 1),
      'media_filhotes_ninho', f.media,
      'predados', a.predados + f.predados, 'predados_contados', a.predados,
      'predacao_pct', ROUND(100.0 * (a.predados + f.predados) / a.ninhos, 1));
  END IF;

  RETURN jsonb_build_object(
    'ninhos', a.ninhos, 'motivo', v_motivo, 'temporada', v_temp, 'praias', f.praias, 'a_conferir', a.a_conferir,
    'conferidos', jsonb_build_object(
      'ninhos', a.conferidos, 'com_filhote', a.com_filhote, 'perdidos', a.perdidos,
      'desfecho', a.conferidos + a.perdidos, 'encerrados', a.encerrados, 'sem_desfecho', a.sem_desfecho,
      'incubados', a.incubados, 'vivos', a.vivos, 'mortos', a.mortos, 'nao_nascidos', a.nao_nascidos,
      'taxa_pct', ROUND(100.0 * a.vivos / NULLIF(a.incubados, 0), 1),
      'nidificacao_pct', ROUND(100.0 * a.com_filhote / NULLIF(a.conferidos + a.perdidos, 0), 1)));
END $f$;
REVOKE ALL ON FUNCTION public.bio_taxas_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,especie_quelonio,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bio_taxas_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,especie_quelonio,boolean) TO authenticated;

-- ── Prova: chama tudo o que mudou e confere que os números são os mesmos ─
DO $m$
DECLARE u uuid; t uuid; r jsonb; c jsonb; x numeric;
BEGIN
  SELECT id INTO u FROM usuarios WHERE perfil = 'super_admin' AND ativo ORDER BY id LIMIT 1;
  SELECT temporada_id INTO t FROM bio_fechamentos_temporada WHERE ativo LIMIT 1;
  IF u IS NULL OR t IS NULL THEN RETURN; END IF;   -- banco novo
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  r := bio_taxas_temporada(t);
  c := r->'conferidos';
  IF r->'temporada' = 'null'::jsonb OR r->'temporada' IS NULL THEN RAISE EXCEPTION '443: sem taxa da temporada (%)', r->>'motivo'; END IF;
  IF (r#>>'{temporada,filhotes}')::int <> (SELECT SUM(soltos_informado) FROM bio_fechamentos_temporada WHERE temporada_id = t AND ativo) THEN
    RAISE EXCEPTION '443: filhotes da temporada diferente do informado: %', r->'temporada'; END IF;
  FOREACH x IN ARRAY ARRAY[
    (bio_relatorio_completo(t)#>>'{kpis,taxa_eclosao_pct}')::numeric,
    (bio_analise_detalhada(t)#>>'{eclosao,taxa_eclosao_pct}')::numeric,
    (bio_analise_detalhada(t)#>>'{eclosao,taxa_emergencia_pct}')::numeric] LOOP
    IF x IS DISTINCT FROM (c->>'taxa_pct')::numeric THEN RAISE EXCEPTION '443: taxa % diferente de %', x, c->>'taxa_pct'; END IF;
  END LOOP;
  PERFORM bio_analise_cientifica(t), bio_analise_complementar(t), bio_analise_praias(t), bio_dados_aba(t),
    bio_dashboard_praias(t), bio_monitoramento_eclosao(), bio_mapa_praias(), bio_mapa_ninhos();
  PERFORM bio_meus_dados();
  PERFORM taxa_eclosao_pct FROM vw_praias_biomonitor;
  PERFORM set_config('request.jwt.claims', '', true);
END $m$;
