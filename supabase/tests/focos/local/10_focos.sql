-- Migrations 471, 475 e 476. Cada "ok" é uma conferência; a primeira que falha para tudo.
CREATE FUNCTION confere(nome text, tem anyelement, quer anyelement) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF tem IS DISTINCT FROM quer THEN RAISE EXCEPTION 'FALHOU: % (deu %, esperado %)', nome, tem, quer; END IF; RAISE NOTICE 'ok  %', nome; END $$;
CREATE FUNCTION foco(l float8, q text, s text DEFAULT 'N20') RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('lat', l, 'lon', -68, 'data_hora', q, 'satelite', s, 'frp', 1.5, 'confianca', 'n') $$;

-- 1. Gravar: não perde a tarde, não troca o id, só mexe no satélite e no período pedidos
DO $$
DECLARE i1 bigint; i2 bigint; n int;
BEGIN
  n := focos_firms_gravar('{N20}', '2027-08-01Z', '2027-08-02Z', jsonb_build_array(foco(-9.1, '2027-08-01T06:00Z'), foco(-9.2, '2027-08-01T18:00Z'), foco(-9.2, '2027-08-01T18:00Z')));
  PERFORM confere('grava os focos do dia, sem repetir', n, 2);
  SELECT id INTO i1 FROM focos_calor WHERE lat = -9.2;
  PERFORM focos_firms_gravar('{N}', '2027-08-01Z', '2027-08-02Z', jsonb_build_array(foco(-9.9, '2027-08-01T18:00Z', 'N')));
  -- Três dias depois a janela já não inclui 1º/8: a tarde dele continua lá
  PERFORM focos_firms_gravar('{N20}', '2027-08-02Z', '2027-08-05Z', jsonb_build_array(foco(-9.3, '2027-08-04T18:00Z')));
  PERFORM confere('a tarde do dia que saiu da janela continua guardada', (SELECT count(*) FROM focos_calor WHERE data_hora = '2027-08-01T18:00Z' AND satelite = 'N20'), 1::bigint);
  n := focos_firms_gravar('{N20}', '2027-08-01Z', '2027-08-02Z', jsonb_build_array(foco(-9.2, '2027-08-01T18:00Z'), foco(-9.4, '2027-08-01T18:30Z')));
  SELECT id INTO i2 FROM focos_calor WHERE lat = -9.2;
  PERFORM confere('repetir grava só o que é novo', n, 1);
  PERFORM confere('o foco que continua mantém o id', i2, i1);
  PERFORM confere('o que a NASA não confirma mais sai', (SELECT count(*) FROM focos_calor WHERE lat = -9.1), 0::bigint);
  PERFORM confere('outro satélite não é tocado', (SELECT count(*) FROM focos_calor WHERE satelite = 'N'), 1::bigint);
  PERFORM focos_firms_gravar('{N20}', '2027-08-01Z', '2027-08-02Z', jsonb_build_array(foco(-9.2, '2027-08-01T18:00Z'), foco(-9.5, '2027-08-03T18:00Z'), foco(-9.6, '2027-08-01T10:00Z', 'N')));
  PERFORM confere('linha fora do período ou de outro satélite não entra', (SELECT count(*) FROM focos_calor WHERE lat IN (-9.5, -9.6)), 0::bigint);
  BEGIN PERFORM focos_firms_gravar('{N20}', '2027-08-01Z', '2027-08-02Z', NULL); RAISE EXCEPTION 'aceitou'; EXCEPTION WHEN raise_exception THEN PERFORM confere('sem resposta boa não apaga nada', sqlerrm, 'focos: período, satélite ou lista inválidos'); END;
  INSERT INTO focos_calor (lat, lon, data_hora, satelite, fonte) VALUES (-9.2, -68, '2027-08-01T18:00Z', 'N20', 'BDQUEIMADAS');
  PERFORM focos_firms_gravar('{N20}', '2027-08-01Z', '2027-08-02Z', '[]');
  PERFORM confere('dia sem foco esvazia só o FIRMS', (SELECT string_agg(fonte || satelite, ',' ORDER BY fonte) FROM focos_calor WHERE data_hora = '2027-08-01T18:00Z'), 'BDQUEIMADASN20,FIRMSN');
  DELETE FROM focos_calor;
END $$;

