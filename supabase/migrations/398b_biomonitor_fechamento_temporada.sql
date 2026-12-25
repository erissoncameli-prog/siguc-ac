-- 398b — Biomonitor: fechamento da temporada por praia berçário.
--
-- Temporada 2026/2027: a equipe não conseguiu lançar todas as eclosões no
-- app. 409 ninhos ficaram sem desfecho e só existe o total informado pela
-- equipe. O total entra AGREGADO e marcado como estimado; nenhuma eclosão é
-- inventada por ninho (as taxas por ninho usam só os ninhos conferidos).
--
-- A tabela guarda só o que foi INFORMADO (totais da temporada). A parte
-- estimada é derivada: informado − contado. Assim, eclosão ou soltura real
-- lançada depois diminui a estimativa sozinha, sem contar duas vezes.

CREATE TABLE IF NOT EXISTS public.bio_fechamentos_temporada (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  temporada_id       uuid NOT NULL REFERENCES temporadas_biomonitor(id),
  praia_id           uuid NOT NULL REFERENCES praias_monitoramento(id),
  grupo_id           uuid NOT NULL REFERENCES grupos_biomonitor(id),
  data_soltura       date NOT NULL,
  soltos_informado   integer NOT NULL CHECK (soltos_informado >= 0),
  ninhos_predados_informado integer NOT NULL DEFAULT 0 CHECK (ninhos_predados_informado >= 0),
  predador           text,
  metodo             text NOT NULL,
  observacoes        text,
  lancado_por        uuid NOT NULL REFERENCES usuarios(id),
  lancado_em         timestamptz NOT NULL DEFAULT now(),
  ativo              boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS bio_fechamentos_temporada_uk
  ON public.bio_fechamentos_temporada (temporada_id, praia_id) WHERE ativo;
COMMENT ON TABLE public.bio_fechamentos_temporada IS
  'Totais INFORMADOS pela equipe ao fechar a temporada, por praia berçário. A parte estimada (informado − contado) é derivada em bio_fechamento_temporada().';

ALTER TABLE public.bio_fechamentos_temporada ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bio_fechamentos_temporada FROM anon, authenticated;
GRANT SELECT ON public.bio_fechamentos_temporada TO authenticated;
CREATE POLICY bio_fechamentos_select ON public.bio_fechamentos_temporada
  FOR SELECT TO authenticated
  USING (pode_ver('biomonitor') OR grupo_id IN (SELECT bio_meu_grupo_ids()));

ALTER TABLE public.ninhos_quelonios
  ADD COLUMN IF NOT EXISTS fechamento_id uuid REFERENCES bio_fechamentos_temporada(id);
CREATE INDEX IF NOT EXISTS ninhos_quelonios_fechamento_idx
  ON public.ninhos_quelonios (fechamento_id) WHERE fechamento_id IS NOT NULL;

-- ── Leitura única do fechamento (contado × estimado) ─────────────────
CREATE OR REPLACE FUNCTION public.bio_fechamento_temporada(
  p_temporada_id uuid DEFAULT NULL, p_praia_id uuid DEFAULT NULL, p_programa_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE v jsonb; v_mesa boolean := COALESCE(pode_ver('biomonitor'), false);
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  WITH f AS (
    SELECT x.*, p.nome AS praia, u.nome_completo AS lancado_por_nome
    FROM bio_fechamentos_temporada x
    JOIN praias_monitoramento p ON p.id = x.praia_id
    JOIN temporadas_biomonitor t ON t.id = x.temporada_id
    LEFT JOIN usuarios u ON u.id = x.lancado_por
    WHERE x.ativo
      AND (v_mesa OR x.grupo_id IN (SELECT bio_meu_grupo_ids()))
      AND (p_temporada_id IS NULL OR x.temporada_id = p_temporada_id)
      AND (p_praia_id     IS NULL OR x.praia_id = p_praia_id)
      AND (p_programa_id  IS NULL OR t.programa_id = p_programa_id)
  ),
  c AS (
    SELECT f.id,
      COUNT(n.id)                                                       AS ninhos,
      COUNT(e.id)                                                       AS ninhos_conferidos,
      COALESCE(SUM(e.filhotes_vivos), 0)                                AS vivos_contados,
      COUNT(n.id) FILTER (WHERE n.status = 'encerrado')                 AS ninhos_encerrados,
      COALESCE(SUM(o.viaveis) FILTER (WHERE n.status = 'encerrado'), 0) AS ovos_encerrados,
      COUNT(n.id) FILTER (WHERE n.status = 'perdido' AND o.perda_predacao > 0) AS predados_contados,
      COALESCE(SUM(s.q), 0)                                             AS soltos_contados
    FROM f
    JOIN ninhos_quelonios n ON n.temporada_id = f.temporada_id AND n.praia_atual_id = f.praia_id
    LEFT JOIN vw_ninho_ovos o ON o.ninho_id = n.id
    LEFT JOIN eclosoes_ninho e ON e.ninho_id = n.id
    LEFT JOIN LATERAL (SELECT SUM(qtd_soltada) AS q FROM solturas_filhotes WHERE ninho_id = n.id) s ON true
    GROUP BY f.id
  ),
  d AS (
    SELECT f.*, c.ninhos, c.ninhos_conferidos, c.vivos_contados, c.ninhos_encerrados,
      c.ovos_encerrados, c.predados_contados, c.soltos_contados,
      GREATEST(f.soltos_informado - c.soltos_contados, 0) AS soltos_estimados,
      LEAST(GREATEST(f.ninhos_predados_informado - c.predados_contados, 0), c.ninhos_encerrados) AS predados_estimados
    FROM f JOIN c ON c.id = f.id
  ),
  g AS (
    SELECT d.*, COALESCE(ROUND(d.predados_estimados * d.ovos_encerrados::numeric / NULLIF(d.ninhos_encerrados, 0)), 0) AS ovos_predados_estimados
    FROM d
  ),
  h AS (
    SELECT g.*, GREATEST(g.ovos_encerrados - g.ovos_predados_estimados - g.soltos_estimados, 0) AS ovos_gorados_estimados FROM g
  )
  SELECT CASE WHEN COUNT(*) = 0 THEN NULL ELSE jsonb_build_object(
    'soltos_total',            SUM(soltos_contados + soltos_estimados),
    'soltos_contados',         SUM(soltos_contados),
    'soltos_estimados',        SUM(soltos_estimados),
    'ninhos',                  SUM(ninhos),
    'ninhos_conferidos',       SUM(ninhos_conferidos),
    'ninhos_encerrados',       SUM(ninhos_encerrados),
    'ovos_encerrados',         SUM(ovos_encerrados),
    'predados_total',          SUM(predados_contados + predados_estimados),
    'predados_contados',       SUM(predados_contados),
    'predados_estimados',      SUM(predados_estimados),
    'ovos_predados_estimados', SUM(ovos_predados_estimados),
    'ovos_gorados_estimados',  SUM(ovos_gorados_estimados),
    'data_soltura',            MAX(data_soltura),
    'predador',                string_agg(DISTINCT predador, ', '),
    'metodo',                  string_agg(DISTINCT metodo, ' '),
    'lancado_por',             string_agg(DISTINCT lancado_por_nome, ', '),
    'lancado_em',              MAX(lancado_em),
    'praias', jsonb_agg(jsonb_build_object(
      'praia_id', praia_id, 'praia', praia, 'ninhos', ninhos,
      'ninhos_conferidos', ninhos_conferidos, 'ninhos_encerrados', ninhos_encerrados,
      'soltos_contados', soltos_contados, 'soltos_estimados', soltos_estimados,
      'predados_contados', predados_contados, 'predados_estimados', predados_estimados,
      'ovos_predados_estimados', ovos_predados_estimados,
      'ovos_gorados_estimados', ovos_gorados_estimados) ORDER BY praia)
  ) END INTO v FROM h;
  RETURN v;
END $f$;
REVOKE ALL ON FUNCTION public.bio_fechamento_temporada(uuid,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bio_fechamento_temporada(uuid,uuid,uuid) TO authenticated;

-- ── Dado real que chegar depois (celular que ainda não enviou) vence o
--    encerramento: eclosão ou destruição do ninho muda o status normalmente.
CREATE OR REPLACE FUNCTION public.trg_eclosao_atualizar_status_ninho()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
BEGIN
  UPDATE ninhos_quelonios
     SET status = 'eclodido', atualizado_em = now()
   WHERE id = NEW.ninho_id
     AND status IN ('encontrado','transferido','encerrado');
  RETURN NEW;
END $f$;

-- Troca pontual no corpo ATUAL de produção (mesmo padrão da 349): aborta se
-- o trecho não aparecer exatamente uma vez.
CREATE FUNCTION pg_temp.mig398_trocar(corpo text, de text, para text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE n int := (length(corpo) - length(replace(corpo, de, ''))) / length(de);
BEGIN
  IF n <> 1 THEN RAISE EXCEPTION '398b: trecho aparece % vez(es): %', n, left(de, 90); END IF;
  RETURN replace(corpo, de, para);
END $f$;

DO $m$
DECLARE v text;
BEGIN
  v := pg_get_functiondef('public.trg_visita_perdas_descarte()'::regprocedure);
  v := pg_temp.mig398_trocar(v, $a$WHERE id = NEW.ninho_id AND status IN ('encontrado','transferido');$a$,
                                $a$WHERE id = NEW.ninho_id AND status IN ('encontrado','transferido','encerrado');$a$);
  EXECUTE v;

  -- Relatório oficial. Taxas por ninho deixam fora os encerrados (não se
  -- sabe se eclodiram); a de transferência passa a olhar a praia, não o
  -- status, que muda quando o ninho eclode ou encerra.
  v := pg_get_functiondef('public.bio_relatorio_completo(uuid,uuid,uuid,uuid,tipo_localizacao_praia)'::regprocedure);
  v := pg_temp.mig398_trocar(v,
$a$      COUNT(*) FILTER (WHERE status = 'encontrado' AND conta_nidif) AS pendentes,
      COALESCE(SUM(qtd_ovos)$a$,
$a$      COUNT(*) FILTER (WHERE status = 'encontrado' AND conta_nidif) AS pendentes,
      COUNT(*) FILTER (WHERE status = 'encerrado' AND conta_ecl) AS encerrados,
      COUNT(*) FILTER (WHERE status = 'encerrado') AS encerrados_todos,
      COUNT(*) FILTER (WHERE praia_atual_id IS DISTINCT FROM praia_id AND conta_nidif) AS ja_transferidos,
      COALESCE(SUM(ovos_viaveis_ninho) FILTER (WHERE conta_ecl AND status = 'encerrado' AND data_nascimento IS NULL), 0) AS total_ovos_encerrados,
      COALESCE(SUM(qtd_ovos)$a$);
  v := pg_temp.mig398_trocar(v, $a$ROUND(100.0 * a.eclodidos / NULLIF(a.total_ninhos, 0), 1)$a$,
                                $a$ROUND(100.0 * a.eclodidos / NULLIF(a.total_ninhos - a.encerrados_todos, 0), 1)$a$);
  v := pg_temp.mig398_trocar(v, $a$'taxa_predacao_pct', ROUND(100.0 * a.perdidos / NULLIF(a.total_ninhos, 0), 1)$a$,
                                $a$'taxa_predacao_pct', ROUND(100.0 * a.perdidos / NULLIF(a.total_ninhos - a.encerrados_todos, 0), 1)$a$);
  v := pg_temp.mig398_trocar(v, $a$ROUND(100.0 * a.transferidos / NULLIF(a.total_ninhos, 0), 1)$a$,
                                $a$ROUND(100.0 * a.ja_transferidos / NULLIF(a.total_ninhos, 0), 1)$a$);
  v := pg_temp.mig398_trocar(v, $a$        'total_ovos_ninho_perdido', a.total_ovos_ninho_perdido$a$,
$a$        'total_ovos_ninho_perdido', a.total_ovos_ninho_perdido,
        'encerrados',               a.encerrados,
        'total_ovos_encerrados',    a.total_ovos_encerrados$a$);
  EXECUTE v;

  -- Aba Dados do app
  v := pg_get_functiondef('public.bio_dados_aba(uuid,especie_quelonio)'::regprocedure);
  v := pg_temp.mig398_trocar(v, $a$      n.monitor_id,
      n.data_encontro,$a$, $a$      n.monitor_id,
      (n.praia_atual_id IS DISTINCT FROM n.praia_id) AS ja_transferido,
      n.data_encontro,$a$);
  v := pg_temp.mig398_trocar(v, $a$      COUNT(*) FILTER (WHERE status_validacao = 'validado')               AS validados,$a$,
$a$      COUNT(*) FILTER (WHERE status = 'encerrado')          AS encerrados,
      COUNT(*) FILTER (WHERE ja_transferido)                AS ja_transferidos,
      COALESCE(SUM(ovos_viaveis_ninho) FILTER (WHERE status = 'encerrado' AND data_nascimento IS NULL), 0) AS ovos_encerrados,
      COUNT(*) FILTER (WHERE status_validacao = 'validado')               AS validados,$a$);
  v := pg_temp.mig398_trocar(v, $a$ROUND(100.0 * a.eclodidos / NULLIF(a.total_ninhos, 0), 1)$a$,
                                $a$ROUND(100.0 * a.eclodidos / NULLIF(a.total_ninhos - a.encerrados, 0), 1)$a$);
  v := pg_temp.mig398_trocar(v, $a$ROUND(100.0 * a.perdidos / NULLIF(a.total_ninhos, 0), 1)$a$,
                                $a$ROUND(100.0 * a.perdidos / NULLIF(a.total_ninhos - a.encerrados, 0), 1)$a$);
  v := pg_temp.mig398_trocar(v, $a$ROUND(100.0 * a.transferidos / NULLIF(a.total_ninhos, 0), 1)$a$,
                                $a$ROUND(100.0 * a.ja_transferidos / NULLIF(a.total_ninhos, 0), 1)$a$);
  v := pg_temp.mig398_trocar(v, $a$      'perdido',     a.perdidos$a$, $a$      'perdido',     a.perdidos,
      'encerrado',   a.encerrados$a$);
  v := pg_temp.mig398_trocar(v, $a$      'ovos_ninho_perdido', a.ovos_ninho_perdido$a$, $a$      'ovos_ninho_perdido', a.ovos_ninho_perdido,
      'ovos_encerrados', a.ovos_encerrados$a$);
  EXECUTE v;

  -- Relatório Científico: funil e eventos
  v := pg_get_functiondef('public.bio_analise_complementar(uuid,uuid,uuid,uuid)'::regprocedure);
  v := pg_temp.mig398_trocar(v, $a$      'ninhos_perdidos', (SELECT COUNT(*) FROM base WHERE status = 'perdido'),$a$,
$a$      'ninhos_perdidos', (SELECT COUNT(*) FROM base WHERE status = 'perdido'),
      'ninhos_encerrados', (SELECT COUNT(*) FROM base WHERE status = 'encerrado'),$a$);
  v := pg_temp.mig398_trocar(v, $a$      'incubados_abertos', (SELECT$a$,
$a$      'encerrados', (SELECT COALESCE(SUM(viaveis), 0) FROM ovo WHERE status = 'encerrado'),
      'incubados_abertos', (SELECT$a$);
  EXECUTE v;
END $m$;
