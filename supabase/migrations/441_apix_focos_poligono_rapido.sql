-- 441 — Focos dentro de um polígono, para o DIMA: resposta em centésimos de segundo (28/12/2026, com o "sim" do dono).
--
-- A função lia vw_focos_linha_tempo, que não tem geometria: com o banco frio levava 6 a 12 s e passava do limite de 8 s da API
-- (10 de 15 pedidos do DIMA terminaram em erro, de 28/11 a 10/12). Passa a usar focos_linha_tempo_em, que usa o índice
-- espacial e já é a definição do relatório CAR na UC e da análise de área. Conferido antes em 25 imóveis: respostas iguais.
-- Única diferença: foco exatamente em cima da linha do polígono agora conta, como no resto do sistema.
CREATE OR REPLACE FUNCTION public.fn_apix_focos_poligono(p_geojson text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE g geometry;
BEGIN
  g := ST_SetSRID(ST_GeomFromGeoJSON(p_geojson), 4326);
  IF ST_Area(g::geography) > 2e9 THEN RAISE EXCEPTION 'APIX_POLIGONO_GRANDE'; END IF;  -- 200 mil ha
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('ano', ano, 'focos', n) ORDER BY ano), '[]')
            FROM (SELECT f.ano, count(*) n FROM focos_linha_tempo_em(g) f GROUP BY f.ano) s);
END $$;