-- 2. Recarga: definitivo onde existe, diário no resto, aposentado até o último dia; fora do Acre e o que não é fogo não entram
INSERT INTO firms_falso VALUES
  ('VIIRS_SNPP_SP', 'N', -9.1, -68, '2026-09-30', '1713', '0'), ('VIIRS_SNPP_NRT', 'N', -9.2, -68, '2026-10-01', '512', '0'),
  ('VIIRS_NOAA20_SP', 'N20', -9.3, -68, '2026-09-30', '1800', '0'), ('VIIRS_NOAA20_NRT', 'N20', -8.3, -68, '2026-11-03', '1800', '0'),
  ('MODIS_SP', 'Terra', -9.4, -68, '2026-10-02', '100', '0'), ('MODIS_SP', 'Aqua', -9.5, -68, '2026-10-02', '1800', '2'), ('MODIS_SP', 'Aqua', -9.6, -75, '2026-10-02', '1800', '0');
DO $$
DECLARE r record; k int := 0;
BEGIN
  PERFORM focos_recarga_pedir('2026-09-28', '2026-11-04');
  PERFORM confere('nada é pedido do Suomi NPP depois do fim dele', (SELECT max(inicio + dias - 1) FROM focos_recarga_pedidos WHERE produto = 'VIIRS_SNPP'), '2026-11-02'::date);
  PERFORM confere('janela não mistura definitivo e diário', (SELECT count(*) FROM focos_recarga_pedidos p JOIN focos_satelites s USING (produto) WHERE definitivo AND inicio + dias - 1 > s.definitivo_ate), 0::bigint);
  PERFORM confere('o MODIS, que são dois satélites, é pedido uma vez por dia', (SELECT sum(dias) FROM focos_recarga_pedidos WHERE produto = 'MODIS'), 38::bigint);
  PERFORM confere('todo dia do NOAA-20 é pedido uma vez', (SELECT sum(dias) FROM focos_recarga_pedidos WHERE produto = 'VIIRS_NOAA20'), 38::bigint);
  LOOP SELECT * INTO r FROM focos_recarga_ler(6); k := k + 1; EXIT WHEN r.faltam = 0 OR k > 20; END LOOP;
  PERFORM confere('lê até acabar', r.faltam, 0);
  PERFORM confere('entram só fogo e Acre', (SELECT string_agg(satelite || lat, ' ' ORDER BY data_hora, lat) FROM focos_calor), 'N-9.1 N20-9.3 N-9.2 Terra-9.4 N20-8.3');
  PERFORM confere('hora de três algarismos', (SELECT data_hora FROM focos_calor WHERE lat = -9.2), '2026-10-01T05:12Z'::timestamptz);
  UPDATE firms_modo SET fora = true;
  PERFORM focos_recarga_pedir('2026-10-01', '2026-10-02');
  SELECT * INTO r FROM focos_recarga_ler(6);
  PERFORM confere('erro da NASA (que vem com 200) pede de novo', r.reenviados, 3);
  PERFORM confere('erro da NASA não apaga nada', (SELECT count(*) FROM focos_calor), 5::bigint);
  UPDATE firms_modo SET fora = false; DELETE FROM focos_recarga_pedidos;
END $$;

-- 3. Linha do tempo: um VIIRS por vez, com a troca em 02/11/2026
INSERT INTO focos_calor (lat, lon, data_hora, satelite, fonte) VALUES (-9.7, -68, '2026-11-01T18:00Z', 'N', 'FIRMS'), (-9.7, -68, '2026-11-01T18:00Z', 'N20', 'FIRMS'), (-9.8, -68, '2027-09-01T18:00Z', 'N20', 'FIRMS'),
  (-9.8, -68, '2027-12-01T18:00Z', 'N20', 'FIRMS'), (-9.8, -68, '2027-09-01T18:00Z', 'NOAA-20', 'BDQUEIMADAS');
SELECT confere('2026: Suomi NPP até 1º/11, NOAA-20 depois, nunca os dois', (SELECT string_agg(source || ' ' || acq_date, ', ' ORDER BY acq_date, source) FROM vw_focos_linha_tempo WHERE ano = 2026),
  'VIIRS_SNPP 2026-09-30, MODIS 2026-10-01, VIIRS_SNPP 2026-10-01, VIIRS_SNPP 2026-11-01, VIIRS_NOAA20 2026-11-03');
