-- 398d — "Eficiência do ninho" também deixa fora os ninhos encerrados sem
-- registro individual (senão caía de 63% para 18% só por falta de dado).
CREATE FUNCTION pg_temp.mig398_trocar(corpo text, de text, para text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE n int := (length(corpo) - length(replace(corpo, de, ''))) / length(de);
BEGIN
  IF n <> 1 THEN RAISE EXCEPTION '398d: trecho aparece % vez(es): %', n, left(de, 90); END IF;
  RETURN replace(corpo, de, para);
END $f$;
DO $m$
DECLARE v text;
BEGIN
  v := pg_get_functiondef('public.bio_relatorio_completo(uuid,uuid,uuid,uuid,tipo_localizacao_praia)'::regprocedure);
  v := pg_temp.mig398_trocar(v, $a$      COUNT(*) FILTER (WHERE status = 'encerrado') AS encerrados_todos,$a$,
$a$      COUNT(*) FILTER (WHERE status = 'encerrado') AS encerrados_todos,
      COALESCE(SUM(ovos_integros) FILTER (WHERE conta_nidif AND status <> 'encerrado'), 0) AS ovos_integros_conferidos,$a$);
  v := pg_temp.mig398_trocar(v, $a$ROUND(100.0 * a.total_filhotes_vivos / NULLIF(a.total_ovos_integros, 0), 1)$a$,
                                $a$ROUND(100.0 * a.total_filhotes_vivos / NULLIF(a.ovos_integros_conferidos, 0), 1)$a$);
  v := pg_temp.mig398_trocar(v, $a$NULLIF(COALESCE(SUM(ovos_integros) FILTER (WHERE conta_ecl), 0), 0), 1) AS eficiencia_pct,$a$,
                                $a$NULLIF(COALESCE(SUM(ovos_integros) FILTER (WHERE conta_ecl AND status <> 'encerrado'), 0), 0), 1) AS eficiencia_pct,$a$);
  EXECUTE v;
  v := pg_get_functiondef('public.bio_dados_aba(uuid,especie_quelonio)'::regprocedure);
  v := pg_temp.mig398_trocar(v, $a$      COUNT(*) FILTER (WHERE ja_transferido)                AS ja_transferidos,$a$,
$a$      COUNT(*) FILTER (WHERE ja_transferido)                AS ja_transferidos,
      COALESCE(SUM(ovos_integros) FILTER (WHERE status <> 'encerrado'), 0) AS ovos_integros_conferidos,$a$);
  v := pg_temp.mig398_trocar(v, $a$ROUND(100.0 * a.filhotes_vivos / NULLIF(a.total_ovos_integros, 0), 1)$a$,
                                $a$ROUND(100.0 * a.filhotes_vivos / NULLIF(a.ovos_integros_conferidos, 0), 1)$a$);
  EXECUTE v;
END $m$;
