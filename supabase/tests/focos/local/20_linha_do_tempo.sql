-- Migration 474: leituras da Linha do Tempo do mapa. Usa o confere() de 10_focos.sql. Dado inventado.
DELETE FROM focos_calor; DELETE FROM focos_calor_ac;
CREATE TABLE alertas_ambientais (fonte text, tipo text, ativo boolean DEFAULT true, data_referencia date, area_ha numeric);
INSERT INTO alertas_ambientais (fonte, tipo, ativo, data_referencia, area_ha) VALUES
  ('DETER', 'desmatamento', true, '2026-12-10', 10.04), ('DETER', 'desmatamento', true, '2026-12-10', 5), ('DETER', 'degradacao', true, '2026-12-11', 99),
  ('DETER', 'desmatamento', false, '2026-12-10', 700), ('FIRMS', 'desmatamento', true, '2026-12-14', 1), ('DETER', 'desmatamento', true, '2024-07-31', 3);
-- 3 focos numa quadrícula e 1 em outra; um fora do Acre e um de outro ano
INSERT INTO focos_calor_ac (lat, lon, acq_date, ano, source, dentro_acre) VALUES
  (-9.51, -68.01, '2025-09-01', 2025, 'VIIRS_SNPP', true), (-9.52, -68.02, '2025-09-02', 2025, 'VIIRS_SNPP', true), (-9.53, -68.03, '2025-09-02', 2025, 'MODIS', true),
  (-8.10, -70.00, '2025-09-02', 2025, 'MODIS', true), (-9.52, -68.02, '2025-09-02', 2025, 'MODIS', false), (-9.52, -68.02, '2024-09-02', 2024, 'MODIS', true);
INSERT INTO focos_calor (lat, lon, data_hora, satelite, fonte) VALUES
  (-9.1, -68, '2026-12-11T04:30Z', 'N20', 'FIRMS'),      -- 23h30 do dia 10 no Acre
  (-9.1, -68, '2026-12-11T18:00Z', 'N20', 'FIRMS'), (-9.1, -68, '2026-12-11T18:00Z', 'N', 'FIRMS'), (-9.1, -68, '2026-12-11T18:10Z', 'Aqua', 'FIRMS'), (-9.1, -68, '2026-12-11T18:00Z', 'N20', 'BDQUEIMADAS'),
  (-9.1, -68, '2026-10-01T18:00Z', 'N', 'FIRMS'), (-9.1, -68, '2026-10-01T18:00Z', 'N20', 'FIRMS');
DO $$
DECLARE j jsonb;
BEGIN
  j := mapa_focos_ano(2025);
  PERFORM confere('ano: o total é o de todos os focos do Acre', j->>'total', '4');
  PERFORM confere('ano: quadrículas com a contagem, a maior primeiro, no lugar médio', j->'quadras', '[[-9.5200, -68.0200, 3], [-8.1000, -70.0000, 1]]'::jsonb);
  PERFORM confere('ano sem foco: total zero e lista vazia', mapa_focos_ano(1999), '{"total": 0, "quadras": []}'::jsonb);
  PERFORM confere('dias: focos no dia do Acre e um VIIRS só; alertas e hectares do DETER; depois da última imagem do DETER, sem dado',
    mapa_tempo_dias('2026-12-09', '2026-12-12'), '[["2026-12-09", 0, 0, 0], ["2026-12-10", 1, 2, 15.0], ["2026-12-11", 2, 0, 0], ["2026-12-12", 0, null, null]]'::jsonb);
  PERFORM confere('dias: antes da troca, o VIIRS é o do Suomi NPP', mapa_tempo_dias('2026-10-01', '2026-10-01')->0->>1, '1');
  PERFORM confere('dias: ano antigo vem da série, e fora da temporada não há dado', mapa_tempo_dias('2025-06-30', '2025-07-01'), '[["2025-06-30", null, 0, 0], ["2025-07-01", 0, 0, 0]]'::jsonb);
  PERFORM confere('dias: a série conta só dentro do Acre', mapa_tempo_dias('2025-09-02', '2025-09-02')->0->>1, '3');
  PERFORM confere('dias: antes de 08/2024 o DETER não tem dado', mapa_tempo_dias('2024-07-31', '2024-08-01'), '[["2024-07-31", 0, null, null], ["2024-08-01", 0, 0, 0]]'::jsonb);
  BEGIN PERFORM mapa_tempo_dias('2025-01-01', '2026-12-01'); RAISE EXCEPTION 'aceitou'; EXCEPTION WHEN raise_exception THEN PERFORM confere('dias: mais de um ano é recusado', sqlerrm, 'mapa: escolha um período de até um ano.'); END;
  PERFORM confere('visitante sem conta não executa', has_function_privilege('anon', 'mapa_focos_ano(int)', 'EXECUTE') OR has_function_privilege('anon', 'mapa_tempo_dias(date,date)', 'EXECUTE'), false);
  PERFORM confere('quem entrou executa', has_function_privilege('authenticated', 'mapa_focos_ano(int)', 'EXECUTE') AND has_function_privilege('authenticated', 'mapa_tempo_dias(date,date)', 'EXECUTE'), true);
  RAISE NOTICE 'TUDO CERTO (477)';
END $$;