SELECT confere('2027 conta o NOAA-20, só na temporada e sem o INPE', (SELECT count(*) FROM vw_focos_linha_tempo WHERE ano = 2027), 1::bigint);
SELECT confere('a conta por área é a mesma da visão', (SELECT string_agg(ano || ':' || n, ' ' ORDER BY ano) FROM (SELECT ano, count(*) n FROM focos_linha_tempo_em('x') GROUP BY 1) a), (SELECT string_agg(ano || ':' || n, ' ' ORDER BY ano) FROM (SELECT ano, count(*) n FROM vw_focos_linha_tempo GROUP BY 1) b));

-- 4. Boletim: todos os satélites do FIRMS, no dia do Acre
SELECT confere('boletim: ano, mês e município', rh_boletim_focos('2026-11-03')::text, '{"desde": "2026-01-01", "municipios": [{"ano": 6, "mes": 2, "municipio": "Município Um"}, {"ano": 1, "mes": 1, "municipio": "Município Dois"}]}');
INSERT INTO focos_calor (lat, lon, data_hora, satelite, fonte) VALUES (-9.9, -68, '2026-11-03T04:30Z', 'N20', 'FIRMS'), (-9.9, -68, '2026-11-03T05:30Z', 'N20', 'FIRMS');
SELECT confere('boletim: foco das 23h30 do dia 2 conta no dia 2; o da madrugada do dia 3, não', (SELECT sum((m->>'mes')::int) FROM jsonb_array_elements(rh_boletim_focos('2026-11-02')->'municipios') m), 3::bigint);

-- 5. Série: 2026 entra com os três satélites, cada um no período dele; 2027 sem o Suomi NPP
INSERT INTO firms_falso VALUES ('VIIRS_NOAA20_SP', 'N20', -9.3, -68, '2026-11-04', '1800', '0');
INSERT INTO focos_serie_pedidos (request_id, tipo) VALUES (900001, 'disponibilidade');
INSERT INTO net._http_response VALUES (900001, 200, E'data_id,min_date,max_date\nMODIS_SP,2000-11-01,2026-11-30\nVIIRS_NOAA20_SP,2018-04-01,2026-11-03\nVIIRS_SNPP_SP,2012-01-20,2026-11-02');
SELECT confere('falta um dia do NOAA-20: não pede', focos_serie_solicitar(2026), 0);
UPDATE net._http_response SET content = replace(content, '2026-11-03', '2026-11-30') WHERE id = 900001;
SELECT confere('2026 completo: 27 janelas do MODIS, 27 do Suomi NPP, 1 do NOAA-20', focos_serie_solicitar(2026), 55);
SELECT confere('cada satélite só no período dele', (SELECT string_agg(produto || ' ' || de || ' ' || ate, ', ' ORDER BY produto) FROM (SELECT produto, min(inicio) de, max(inicio + dias - 1) ate FROM focos_serie_pedidos WHERE ano = 2026 GROUP BY 1) x),
  'MODIS_SP 2026-07-01 2026-11-04, VIIRS_NOAA20_SP 2026-11-02 2026-11-04, VIIRS_SNPP_SP 2026-07-01 2026-11-01');
SELECT confere('todas as janelas lidas', (SELECT janelas_ok FROM focos_serie_coletar()), 55);
SELECT confere('a série guarda o nome do satélite', (SELECT string_agg(DISTINCT source, ',' ORDER BY source) FROM focos_calor_ac WHERE ano = 2026), 'MODIS,VIIRS_NOAA20,VIIRS_SNPP');
UPDATE net._http_response SET content = replace(content, '2026-11-30', '2027-11-30') WHERE id = 900001;
SELECT confere('2027 só com MODIS e NOAA-20', focos_serie_solicitar(2027), 54);
SELECT confere('2025 segue com o Suomi NPP inteiro', (SELECT string_agg(produto || ' ' || ate, ', ' ORDER BY produto) FROM _focos_serie_satelites(2025)), 'MODIS_SP 2025-11-04, VIIRS_SNPP_SP 2025-11-04');

