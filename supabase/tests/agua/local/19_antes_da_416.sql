-- Série inventada como o banco estava antes da 416: "primeira" juntava março e setembro do mesmo ano.
UPDATE agua_pontos_coleta SET rio = 'Rio X', codigo_ana = '1', municipio = 'M', geom = 'P -67 -9';
INSERT INTO agua_campanhas (ano, ordem) SELECT a, o::ordem_campanha_agua FROM generate_series(2016, 2026) a, unnest(ARRAY['primeira','segunda']) o WHERE a > 2016 OR o = 'primeira' ON CONFLICT DO NOTHING;
-- cheia (março) com turbidez perto de 200, seca (setembro) perto de 50; ponto A em todas, ponto B em cinco de cada
INSERT INTO agua_coletas (ponto_id, campanha_id, data_coleta, turbidez, ph, dbo, od, status, linha_origem_planilha, codigo_amostra)
  SELECT ('00000000-0000-0000-0001-00000000000' || p)::uuid, c.id, make_date(x.ano, CASE WHEN x.seca THEN 9 ELSE 3 END, 10),
         CASE WHEN x.seca THEN 50 ELSE 200 END + x.i, 7, 2, 6, 'completo', x.linha + p - 1, 'S-' || x.linha || '-' || p
  FROM (SELECT ano, linha, seca, row_number() OVER (PARTITION BY seca ORDER BY linha) AS i FROM (VALUES (2017,31,false),(2018,49,false),(2019,90,false),
      (2020,147,false),(2021,179,false),(2022,237,false),(2023,286,false),(2024,340,false),(2025,379,false),(2026,437,false),
      (2016,2,true),(2017,47,true),(2018,61,true),(2019,119,true),(2021,207,true),(2022,260,true),(2023,314,true),(2024,366,true),(2025,407,true)) v(ano, linha, seca)) x
  CROSS JOIN generate_series(1, 2) p JOIN agua_campanhas c ON c.ano = x.ano AND c.ordem = 'primeira'
  WHERE p = 1 OR x.i <= 5;
-- coleta antiga 'completo' só com medidas de campo, isenta da regra da 310 (o que travou o primeiro ensaio em produção)
UPDATE agua_coletas SET dbo = NULL WHERE linha_origem_planilha = 47;
ALTER TABLE agua_coletas ADD CONSTRAINT ck_agua_completo_exige_dado_lab CHECK (status <> 'completo' OR dbo IS NOT NULL OR fosforo_total IS NOT NULL) NOT VALID;
