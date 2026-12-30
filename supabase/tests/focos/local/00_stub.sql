-- O mínimo do SIGUC que a migration 471 usa. A NASA é uma tabela (firms_falso) e o pg_net responde a partir dela. Dado inventado.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE DOMAIN geometry AS text;
CREATE FUNCTION st_intersects(text, text) RETURNS boolean LANGUAGE sql AS 'SELECT true';
CREATE FUNCTION _toca(text, text) RETURNS boolean LANGUAGE sql AS 'SELECT true';
CREATE OPERATOR && (LEFTARG = text, RIGHTARG = text, FUNCTION = _toca);
CREATE TABLE usuarios (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), perfil text, ativo boolean DEFAULT true);
CREATE TABLE notificacoes (id serial, tipo text, titulo text, mensagem text, destinatario_id uuid, meta jsonb DEFAULT '{}');
CREATE FUNCTION is_super_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('t.super', true), '') = 'sim' $$;
CREATE TABLE municipios_acre (cd_ibge text PRIMARY KEY, nome text);
INSERT INTO municipios_acre VALUES ('1', 'Município Um'), ('2', 'Município Dois');
CREATE FUNCTION geo_ponto_no_acre(float8, float8) RETURNS boolean LANGUAGE sql IMMUTABLE AS 'SELECT $2 > -74';   -- oeste de -74 = Peru
CREATE FUNCTION encontrar_uc_por_ponto(numeric, numeric) RETURNS TABLE (id uuid) LANGUAGE sql AS 'SELECT NULL::uuid WHERE false';
CREATE TABLE focos_calor (id bigserial PRIMARY KEY, lat float8, lon float8, data_hora timestamptz, satelite text, municipio text, bioma text, fonte text, ano int, geom geometry,
  frp numeric, confianca text, uc_id uuid, cd_mun text);
CREATE FUNCTION _mun() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.cd_mun := CASE WHEN NEW.lat < -9 THEN '1' WHEN NEW.lat < -8 THEN '2' END; NEW.geom := 'x'; RETURN NEW; END $$;
CREATE TRIGGER t_mun BEFORE INSERT ON focos_calor FOR EACH ROW EXECUTE FUNCTION _mun();
CREATE TABLE focos_calor_ac (id bigserial PRIMARY KEY, lat numeric, lon numeric, acq_date date, ano smallint, mes smallint, satellite text, source text, confidence text, frp numeric, daynight char(1),
  dentro_acre boolean, uc_id uuid, cd_mun text, geom geometry DEFAULT 'x', UNIQUE (lat, lon, acq_date, source));
INSERT INTO focos_calor_ac (lat, lon, acq_date, ano, source, dentro_acre) VALUES (-9.5, -68, '2025-09-01', 2025, 'VIIRS_SNPP', true);
CREATE TABLE focos_serie_pedidos (request_id bigint PRIMARY KEY, tipo text NOT NULL, ano int, produto text, inicio date, solicitado_em timestamptz NOT NULL DEFAULT now());
CREATE VIEW vw_focos_linha_tempo AS SELECT ano, lat::float8 lat, lon::float8 lon, source, frp::float8 frp, acq_date, 'serie_historica'::text origem, uc_id, cd_mun FROM focos_calor_ac;
CREATE FUNCTION focos_resumo_ano_atualizar() RETURNS int LANGUAGE sql AS 'SELECT 0';
CREATE TABLE focos_resumo_ano (ano int PRIMARY KEY, focos int, origem text, periodo_ini date, periodo_fim date, atualizado_em timestamptz DEFAULT now());
CREATE TABLE focos_uc_mes (ano int, mes int, uc_id uuid, origem text, focos int);
CREATE TABLE focos_mun_mes (ano smallint, mes smallint, cd_ibge text, origem text, focos int);
CREATE TABLE focos_bdq_mun_mes (ano smallint, mes smallint, cd_ibge text, focos int);
CREATE TABLE focos_bdq_ref (ano smallint, data_hora timestamptz, cd_mun text);
CREATE FUNCTION _focos_firms_chave() RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT 'chave' $$;

CREATE TABLE firms_falso (produto text, sat text, lat float8, lon float8, dia date, hora text, tipo text DEFAULT '0');
CREATE TABLE firms_pedidos (id bigserial PRIMARY KEY, url text);
CREATE SCHEMA net;
CREATE TABLE net._http_response (id bigint PRIMARY KEY, status_code int, content text, created timestamptz DEFAULT now());
CREATE TABLE firms_modo (fora boolean); INSERT INTO firms_modo VALUES (false);
-- …/area/csv/chave/PRODUTO/caixa/DIAS/AAAA-MM-DD
CREATE FUNCTION net.http_get(url text, timeout_milliseconds int DEFAULT 0) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE i bigint; p text[] := string_to_array(split_part(url, '/csv/', 2), '/');
BEGIN
  INSERT INTO public.firms_pedidos (url) VALUES (url) RETURNING id INTO i;
  IF (SELECT fora FROM public.firms_modo) THEN INSERT INTO net._http_response VALUES (i, 200, 'Exceeding allowed transaction limit.'); RETURN i; END IF;
  INSERT INTO net._http_response
  SELECT i, 200, 'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight,type' || E'\n'
    || coalesce(string_agg(concat_ws(',', lat, lon, 300, 1, 1, dia, hora, sat, 'VIIRS', 'n', 2, 280, 1.5, 'D', tipo), E'\n'), '')
    FROM public.firms_falso f WHERE f.produto = p[2] AND f.dia >= p[5]::date AND f.dia < p[5]::date + p[4]::int;
  RETURN i;
END $$;