-- O MODIS acaba no meio da temporada de 2027: a série pede o que existe e o ano entra; 2028 já não espera por ele
SELECT confere('MODIS em uso: sem data de fim', focos_modis_fim(), NULL::date);
UPDATE focos_satelites SET encerrado_em = '2027-09-15' WHERE codigo = 'Aqua';
SELECT confere('o fim é o do último satélite do MODIS, não o do Terra', focos_modis_fim(), '2027-09-15'::date);
SELECT confere('2027: MODIS até o fim dele', (SELECT string_agg(produto || ' ' || de || ' ' || ate, ', ' ORDER BY produto) FROM _focos_serie_satelites(2027)), 'MODIS_SP 2027-07-01 2027-09-15, VIIRS_NOAA20_SP 2027-07-01 2027-11-04');
SELECT confere('2028: só o VIIRS', (SELECT string_agg(produto, ', ') FROM _focos_serie_satelites(2028)), 'VIIRS_NOAA20_SP');
SELECT confere('ano publicado não muda', (SELECT string_agg(produto || ' ' || ate, ', ' ORDER BY produto) FROM _focos_serie_satelites(2025)), 'MODIS_SP 2025-11-04, VIIRS_SNPP_SP 2025-11-04');
DELETE FROM focos_serie_pedidos WHERE tipo = 'janela';
UPDATE net._http_response SET content = E'data_id,min_date,max_date\nMODIS_SP,2000-11-01,2027-09-15\nVIIRS_NOAA20_SP,2018-04-01,2027-11-30' WHERE id = 900001;
SELECT confere('2027 entra sem esperar o MODIS: 17 janelas dele (7 em julho, 7 em agosto, 3 até 15/09) e 27 do NOAA-20', focos_serie_solicitar(2027), 44);
DELETE FROM focos_serie_pedidos WHERE tipo = 'janela';
UPDATE focos_satelites SET encerrado_em = NULL WHERE codigo = 'Aqua';

-- Só VIIRS: contado à parte, sem mexer no total
SELECT focos_resumo_ano_atualizar(), focos_mun_atualizar();
SELECT confere('o total de cada ano é o da visão', (SELECT string_agg(ano || ':' || n, ' ' ORDER BY ano) FROM (SELECT ano, sum(focos) n FROM focos_uc_mes GROUP BY 1) a), (SELECT string_agg(ano || ':' || n, ' ' ORDER BY ano) FROM (SELECT ano, count(*) n FROM vw_focos_linha_tempo GROUP BY 1) b));
SELECT confere('viirs = total menos MODIS, por UC', (SELECT sum(focos - viirs) FROM focos_uc_mes), (SELECT count(*) FROM vw_focos_linha_tempo WHERE source = 'MODIS'));
SELECT confere('e por município', (SELECT sum(focos - viirs) FROM focos_mun_mes), (SELECT count(*) FROM vw_focos_linha_tempo WHERE source = 'MODIS'));
SELECT confere('os dois VIIRS entram na conta', (SELECT sum(viirs) FROM focos_uc_mes WHERE ano = 2026) > 0 AND (SELECT count(DISTINCT source) FROM vw_focos_linha_tempo WHERE ano = 2026 AND source LIKE 'VIIRS%') = 2, true);

-- 6. Aviso: uma vez por parada, só ao Super Admin, e o aposentado não conta
INSERT INTO usuarios (perfil, ativo) VALUES ('super_admin', true), ('super_admin', false), ('gestor', true);
UPDATE focos_satelites SET ultimo_dia = current_date, coletado_em = now() WHERE encerrado_em IS NULL;
SELECT confere('tudo em dia: nenhum aviso', focos_satelites_registrar(jsonb_build_array(jsonb_build_object('produto', 'VIIRS_NOAA20', 'ultimo_dia', current_date, 'coletou', true))), 0);
UPDATE focos_satelites SET ultimo_dia = current_date - 4 WHERE codigo = 'N20';
SELECT confere('NASA sem dia novo há 4 dias: avisa', focos_satelites_registrar('[]'), 1);
SELECT confere('só o Super Admin ativo recebe', (SELECT count(*) FROM notificacoes WHERE meta->>'subtipo' = 'focos_satelite'), 1::bigint);
SELECT confere('não repete no dia seguinte', focos_satelites_registrar('[]'), 0);
SELECT confere('voltou: fica pronto para avisar de novo', focos_satelites_registrar(jsonb_build_array(jsonb_build_object('produto', 'VIIRS_NOAA20', 'ultimo_dia', current_date, 'coletou', true))), 0);
UPDATE focos_satelites SET coletado_em = now() - interval '4 days' WHERE codigo = 'Aqua';
SELECT confere('nossa coleta falhando há 4 dias também avisa', focos_satelites_registrar(jsonb_build_array(jsonb_build_object('produto', 'MODIS', 'ultimo_dia', current_date, 'coletou', false, 'erro', 'HTTP 500'))), 1);
SELECT confere('a coleta anterior, por produto, não mexe no Terra encerrado', (SELECT ultimo_dia || coalesce(erro, '') FROM focos_satelites WHERE codigo = 'Terra'), '2026-12-01');
SELECT set_config('t.super', 'sim', false);
SELECT confere('a tela mostra cada um', (SELECT string_agg(nome || ' ' || parado || coalesce(' ' || encerrado_em, '') || coalesce(' ' || erro, ''), ' | ') FROM focos_satelites_situacao()), 'Aqua true HTTP 500 | NOAA-20 false | Suomi NPP false 2026-11-02 | Terra false 2026-12-01');
SELECT set_config('t.super', '', false);
DO $$ BEGIN PERFORM * FROM focos_satelites_situacao(); RAISE EXCEPTION 'aceitou'; EXCEPTION WHEN insufficient_privilege THEN PERFORM confere('outra pessoa não vê', true, true); END $$;

