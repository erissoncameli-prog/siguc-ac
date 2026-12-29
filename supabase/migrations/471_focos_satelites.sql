-- 471_focos_satelites.sql (29/12/2026)
-- Focos de calor: coleta diária que não perde mais a tarde, NOAA-20 no lugar do Suomi NPP e aviso quando um satélite para.
--
-- 1) A coleta (Edge Function ingest-focos) apagava "as últimas 72 horas" e punha de volta só três DIAS: a tarde do dia mais antigo
--    saía e não voltava. Medido: nenhum foco diurno com mais de 3 dias no banco; na temporada de 2026 o Suomi NPP viu 16.590
--    focos no Acre e havia 1.188 guardados. Agora quem grava é focos_firms_gravar(): só tira o que a NASA não confirma mais no
--    MESMO período, e o foco que continua mantém o id (o aviso dos projetos do mapa se guia por ele).
-- 2) A NOAA aposentou o Suomi NPP: último dia publicado, 02/11/2026. Decisão do dono: o VIIRS da série passa a ser o do NOAA-20 a
--    partir dessa data; os anos publicados não mudam. Focos no Acre, NOAA-20 × Suomi NPP: 37.675 × 37.589 (temporada de 2024),
--    12.173 × 12.254 (2025), 15.700 × 16.468 (jul a out/2026).
-- 3) A série histórica esperava o arquivo definitivo do Suomi NPP até 4/nov: 2026 nunca entraria, nem os anos seguintes.
-- 4) Satélite que para é avisado no sino do Super Admin e aparece em Saúde do Sistema. A NASA responde 200 com a lista vazia
--    quando o satélite não existe mais, por isso ninguém viu.

-- ── Satélites que a coleta usa ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.focos_satelites (
  produto        text PRIMARY KEY,   -- nome no FIRMS, sem o final _NRT (diário) ou _SP (definitivo)
  nome           text NOT NULL,
  encerrado_em   date,               -- aposentado: último dia que a NASA publicou
  nota           text,
  ultimo_dia     date,               -- até que dia a NASA publicou o diário
  definitivo_ate date,               -- até que dia existe o arquivo definitivo
  coletado_em    timestamptz,        -- última coleta que deu certo
  erro           text,               -- o que deu errado na última, se deu
  avisado_em     timestamptz         -- um aviso por parada
);
ALTER TABLE public.focos_satelites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.focos_satelites FROM PUBLIC, anon, authenticated;
INSERT INTO public.focos_satelites (produto, nome, encerrado_em, nota, ultimo_dia, definitivo_ate, coletado_em) VALUES
  ('VIIRS_NOAA20', 'NOAA-20', NULL, NULL, '2026-12-29', '2026-09-30', now()),
  ('MODIS', 'Terra e Aqua', NULL, NULL, '2026-12-29', '2026-10-31', now()),
  ('VIIRS_SNPP', 'Suomi NPP', '2026-11-02', 'Aposentado pela NOAA. O NOAA-20 entrou no lugar dele.', '2026-11-02', '2026-09-30', NULL)
ON CONFLICT (produto) DO NOTHING;

-- Dia em que o VIIRS da série passa do Suomi NPP para o NOAA-20. Sem argumento e IMMUTABLE: vira constante no plano da consulta.
CREATE OR REPLACE FUNCTION public.focos_viirs_troca() RETURNS date LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT date '2026-11-02' $$;

