-- 474_mapa_linha_do_tempo.sql (29/12/2026)
-- Linha do Tempo do Mapa das UCs: duas leituras. Nenhuma tabela muda.
--
-- 1) O mapa de cada ano desenhava só os primeiros 1.000 focos (limite da API) e não dizia: 2024 tem 47.805. Agora vêm todos,
--    somados em quadrículas de cerca de 5 km, no lugar médio dos focos de cada uma.
-- 2) A régua por dia ganha os números de cada dia do período numa consulta só. NULL = o Sigabio não tem dado daquele dia (nunca zero).

CREATE OR REPLACE FUNCTION public.mapa_focos_ano(p_ano int) RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT jsonb_build_object('total', coalesce(sum(n), 0), 'quadras', coalesce(jsonb_agg(jsonb_build_array(lat, lon, n) ORDER BY n DESC), '[]'::jsonb))
    FROM (SELECT round(avg(v.lat)::numeric, 4) AS lat, round(avg(v.lon)::numeric, 4) AS lon, count(*) AS n
            FROM vw_focos_linha_tempo v WHERE v.ano = p_ano GROUP BY floor(v.lat / 0.05), floor(v.lon / 0.05)) q
$$;

-- [[dia, focos, alertas do DETER, hectares], …], dias do Acre, em ordem.
-- Focos com um VIIRS por vez, como em vw_focos_linha_tempo: mudou uma, muda a outra. Onde há dado:
--   focos   o ano inteiro desde 2026 (coleta diária, recarregada na migration 471); antes, só a temporada de fogo da série
--   DETER   desde 08/2024 (antes a base tem falhas) até a última imagem que o INPE publicou
CREATE OR REPLACE FUNCTION public.mapa_tempo_dias(p_de date, p_ate date) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE v_deter date; v_serie int;
BEGIN
  IF p_de IS NULL OR p_ate IS NULL OR p_ate < p_de OR p_ate - p_de > 366 THEN RAISE EXCEPTION 'mapa: escolha um período de até um ano.'; END IF;
  SELECT max(data_referencia) INTO v_deter FROM alertas_ambientais WHERE fonte = 'DETER' AND ativo;
  SELECT max(ano) INTO v_serie FROM focos_calor_ac;
  RETURN (
    WITH dias AS (SELECT d::date AS d FROM generate_series(p_de::timestamp, p_ate::timestamp, interval '1 day') d),
    diario AS (
      SELECT (f.data_hora AT TIME ZONE 'America/Rio_Branco')::date AS d, count(*) AS n FROM focos_calor f
       WHERE f.fonte = 'FIRMS' AND f.data_hora >= greatest(p_de, date '2026-01-01')::timestamp AT TIME ZONE 'America/Rio_Branco' AND f.data_hora < (p_ate + 1)::timestamp AT TIME ZONE 'America/Rio_Branco'
         AND f.satelite IN ('Terra', 'Aqua', CASE WHEN f.data_hora < focos_viirs_troca()::timestamp AT TIME ZONE 'UTC' THEN 'N' ELSE 'N20' END)
       GROUP BY 1),
    serie AS (SELECT h.acq_date AS d, count(*) AS n FROM focos_calor_ac h WHERE h.dentro_acre AND h.acq_date BETWEEN p_de AND least(p_ate, date '2025-12-31') GROUP BY 1),
    deter AS (SELECT a.data_referencia AS d, count(*) AS n, sum(a.area_ha) AS ha FROM alertas_ambientais a
               WHERE a.fonte = 'DETER' AND a.tipo = 'desmatamento' AND a.ativo AND a.data_referencia BETWEEN p_de AND p_ate GROUP BY 1)
    SELECT coalesce(jsonb_agg(jsonb_build_array(x.d,
             CASE WHEN x.d >= date '2026-01-01' THEN coalesce(i.n, 0)
                  WHEN extract(year FROM x.d) BETWEEN 2001 AND v_serie AND to_char(x.d, 'MM-DD') BETWEEN '07-01' AND '11-04' THEN coalesce(s.n, 0) END,
             CASE WHEN x.d BETWEEN date '2024-08-01' AND v_deter THEN coalesce(t.n, 0) END,
             CASE WHEN x.d BETWEEN date '2024-08-01' AND v_deter THEN round(coalesce(t.ha, 0), 1) END) ORDER BY x.d), '[]'::jsonb)
      FROM dias x LEFT JOIN diario i ON i.d = x.d LEFT JOIN serie s ON s.d = x.d LEFT JOIN deter t ON t.d = x.d);
END $$;

REVOKE ALL ON FUNCTION public.mapa_focos_ano(int), public.mapa_tempo_dias(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mapa_focos_ano(int), public.mapa_tempo_dias(date, date) TO authenticated;