-- Terra e Aqua: cada um por si. Com os dois em uso, para um só, e a data que a NASA publica é do produto (continua em dia)
DO $$
DECLARE hoje jsonb := jsonb_build_array(jsonb_build_object('codigo', 'N20', 'produto', 'VIIRS_NOAA20', 'ultimo_dia', current_date, 'coletou', true),
    jsonb_build_object('codigo', 'Terra', 'produto', 'MODIS', 'coletou', true), jsonb_build_object('codigo', 'Aqua', 'produto', 'MODIS', 'ultimo_dia', current_date, 'coletou', true),
    jsonb_build_object('produto', 'MODIS', 'definitivo_ate', '2026-11-30'), jsonb_build_object('produto', 'VIIRS_SNPP', 'definitivo_ate', '2026-11-02'), jsonb_build_object('produto', 'LANDSAT', 'definitivo_ate', '2026-11-02'));
BEGIN
  DELETE FROM notificacoes;
  PERFORM confere('Terra encerrado e Aqua em dia: nenhum aviso', focos_satelites_registrar(hoje), 0);
  PERFORM confere('o definitivo anda também para o aposentado', (SELECT string_agg(codigo || ' ' || definitivo_ate, ', ' ORDER BY codigo) FROM focos_satelites), 'Aqua 2026-11-30, N 2026-11-02, N20 2026-09-30, Terra 2026-11-30');
  UPDATE focos_satelites SET encerrado_em = NULL, ultimo_dia = current_date - 4 WHERE codigo = 'Terra';
  PERFORM confere('só um dos dois para: avisa', focos_satelites_registrar(hoje), 1);
  PERFORM confere('e diz qual', (SELECT string_agg(titulo || ' ' || (meta->>'satelite'), ',') FROM notificacoes), 'Satélite sem focos de calor: Terra Terra');
  PERFORM confere('o outro segue em dia', (SELECT _focos_satelite_parado(s) FROM focos_satelites s WHERE codigo = 'Aqua'), false);
  PERFORM confere('uma vez só', focos_satelites_registrar(hoje), 0);
  UPDATE focos_satelites SET encerrado_em = '2026-12-01', ultimo_dia = '2026-12-01', avisado_em = NULL WHERE codigo = 'Terra';
END $$;

-- 7. Permissões
SELECT confere('visitante não executa nada', (SELECT string_agg(proname, ',') FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname ~ '^_?(focos|rh_boletim_focos)' AND proname <> '_focos_firms_chave' AND has_function_privilege('anon', oid, 'EXECUTE')), NULL::text);
SELECT confere('quem entra só lê', (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname ~ '^_?(focos|rh_boletim_focos)' AND proname <> '_focos_firms_chave' AND has_function_privilege('authenticated', oid, 'EXECUTE')),
  'focos_linha_tempo_em,focos_modis_fim,focos_satelites_situacao,focos_viirs_troca,rh_boletim_focos');
SELECT confere('tabelas novas fechadas', (SELECT string_agg(t, ',') FROM unnest(ARRAY['focos_satelites', 'focos_recarga_pedidos', 'focos_calor_copia_471']) t WHERE has_table_privilege('authenticated', t, 'SELECT') OR has_table_privilege('anon', t, 'SELECT') OR NOT (SELECT relrowsecurity FROM pg_class WHERE relname = t)), NULL::text);
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