-- ── Gravar um período de um satélite ────────────────────────
-- p_linhas = tudo o que a NASA tem de p_satelites em [p_de, p_ate). Chamar só depois de uma resposta boa: lista vazia quer dizer
-- "nenhum foco", e apaga o que houver no período.
CREATE UNIQUE INDEX IF NOT EXISTS uq_focos_calor_firms ON public.focos_calor (satelite, data_hora, lat, lon) WHERE fonte = 'FIRMS';
CREATE OR REPLACE FUNCTION public.focos_firms_gravar(p_satelites text[], p_de timestamptz, p_ate timestamptz, p_linhas jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF p_linhas IS NULL OR jsonb_typeof(p_linhas) <> 'array' OR p_de IS NULL OR p_ate IS NULL OR p_ate <= p_de OR coalesce(cardinality(p_satelites), 0) = 0 THEN
    RAISE EXCEPTION 'focos: período, satélite ou lista inválidos';
  END IF;
  DELETE FROM focos_calor f
   WHERE f.fonte = 'FIRMS' AND f.satelite = ANY (p_satelites) AND f.data_hora >= p_de AND f.data_hora < p_ate
     AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(p_linhas) x(lat float8, lon float8, data_hora timestamptz, satelite text)
                      WHERE x.satelite = f.satelite AND x.data_hora = f.data_hora AND x.lat = f.lat AND x.lon = f.lon);
  INSERT INTO focos_calor (lat, lon, data_hora, satelite, fonte, frp, confianca)
  SELECT DISTINCT ON (x.satelite, x.data_hora, x.lat, x.lon) x.lat, x.lon, x.data_hora, x.satelite, 'FIRMS', x.frp, x.confianca
    FROM jsonb_to_recordset(p_linhas) x(lat float8, lon float8, data_hora timestamptz, satelite text, frp numeric, confianca text)
   WHERE x.satelite = ANY (p_satelites) AND x.data_hora >= p_de AND x.data_hora < p_ate
     AND NOT EXISTS (SELECT 1 FROM focos_calor f WHERE f.fonte = 'FIRMS' AND f.satelite = x.satelite AND f.data_hora = x.data_hora AND f.lat = x.lat AND f.lon = x.lon)
  ON CONFLICT (satelite, data_hora, lat, lon) WHERE fonte = 'FIRMS' DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- ── Buscar de novo um período antigo ────────────────────────
