-- 371 — Incubação média: só intervalos plausíveis (20–200 dias), com contagem de ignorados
--
-- Achado em 17/12/2026: bio_dados_aba, bio_relatorio_completo e
-- bio_analise_detalhada devolviam incubacao_media_dias = -4938 para a
-- temporada Quelônios 2026/2027. Causa: UMA eclosão (ninho
-- PRCG-TR-2026-002, Praia da Curva Grande) gravada com data de nascimento
-- 21/10/0026 em vez de 21/10/2026 (ano digitado "26") — intervalo de
-- -730.419 dias contra 145 eclosões entre 20 e 200 dias (média real 65).
--
-- Duas correções, decididas com o usuário:
--   1. DADO: a data volta a 21/10/2026 (66 dias). A tela de Validação não
--      edita data de nascimento, por isso a correção é feita aqui.
--   2. CONTA: regra ÚNICA bio_incubacao_dias_valido(dias) — devolve o
--      intervalo só se estiver entre 20 e 200 dias, senão NULL. As três
--      funções a usam e passam a devolver quantos intervalos foram
--      ignorados (incubacao_ignorados / incubacao.ignorados), para a tela
--      dizer isso em vez de publicar um número absurdo.
--
-- As funções são alteradas por troca pontual no corpo ATUAL de produção
-- (pg_get_functiondef), nunca recopiando migration antiga — mesmo método
-- da 349. Cada trecho tem contagem esperada; diferente disso, aborta.
--
-- Conferido em produção (17/12/2026, como super_admin, temporada 2026/2027):
--   antes ........................ -4938 nas três funções
--   só a regra, dado ainda errado . 65 dias, 1 ignorado (teste com ROLLBACK)
--   regra + dado corrigido ....... 65 dias (análise: 65,3; N 146), 0 ignorados
-- Guarda: tests/biomonitor-incubacao-media.test.js.

-- ── 0. Regra única ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.bio_incubacao_dias_valido(p_dias integer)
RETURNS integer
LANGUAGE sql IMMUTABLE STRICT
SET search_path = public
AS $$ SELECT CASE WHEN p_dias BETWEEN 20 AND 200 THEN p_dias END $$;

COMMENT ON FUNCTION public.bio_incubacao_dias_valido(integer) IS
  'Intervalo encontro→nascimento que entra na média de incubação: 20 a 200 dias; fora disso NULL (data digitada errada). Fonte única — migration 371.';

REVOKE ALL ON FUNCTION public.bio_incubacao_dias_valido(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bio_incubacao_dias_valido(integer) TO authenticated;

-- ── 1. Dado ─────────────────────────────────────────────────────────
UPDATE public.eclosoes_ninho
   SET data_nascimento = DATE '2026-10-21'
 WHERE id = 'f77cbc1c-bc43-443b-acd0-c966f77664eb'
   AND data_nascimento = DATE '0026-10-21';

-- ── 2. Conta ────────────────────────────────────────────────────────
CREATE FUNCTION pg_temp.mig371_trocar(p_texto text, p_regex text, p_para text, p_esperado int)
RETURNS text LANGUAGE plpgsql AS $f$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM regexp_matches(p_texto, p_regex, 'g');
  IF v_n <> p_esperado THEN
    RAISE EXCEPTION 'migration 371: trecho esperado % vez(es), achado %: %', p_esperado, v_n, left(p_regex, 120);
  END IF;
  RETURN regexp_replace(p_texto, p_regex, p_para, 'g');
END $f$;

DO $mig$
DECLARE v text;
BEGIN
  -- ── bio_dados_aba ───────────────────────────────────────────────
  v := pg_get_functiondef('public.bio_dados_aba(uuid,especie_quelonio)'::regprocedure);
  v := pg_temp.mig371_trocar(v,
    $r$CASE\s+WHEN e\.data_nascimento IS NOT NULL AND n\.data_encontro IS NOT NULL\s+THEN \(e\.data_nascimento - n\.data_encontro\)\s+END AS dias_incubacao$r$,
    $p$bio_incubacao_dias_valido(e.data_nascimento - n.data_encontro) AS dias_incubacao,
      (e.data_nascimento IS NOT NULL AND n.data_encontro IS NOT NULL
        AND bio_incubacao_dias_valido(e.data_nascimento - n.data_encontro) IS NULL) AS incubacao_ignorada$p$, 1);
  v := pg_temp.mig371_trocar(v,
    $r$(ROUND\(AVG\(dias_incubacao\)::numeric\)\s+AS incubacao_media_dias,)$r$,
    $p$\1
      COUNT(*) FILTER (WHERE incubacao_ignorada)            AS incubacao_ignorados,$p$, 1);
  v := pg_temp.mig371_trocar(v,
    $r$('incubacao_media_dias',\s+a\.incubacao_media_dias,)$r$,
    $p$\1
    'incubacao_ignorados',      a.incubacao_ignorados,$p$, 1);
  EXECUTE v;

  -- ── bio_relatorio_completo ──────────────────────────────────────
  v := pg_get_functiondef('public.bio_relatorio_completo(uuid,uuid,uuid,uuid,tipo_localizacao_praia)'::regprocedure);
  v := pg_temp.mig371_trocar(v,
    $r$CASE WHEN e\.data_nascimento IS NOT NULL AND n\.data_encontro IS NOT NULL\s+THEN \(e\.data_nascimento - n\.data_encontro\) END AS dias_incubacao$r$,
    $p$bio_incubacao_dias_valido(e.data_nascimento - n.data_encontro) AS dias_incubacao,
      (e.data_nascimento IS NOT NULL AND n.data_encontro IS NOT NULL
        AND bio_incubacao_dias_valido(e.data_nascimento - n.data_encontro) IS NULL) AS incubacao_ignorada$p$, 1);
  v := pg_temp.mig371_trocar(v,
    $r$(ROUND\(AVG\(dias_incubacao\) FILTER \(WHERE conta_ecl\)::numeric\) AS incubacao_media_dias,)$r$,
    $p$\1
      COUNT(*) FILTER (WHERE conta_ecl AND incubacao_ignorada) AS incubacao_ignorados,$p$, 2);
  -- kpis já usa 98 dos 100 argumentos: entra no || jsonb_build_object(...)
  v := pg_temp.mig371_trocar(v,
    $r$('total_ovos_ninho_perdido', a\.total_ovos_ninho_perdido)(\s+\) FROM agg a)$r$,
    $p$\1,
        'incubacao_ignorados',      a.incubacao_ignorados\2$p$, 1);
  EXECUTE v;

  -- ── bio_analise_detalhada ───────────────────────────────────────
  v := pg_get_functiondef('public.bio_analise_detalhada(uuid,uuid,uuid,uuid)'::regprocedure);
  v := pg_temp.mig371_trocar(v,
    $r$\(e\.data_nascimento - n\.data_encontro\)(\s+AS dias_obs,)$r$,
    $p$bio_incubacao_dias_valido(e.data_nascimento - n.data_encontro)\1$p$, 1);
  v := pg_temp.mig371_trocar(v,
    $r$'n',\s+\(SELECT COUNT\(\*\) FROM incub\),$r$,
    $p$'n',            (SELECT COUNT(dias_obs) FROM incub),
      'ignorados',    (SELECT COUNT(*) FROM incub WHERE dias_obs IS NULL),$p$, 1);
  v := pg_temp.mig371_trocar(v,
    $r$FROM incub ORDER BY dias_obs LIMIT 60$r$,
    $p$FROM incub WHERE dias_obs IS NOT NULL ORDER BY dias_obs LIMIT 60$p$, 1);
  EXECUTE v;
END $mig$;
