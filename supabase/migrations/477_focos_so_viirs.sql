-- 477_focos_so_viirs.sql (30/12/2026)
-- Focos de calor: uma série só do VIIRS, ao lado do total (decisão do dono, 30/12/2026).
--
-- O MODIS vai acabar: o Terra parou em 01/12/2026 e a NASA prevê o fim do Aqua para setembro de 2027. O Aqua é de 15% a 20% dos
-- focos de cada ano no Acre (2012 a 2025), então o total vai cair essa parte sem ter havido menos fogo. O total fica como está, e
-- os anos publicados não mudam: `focos` continua sendo VIIRS + MODIS, e `viirs` diz quantos deles são do VIIRS (de 2012 em diante).

ALTER TABLE public.focos_uc_mes  ADD COLUMN IF NOT EXISTS viirs integer NOT NULL DEFAULT 0;
ALTER TABLE public.focos_mun_mes ADD COLUMN IF NOT EXISTS viirs integer NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.focos_uc_mes.viirs  IS 'Dos focos da linha, quantos são do VIIRS (Suomi NPP até 1º/11/2026, NOAA-20 depois). Já está em `focos`: nunca somar os dois';
COMMENT ON COLUMN public.focos_mun_mes.viirs IS 'Dos focos da linha, quantos são do VIIRS. Já está em `focos`: nunca somar os dois';

-- As duas partiram do que está em produção; a novidade é a coluna viirs.
CREATE OR REPLACE FUNCTION public.focos_resumo_ano_atualizar() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  DELETE FROM focos_resumo_ano WHERE true;
  INSERT INTO focos_resumo_ano (ano, focos, origem, periodo_ini, periodo_fim)
  SELECT ano, count(*), min(origem), min(acq_date), max(acq_date)
    FROM vw_focos_linha_tempo
   GROUP BY ano;
  GET DIAGNOSTICS n = ROW_COUNT;

  DELETE FROM focos_uc_mes WHERE true;
  INSERT INTO focos_uc_mes (ano, mes, uc_id, origem, focos, viirs)
  SELECT ano, extract(month FROM acq_date)::int, uc_id, min(origem), count(*), count(*) FILTER (WHERE source LIKE 'VIIRS%')
    FROM vw_focos_linha_tempo
   GROUP BY ano, extract(month FROM acq_date), uc_id;
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION public.focos_mun_atualizar() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  DELETE FROM focos_mun_mes WHERE true;
  INSERT INTO focos_mun_mes (ano, mes, cd_ibge, origem, focos, viirs)
  SELECT ano, extract(month FROM acq_date)::int, cd_mun, min(origem), count(*), count(*) FILTER (WHERE source LIKE 'VIIRS%')
    FROM vw_focos_linha_tempo
   GROUP BY ano, extract(month FROM acq_date), cd_mun;
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM focos_bdq_mun_mes WHERE true;
  INSERT INTO focos_bdq_mun_mes (ano, mes, cd_ibge, focos)
  SELECT ano, extract(month FROM data_hora AT TIME ZONE 'UTC')::smallint, cd_mun, count(*)
    FROM focos_bdq_ref GROUP BY 1, 2, 3;
  RETURN n;
END $$;

-- Último dia do MODIS: vazio enquanto algum satélite dele estiver em uso. Registrar o fim do Aqua em focos_satelites basta para o
-- Painel de Fogo parar de comparar o total com os anos seguintes e para a série histórica pedir o MODIS só até esse dia.
CREATE OR REPLACE FUNCTION public.focos_modis_fim() RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN bool_and(encerrado_em IS NOT NULL) THEN max(encerrado_em) END FROM focos_satelites WHERE produto = 'MODIS'
$$;

-- Série histórica: o ano só entra quando o arquivo definitivo de cada satélite cobre a parte dele. Sem este limite, a temporada em
-- que o MODIS acabar, e todas as seguintes, esperariam para sempre um arquivo que não vai existir.
CREATE OR REPLACE FUNCTION public._focos_serie_satelites(p_ano int) RETURNS TABLE (produto text, de date, ate date) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT x.p, x.i, x.f FROM (VALUES
    ('MODIS_SP', make_date(p_ano, 7, 1), least(make_date(p_ano, 11, 4), focos_modis_fim())),
    ('VIIRS_SNPP_SP', make_date(p_ano, 7, 1), least(make_date(p_ano, 11, 4), focos_viirs_troca() - 1)),
    ('VIIRS_NOAA20_SP', greatest(make_date(p_ano, 7, 1), focos_viirs_troca()), make_date(p_ano, 11, 4))) x(p, i, f) WHERE x.i <= x.f
$$;

REVOKE ALL ON FUNCTION public.focos_modis_fim(), public._focos_serie_satelites(int), public.focos_resumo_ano_atualizar(), public.focos_mun_atualizar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.focos_modis_fim() TO authenticated;
GRANT EXECUTE ON FUNCTION public.focos_modis_fim(), public._focos_serie_satelites(int), public.focos_resumo_ano_atualizar(), public.focos_mun_atualizar() TO service_role;