-- focos_recarga_pedir(de, ate) → esperar → focos_recarga_ler(6) até não sobrar pedido → focos_resumo_ano_atualizar() e
-- focos_mun_atualizar(). Janelas de 5 dias, como a série; o definitivo onde existe, o diário no resto.
CREATE TABLE IF NOT EXISTS public.focos_recarga_pedidos (
  request_id bigint PRIMARY KEY, produto text NOT NULL, inicio date NOT NULL, dias int NOT NULL, definitivo boolean NOT NULL,
  tentativas int NOT NULL DEFAULT 1, solicitado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.focos_recarga_pedidos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.focos_recarga_pedidos FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._focos_firms_pedir(p_produto text, p_inicio date, p_dias int, p_caixa text) RETURNS bigint
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT net.http_get('https://firms.modaps.eosdis.nasa.gov/api/area/csv/' || _focos_firms_chave() || '/' || p_produto || '/' || p_caixa
    || '/' || p_dias || '/' || to_char(p_inicio, 'YYYY-MM-DD'), timeout_milliseconds := 120000)
$$;

CREATE OR REPLACE FUNCTION public.focos_recarga_pedir(p_de date, p_ate date) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; d date; f date; def boolean; n int := 0;
BEGIN
  IF p_ate < p_de OR p_ate > current_date THEN RAISE EXCEPTION 'focos: período inválido'; END IF;
  FOR s IN SELECT * FROM focos_satelites ORDER BY produto LOOP
    d := p_de;
    WHILE d <= least(p_ate, coalesce(s.encerrado_em, p_ate)) LOOP
      def := d <= s.definitivo_ate;
      f := least(d + 4, p_ate, CASE WHEN def THEN s.definitivo_ate END, s.encerrado_em);
      INSERT INTO focos_recarga_pedidos (request_id, produto, inicio, dias, definitivo)
      VALUES (_focos_firms_pedir(s.produto || CASE WHEN def THEN '_SP' ELSE '_NRT' END, d, f - d + 1, '-74.05,-11.25,-66.55,-7.05'), s.produto, d, f - d + 1, def);
      n := n + 1; d := f + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.focos_recarga_ler(p_max int DEFAULT 6)
RETURNS TABLE (lidos int, gravados int, reenviados int, faltam int) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; cab text[]; v jsonb;
BEGIN
  lidos := 0; gravados := 0; reenviados := 0;
  FOR p IN SELECT q.*, r.status_code, r.content FROM focos_recarga_pedidos q JOIN net._http_response r ON r.id = q.request_id
            WHERE q.tentativas <= 5 ORDER BY q.inicio, q.produto LIMIT p_max LOOP
    IF p.status_code IS DISTINCT FROM 200 OR left(ltrim(coalesce(p.content, '')), 8) <> 'latitude' THEN
      UPDATE focos_recarga_pedidos SET tentativas = tentativas + 1, solicitado_em = now(),
             request_id = _focos_firms_pedir(p.produto || CASE WHEN p.definitivo THEN '_SP' ELSE '_NRT' END, p.inicio, p.dias, '-74.05,-11.25,-66.55,-7.05')
       WHERE request_id = p.request_id;
      reenviados := reenviados + 1; CONTINUE;
    END IF;
    cab := string_to_array(btrim(split_part(p.content, E'\n', 1), E' \r'), ',');
    SELECT coalesce(jsonb_agg(jsonb_build_object('lat', l.lat, 'lon', l.lon, 'satelite', l.sat, 'frp', l.frp, 'confianca', l.conf,
             'data_hora', l.dia || 'T' || left(l.hora, 2) || ':' || right(l.hora, 2) || ':00Z')), '[]') INTO v
      FROM (SELECT c[array_position(cab, 'latitude')]::float8 lat, c[array_position(cab, 'longitude')]::float8 lon, c[array_position(cab, 'satellite')] sat,
                   nullif(c[array_position(cab, 'frp')], '')::numeric frp, c[array_position(cab, 'confidence')] conf,
                   c[array_position(cab, 'acq_date')] dia, lpad(c[array_position(cab, 'acq_time')], 4, '0') hora,
                   coalesce(btrim(c[array_position(cab, 'type')], E' \r'), '0') tipo
              FROM (SELECT string_to_array(x, ',') c FROM regexp_split_to_table(p.content, E'\n') WITH ORDINALITY t(x, i) WHERE i > 1 AND btrim(x) <> '') q) l
     WHERE l.tipo = '0' AND geo_ponto_no_acre(l.lat, l.lon);   -- tipo 0 = fogo em vegetação, como na série
    gravados := gravados + focos_firms_gravar(CASE p.produto WHEN 'VIIRS_SNPP' THEN ARRAY['N'] WHEN 'VIIRS_NOAA20' THEN ARRAY['N20'] ELSE ARRAY['Terra', 'Aqua'] END,
      p.inicio::timestamp AT TIME ZONE 'UTC', (p.inicio + p.dias)::timestamp AT TIME ZONE 'UTC', v);
    DELETE FROM focos_recarga_pedidos WHERE request_id = p.request_id;
    lidos := lidos + 1;
  END LOOP;
  SELECT count(*) INTO faltam FROM focos_recarga_pedidos;
  RETURN NEXT;
END $$;

-- O que havia antes da recarga de 2026 (sem acesso pelo sistema; apagar depois de conferido)
CREATE TABLE IF NOT EXISTS public.focos_calor_copia_471 AS SELECT * FROM public.focos_calor WHERE fonte = 'FIRMS';
ALTER TABLE public.focos_calor_copia_471 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.focos_calor_copia_471 FROM PUBLIC, anon, authenticated;

-- ── Linha do tempo e Painel de Fogo: um VIIRS por vez ───────
-- Partiu da visão em produção. security_invoker volta: tinha se perdido numa recriação antiga (as duas tabelas são lidas por todo logado).
CREATE OR REPLACE VIEW public.vw_focos_linha_tempo WITH (security_invoker = true) AS
SELECT h.ano, h.lat::float8 AS lat, h.lon::float8 AS lon, h.source, h.frp::float8 AS frp, h.acq_date, 'serie_historica'::text AS origem, h.uc_id, h.cd_mun
  FROM focos_calor_ac h WHERE h.dentro_acre
UNION ALL
SELECT extract(year FROM f.data_hora AT TIME ZONE 'America/Rio_Branco')::smallint, f.lat, f.lon,
       CASE f.satelite WHEN 'N' THEN 'VIIRS_SNPP' WHEN 'N20' THEN 'VIIRS_NOAA20' ELSE 'MODIS' END, f.frp::float8,
       (f.data_hora AT TIME ZONE 'America/Rio_Branco')::date, 'firms_diario'::text, f.uc_id, f.cd_mun
  FROM focos_calor f
 WHERE f.fonte = 'FIRMS'
   AND f.satelite IN ('Terra', 'Aqua', CASE WHEN f.data_hora < focos_viirs_troca()::timestamp AT TIME ZONE 'UTC' THEN 'N' ELSE 'N20' END)
   AND to_char(f.data_hora AT TIME ZONE 'America/Rio_Branco', 'MM-DD') BETWEEN '07-01' AND '11-04'
   AND extract(year FROM f.data_hora AT TIME ZONE 'America/Rio_Branco') > (SELECT max(x.ano) FROM focos_calor_ac x);

-- A mesma regra, por área (a visão não expõe a geometria): mudou uma, muda a outra
CREATE OR REPLACE FUNCTION public.focos_linha_tempo_em(p_geom geometry) RETURNS TABLE (ano smallint) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT h.ano FROM focos_calor_ac h WHERE h.dentro_acre AND h.geom && p_geom AND ST_Intersects(p_geom, h.geom)
  UNION ALL
  SELECT extract(year FROM f.data_hora AT TIME ZONE 'America/Rio_Branco')::smallint
    FROM focos_calor f
   WHERE f.geom && p_geom AND ST_Intersects(p_geom, f.geom) AND f.fonte = 'FIRMS'
     AND f.satelite IN ('Terra', 'Aqua', CASE WHEN f.data_hora < focos_viirs_troca()::timestamp AT TIME ZONE 'UTC' THEN 'N' ELSE 'N20' END)
     AND to_char(f.data_hora AT TIME ZONE 'America/Rio_Branco', 'MM-DD') BETWEEN '07-01' AND '11-04'
     AND extract(year FROM f.data_hora AT TIME ZONE 'America/Rio_Branco') > (SELECT max(x.ano) FROM focos_calor_ac x)
$$;

-- ── Série histórica: cada satélite só no período dele ───────
ALTER TABLE public.focos_serie_pedidos ADD COLUMN IF NOT EXISTS dias int NOT NULL DEFAULT 5;
CREATE OR REPLACE FUNCTION public._focos_serie_satelites(p_ano int) RETURNS TABLE (produto text, de date, ate date) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT x.p, x.i, x.f FROM (VALUES
    ('MODIS_SP', make_date(p_ano, 7, 1), make_date(p_ano, 11, 4)),
    ('VIIRS_SNPP_SP', make_date(p_ano, 7, 1), least(make_date(p_ano, 11, 4), focos_viirs_troca() - 1)),
    ('VIIRS_NOAA20_SP', greatest(make_date(p_ano, 7, 1), focos_viirs_troca()), make_date(p_ano, 11, 4))) x(p, i, f) WHERE x.i <= x.f
$$;
CREATE OR REPLACE FUNCTION public.focos_serie_solicitar(p_ano integer DEFAULT NULL) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ano int := coalesce(p_ano, (SELECT max(ano) FROM focos_calor_ac) + 1);
  v_disp text; v_ate date; s record; d date; a date; b date; n int := 0;
BEGIN
  IF EXISTS (SELECT 1 FROM focos_serie_pedidos WHERE tipo = 'janela' AND ano = v_ano) THEN RETURN 0; END IF;
  SELECT r.content INTO v_disp FROM focos_serie_pedidos p JOIN net._http_response r ON r.id = p.request_id
   WHERE p.tipo = 'disponibilidade' AND r.status_code = 200 ORDER BY p.solicitado_em DESC LIMIT 1;
  IF v_disp IS NULL THEN
    RAISE NOTICE 'focos_serie_solicitar: sem resposta de disponibilidade — rode focos_serie_verificar() antes';
    RETURN 0;
  END IF;
  -- Ano pela metade nunca entra: max(ano) avançaria e o resto não seria buscado
  FOR s IN SELECT * FROM _focos_serie_satelites(v_ano) LOOP
    SELECT split_part(l, ',', 3)::date INTO v_ate FROM regexp_split_to_table(v_disp, E'\n') l WHERE split_part(l, ',', 1) = s.produto;
    IF v_ate IS NULL OR v_ate < s.ate THEN
      RAISE NOTICE 'focos_serie_solicitar: % de % ainda não cobre a temporada (vai até %)', s.produto, v_ano, v_ate;
      RETURN 0;
    END IF;
  END LOOP;
  -- Mesmas janelas do script original: dias 1, 6, …, 31 de jul a out (a de 31/out vai até 4/nov)
  FOR s IN SELECT * FROM _focos_serie_satelites(v_ano) ORDER BY produto LOOP
    FOR d IN SELECT make_date(v_ano, m, dd) FROM generate_series(7, 10) m, unnest(ARRAY[1, 6, 11, 16, 21, 26, 31]) dd
              WHERE dd <= extract(day FROM (make_date(v_ano, m, 1) + interval '1 month' - interval '1 day')) ORDER BY 1 LOOP
      a := greatest(d, s.de); b := least(d + 4, s.ate);
      CONTINUE WHEN a > b;
      INSERT INTO focos_serie_pedidos (request_id, tipo, ano, produto, inicio, dias)
      VALUES (_focos_firms_pedir(s.produto, a, b - a + 1, '-74,-11,-66,-7'), 'janela', v_ano, s.produto, a, b - a + 1);
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION public.focos_serie_coletar()
RETURNS TABLE (janelas_ok int, janelas_pendentes int, janelas_reenviadas int, linhas_lidas int, linhas_inseridas int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  p record; cab text[]; i_lat int; i_lon int; i_dt int; i_sat int; i_conf int;
  i_frp int; i_dn int; i_tipo int; v_lidas int; v_ins int; rid bigint;
BEGIN
  janelas_ok := 0; janelas_pendentes := 0; janelas_reenviadas := 0;
  linhas_lidas := 0; linhas_inseridas := 0;

  FOR p IN
    SELECT pe.request_id, pe.ano, pe.produto, pe.inicio, pe.dias, r.status_code, r.content,
           (r.id IS NULL) AS sem_resposta
      FROM focos_serie_pedidos pe
      LEFT JOIN net._http_response r ON r.id = pe.request_id
     WHERE pe.tipo = 'janela'
  LOOP
    IF p.sem_resposta THEN
      janelas_pendentes := janelas_pendentes + 1;
      CONTINUE;
    END IF;

    IF p.status_code IS DISTINCT FROM 200 OR p.content IS NULL
       OR left(ltrim(p.content), 8) <> 'latitude' THEN
      -- Erro/timeout/limite de requisição: reenvia a MESMA janela.
      rid := _focos_firms_pedir(p.produto, p.inicio, p.dias, '-74,-11,-66,-7');
      UPDATE focos_serie_pedidos SET request_id = rid, solicitado_em = now()
       WHERE request_id = p.request_id;
      janelas_reenviadas := janelas_reenviadas + 1;
      CONTINUE;
    END IF;

    cab := string_to_array(split_part(p.content, E'\n', 1), ',');
    i_lat  := array_position(cab, 'latitude');
    i_lon  := array_position(cab, 'longitude');
    i_dt   := array_position(cab, 'acq_date');
    i_sat  := array_position(cab, 'satellite');
    i_conf := array_position(cab, 'confidence');
    i_frp  := array_position(cab, 'frp');
    i_dn   := array_position(cab, 'daynight');
    i_tipo := array_position(cab, 'type');

    WITH linhas AS (
      SELECT string_to_array(l, ',') c
        FROM regexp_split_to_table(p.content, E'\n') WITH ORDINALITY t(l, n)
       WHERE n > 1 AND btrim(l) <> ''
    ), normal AS (
      SELECT round(c[i_lat]::numeric, 5)  AS lat,
             round(c[i_lon]::numeric, 5)  AS lon,
             c[i_dt]::date                AS acq_date,
             c[i_sat]                     AS satellite,
             CASE p.produto WHEN 'MODIS_SP' THEN 'MODIS' WHEN 'VIIRS_NOAA20_SP' THEN 'VIIRS_NOAA20' ELSE 'VIIRS_SNPP' END AS source,
             c[i_conf]                    AS confidence,
             nullif(c[i_frp], '')::numeric AS frp,
             nullif(left(c[i_dn], 1), '') AS daynight
        FROM linhas
       WHERE i_tipo IS NULL OR c[i_tipo] = '0'
    ), ins AS (
      INSERT INTO focos_calor_ac (lat, lon, acq_date, ano, mes, satellite, source,
                                  confidence, frp, daynight, dentro_acre, uc_id)
      SELECT n.lat, n.lon, n.acq_date,
             extract(year FROM n.acq_date), extract(month FROM n.acq_date),
             n.satellite, n.source, n.confidence, n.frp, n.daynight,
             geo_ponto_no_acre(n.lat::float8, n.lon::float8),
             (SELECT id FROM encontrar_uc_por_ponto(n.lat, n.lon) LIMIT 1)
        FROM normal n
      ON CONFLICT (lat, lon, acq_date, source) DO NOTHING
      RETURNING 1
    )
    SELECT (SELECT count(*) FROM normal), (SELECT count(*) FROM ins) INTO v_lidas, v_ins;

    linhas_lidas := linhas_lidas + v_lidas;
    linhas_inseridas := linhas_inseridas + v_ins;
    janelas_ok := janelas_ok + 1;
    DELETE FROM focos_serie_pedidos WHERE request_id = p.request_id;
  END LOOP;

  -- Série mudou: o resumo da linha do tempo acompanha na hora.
  IF linhas_inseridas > 0 THEN PERFORM focos_resumo_ano_atualizar(); END IF;
  RETURN NEXT;
END;
$$;

-- ── Boletim do Tempo: focos por município, contados no banco ─
-- Todos os satélites do FIRMS (decisão do dono, 29/12/2026). `desde`: a coleta guardada começa em 1º/01/2026 (recarga desta migration).
CREATE OR REPLACE FUNCTION public.rh_boletim_focos(p_data date) RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  WITH c AS (
    SELECT m.nome AS municipio, count(*) AS ano,
           count(*) FILTER (WHERE f.data_hora >= make_date(extract(year FROM p_data)::int, extract(month FROM p_data)::int, 1)::timestamp AT TIME ZONE 'America/Rio_Branco') AS mes
      FROM focos_calor f LEFT JOIN municipios_acre m ON m.cd_ibge = f.cd_mun
     WHERE f.fonte = 'FIRMS' AND f.data_hora >= make_date(extract(year FROM p_data)::int, 1, 1)::timestamp AT TIME ZONE 'America/Rio_Branco'
       AND f.data_hora < (p_data + 1)::timestamp AT TIME ZONE 'America/Rio_Branco'
     GROUP BY 1)
  SELECT jsonb_build_object('desde', date '2026-01-01', 'municipios', coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.ano DESC, c.municipio) FROM c), '[]'))
$$;

-- ── Satélite parado: quem confere, quem avisa, quem mostra ──
-- Parado = em uso e sem dia novo da NASA, ou sem coleta que desse certo, há mais de 3 dias.
CREATE OR REPLACE FUNCTION public._focos_satelite_parado(s focos_satelites) RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT s.encerrado_em IS NULL AND (coalesce(s.ultimo_dia < current_date - 3, true) OR coalesce(s.coletado_em < now() - interval '3 days', true))
$$;
-- p = [{produto, ultimo_dia, definitivo_ate, coletou, erro}], mandado pela coleta diária
CREATE OR REPLACE FUNCTION public.focos_satelites_registrar(p jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s focos_satelites; n int := 0;
BEGIN
  UPDATE focos_satelites t SET ultimo_dia = greatest(t.ultimo_dia, x.ultimo_dia), definitivo_ate = greatest(t.definitivo_ate, x.definitivo_ate),
         coletado_em = CASE WHEN x.coletou THEN now() ELSE t.coletado_em END, erro = left(x.erro, 300)
    FROM jsonb_to_recordset(p) x(produto text, ultimo_dia date, definitivo_ate date, coletou boolean, erro text) WHERE x.produto = t.produto;
  UPDATE focos_satelites t SET avisado_em = NULL WHERE avisado_em IS NOT NULL AND NOT _focos_satelite_parado(t);
  FOR s IN SELECT * FROM focos_satelites t WHERE avisado_em IS NULL AND _focos_satelite_parado(t) LOOP
    INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, meta)
    SELECT 'sistema', 'Satélite sem focos de calor: ' || s.nome,
           'Os focos do satélite ' || s.nome || ' pararam de chegar' || coalesce(' em ' || to_char(least(s.ultimo_dia, s.coletado_em::date), 'DD/MM/YYYY'), '')
             || '. Enquanto ele não voltar, o Painel de Fogo, o mapa e o Boletim do Tempo mostram menos focos do que houve. Veja em Saúde do Sistema.',
           u.id, jsonb_build_object('modulo', 'focos', 'subtipo', 'focos_satelite', 'produto', s.produto)
      FROM usuarios u WHERE u.ativo AND u.perfil = 'super_admin';
    UPDATE focos_satelites SET avisado_em = now() WHERE produto = s.produto;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION public.focos_satelites_situacao()
RETURNS TABLE (nome text, encerrado_em date, nota text, ultimo_dia date, coletado_em timestamptz, erro text, parado boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'focos: só o Super Admin vê a situação dos satélites.' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT t.nome, t.encerrado_em, t.nota, t.ultimo_dia, t.coletado_em, t.erro, _focos_satelite_parado(t) FROM focos_satelites t ORDER BY t.encerrado_em IS NOT NULL, t.nome;
END $$;

-- ── Permissões: o cliente só lê; quem grava é a coleta (service_role) ──
REVOKE ALL ON FUNCTION public._focos_firms_pedir(text, date, int, text), public.focos_firms_gravar(text[], timestamptz, timestamptz, jsonb), public.focos_recarga_pedir(date, date),
  public.focos_recarga_ler(int), public._focos_serie_satelites(int), public.focos_serie_solicitar(integer), public.focos_serie_coletar(), public._focos_satelite_parado(focos_satelites), public.focos_satelites_registrar(jsonb),
  public.focos_satelites_situacao(), public.rh_boletim_focos(date), public.focos_viirs_troca(), public.focos_linha_tempo_em(geometry) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.focos_satelites_situacao(), public.rh_boletim_focos(date), public.focos_viirs_troca(), public.focos_linha_tempo_em(geometry) TO authenticated;
GRANT EXECUTE ON FUNCTION public.focos_firms_gravar(text[], timestamptz, timestamptz, jsonb), public.focos_satelites_registrar(jsonb), public.focos_viirs_troca() TO service_role;
REVOKE ALL ON public.vw_focos_linha_tempo FROM anon;
