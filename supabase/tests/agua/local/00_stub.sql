-- Mínimo do banco do SIGUC para testar as migrations 410 a 414 num Postgres local e descartável (dados inventados).
-- Policies, permissões e gatilhos como estavam em produção antes dela.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA auth, storage TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
-- PostGIS de mentira: só o que as funções chamam
CREATE DOMAIN geometry AS text;
CREATE FUNCTION st_makepoint(double precision, double precision) RETURNS geometry LANGUAGE sql AS $$ SELECT ('P ' || $1 || ' ' || $2)::geometry $$;
CREATE FUNCTION st_setsrid(geometry, int) RETURNS geometry LANGUAGE sql AS $$ SELECT $1 $$;
CREATE DOMAIN geography AS text;
CREATE FUNCTION st_x(geometry) RETURNS double precision LANGUAGE sql AS $$ SELECT split_part($1, ' ', 2)::float8 $$;
CREATE FUNCTION st_y(geometry) RETURNS double precision LANGUAGE sql AS $$ SELECT split_part($1, ' ', 3)::float8 $$;
CREATE FUNCTION st_distance(geography, geography) RETURNS double precision LANGUAGE sql AS $$ SELECT CASE WHEN $1 IS NOT NULL AND $2 IS NOT NULL THEN 0 END $$;

-- nivel: editar | visualizar | null · 1 e 2 coletam, 3 é da mesa, 4 só vê, 5 não tem acesso, 6 é super_admin
CREATE TABLE usuarios (id uuid PRIMARY KEY, nivel text, admin boolean DEFAULT false, nome_completo text);
INSERT INTO usuarios (id, nivel, admin) SELECT ('00000000-0000-0000-0000-00000000000' || i)::uuid, (ARRAY['editar','editar','editar','visualizar',NULL,'editar'])[i], i = 6 FROM generate_series(1, 6) i;
CREATE FUNCTION pode_editar(text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT nivel = 'editar' FROM usuarios WHERE id = auth.uid() $$;
CREATE FUNCTION pode_ver(text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT nivel IN ('editar','visualizar') FROM usuarios WHERE id = auth.uid() $$;
CREATE FUNCTION is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT COALESCE((SELECT admin FROM usuarios WHERE id = auth.uid()), false) $$;
CREATE FUNCTION agua_reauth_valida(p_minutos int DEFAULT 5) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('t.senha', true) = 'ok' $$;
CREATE FUNCTION touch_atualizado_em() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.atualizado_em := now(); RETURN NEW; END $$;
CREATE TABLE trilha_auditoria (seq bigserial, tabela text, registro_id text, operacao text, depois jsonb, justificativa text);
CREATE FUNCTION trilha_auditoria_registrar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN
  INSERT INTO trilha_auditoria (tabela, registro_id, operacao, depois, justificativa) VALUES (TG_TABLE_NAME,
    (SELECT string_agg(to_jsonb(COALESCE(NEW, OLD)) ->> c, '|') FROM unnest(string_to_array(TG_ARGV[0], ',')) c), TG_OP, to_jsonb(NEW), nullif(current_setting('app.justificativa', true), ''));
  RETURN COALESCE(NEW, OLD); END $$;

CREATE TABLE storage.objects (id uuid DEFAULT gen_random_uuid(), bucket_id text, name text, owner_id text, metadata jsonb, created_at timestamptz DEFAULT now(), UNIQUE (bucket_id, name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT ALL ON storage.objects TO authenticated;
CREATE POLICY agua_laudos_read ON storage.objects FOR SELECT USING (bucket_id = 'agua-laudos' AND pode_ver('agua'));
CREATE POLICY agua_laudos_insert ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'agua-laudos' AND pode_editar('agua'));
CREATE POLICY agua_laudos_update ON storage.objects FOR UPDATE USING (bucket_id = 'agua-laudos' AND pode_editar('agua'));
CREATE POLICY agua_laudos_delete ON storage.objects FOR DELETE USING (bucket_id = 'agua-laudos' AND pode_editar('agua'));
CREATE POLICY agua_fotos_campo_read ON storage.objects FOR SELECT USING (bucket_id = 'agua-fotos-campo' AND pode_ver('agua'));
CREATE POLICY agua_fotos_campo_insert ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'agua-fotos-campo' AND pode_editar('agua'));
CREATE POLICY agua_fotos_campo_update ON storage.objects FOR UPDATE USING (bucket_id = 'agua-fotos-campo' AND pode_editar('agua'));
CREATE POLICY agua_fotos_campo_delete ON storage.objects FOR DELETE USING (bucket_id = 'agua-fotos-campo' AND pode_editar('agua'));

CREATE TYPE ordem_campanha_agua AS ENUM ('primeira','segunda');
CREATE TYPE status_coleta_agua AS ENUM ('aguardando_lab','completo','quarentena');
CREATE TABLE agua_campanhas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ano smallint NOT NULL, ordem ordem_campanha_agua NOT NULL, periodo text, observacoes text,
  criado_em timestamptz DEFAULT now(), atualizado_em timestamptz DEFAULT now(), UNIQUE (ano, ordem));
CREATE TYPE classe_enquadramento_agua AS ENUM ('especial','classe_1','classe_2','classe_3','classe_4');
CREATE TABLE agua_pontos_coleta (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text, codigo_ana text, municipio text, rio text, bacia text,
  classe_enquadramento classe_enquadramento_agua DEFAULT 'classe_2', uc_id uuid, geom geometry, ativo boolean DEFAULT true, atualizado_em timestamptz DEFAULT now());
CREATE TABLE agua_laboratorios (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text, atualizado_em timestamptz DEFAULT now());
CREATE TABLE agua_equipamentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text, atualizado_em timestamptz DEFAULT now());
CREATE TABLE agua_laudo_templates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), laboratorio_id uuid, campos jsonb, atualizado_em timestamptz DEFAULT now());
CREATE TABLE agua_prazos_analise (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parametro text, prazo_horas numeric, atualizado_em timestamptz DEFAULT now());
CREATE TABLE agua_limites_conama (classe classe_enquadramento_agua, parametro text, operador text, valor numeric, valor_min numeric, valor_max numeric, PRIMARY KEY (classe, parametro));
CREATE TABLE agua_codigos_reservados (codigo text PRIMARY KEY, reservado_por uuid, usado_em timestamptz);
CREATE TABLE agua_coletas_contador (ano int PRIMARY KEY, ultimo int NOT NULL DEFAULT 0);
CREATE TABLE agua_coletas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ponto_id uuid NOT NULL REFERENCES agua_pontos_coleta(id), campanha_id uuid NOT NULL REFERENCES agua_campanhas(id),
  laboratorio_id uuid, data_coleta date NOT NULL, hora_coleta time, coletor_id uuid REFERENCES usuarios(id), coletor_nome text, localizacao geometry, foto_url text, laudo_url text,
  temp_ar numeric, temp_amostra numeric, ph numeric, od numeric, turbidez numeric, condutividade_eletrica numeric, dbo numeric, nitrogenio_total numeric,
  nitrogenio_amoniacal numeric, nitratos numeric, fosforo_total numeric, ortofosfato_dissolvido numeric, solidos_dissolvidos_totais numeric,
  solidos_suspensao_totais numeric, coliformes_termotolerantes numeric, coliformes_totais numeric, escherichia_coli numeric, alcalinidade_total numeric,
  carbono_organico_total numeric, cloreto numeric, condutividade_especifica numeric, descarga_liquida numeric, censurados jsonb NOT NULL DEFAULT '{}',
  status status_coleta_agua NOT NULL DEFAULT 'aguardando_lab', quarentena_motivo text, observacoes text, linha_origem_planilha int, criado_por uuid REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now(), atualizado_em timestamptz NOT NULL DEFAULT now(), uuid_cliente uuid UNIQUE, codigo_amostra text UNIQUE,
  excluido_em timestamptz, excluido_por uuid, exclusao_justificativa text, origem_dados jsonb NOT NULL DEFAULT '{}', data_recebimento_laboratorio date, equipamento_id uuid);
CREATE VIEW vw_agua_coletas_detalhe WITH (security_invoker = true) AS SELECT id FROM agua_coletas;
CREATE VIEW vw_agua_baseline_ponto WITH (security_invoker = true) AS SELECT id FROM agua_coletas;
CREATE VIEW vw_agua_valores_longos WITH (security_invoker = true) AS SELECT id FROM agua_coletas;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['agua_campanhas','agua_pontos_coleta','agua_laboratorios','agua_coletas'] LOOP
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL USING (pode_editar(''agua'')) WITH CHECK (pode_editar(''agua''))',
      CASE t WHEN 'agua_pontos_coleta' THEN 'agua_pontos_write' WHEN 'agua_laboratorios' THEN 'agua_lab_write' ELSE t || '_write' END, t);
    EXECUTE format('CREATE TRIGGER trg_trilha_%s AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', t, t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['agua_equipamentos','agua_laudo_templates','agua_prazos_analise','agua_campanhas','agua_pontos_coleta','agua_laboratorios','agua_coletas'] LOOP
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_atualizado_em()', t, t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['agua_equipamentos','agua_laudo_templates','agua_prazos_analise','agua_campanhas','agua_pontos_coleta','agua_laboratorios','agua_coletas','agua_limites_conama','agua_coletas_contador','agua_codigos_reservados'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    IF t <> 'agua_coletas_contador' THEN EXECUTE format('CREATE POLICY t_select_%s ON %I FOR SELECT USING (pode_ver(''agua''))', t, t); END IF;
  END LOOP;
END $$;
CREATE POLICY agua_equip_insert ON agua_equipamentos FOR INSERT TO authenticated WITH CHECK (pode_editar('agua'));
CREATE POLICY agua_laudo_tpl_insert ON agua_laudo_templates FOR INSERT TO authenticated WITH CHECK (pode_editar('agua'));
CREATE POLICY agua_laudo_tpl_update ON agua_laudo_templates FOR UPDATE TO authenticated USING (pode_editar('agua'));
CREATE POLICY agua_laudo_tpl_delete ON agua_laudo_templates FOR DELETE TO authenticated USING (pode_editar('agua'));
CREATE POLICY agua_prazos_insert ON agua_prazos_analise FOR INSERT TO authenticated WITH CHECK (pode_editar('agua'));
CREATE POLICY agua_prazos_update ON agua_prazos_analise FOR UPDATE TO authenticated USING (pode_editar('agua'));
CREATE POLICY agua_prazos_delete ON agua_prazos_analise FOR DELETE TO authenticated USING (pode_editar('agua'));
CREATE POLICY agua_limites_admin ON agua_limites_conama FOR ALL USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE FUNCTION agua_gerar_codigo_amostra() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ DECLARE n int; a int := extract(year FROM NEW.data_coleta); BEGIN
  IF NEW.codigo_amostra IS NOT NULL THEN RETURN NEW; END IF;
  INSERT INTO agua_coletas_contador VALUES (a, 1) ON CONFLICT (ano) DO UPDATE SET ultimo = agua_coletas_contador.ultimo + 1 RETURNING ultimo INTO n;
  NEW.codigo_amostra := 'COL-' || a || '-' || lpad(n::text, 4, '0'); RETURN NEW; END $$;
CREATE TRIGGER trg_agua_coletas_codigo BEFORE INSERT ON agua_coletas FOR EACH ROW EXECUTE FUNCTION agua_gerar_codigo_amostra();

INSERT INTO agua_pontos_coleta (id, nome) VALUES ('00000000-0000-0000-0001-000000000001', 'Ponto A'), ('00000000-0000-0000-0001-000000000002', 'Ponto B');
INSERT INTO agua_equipamentos (id, nome) VALUES ('00000000-0000-0000-0002-000000000001', 'Sonda 1');
INSERT INTO agua_laboratorios (id, nome) VALUES ('00000000-0000-0000-0003-000000000001', 'Lab 1');
INSERT INTO agua_laudo_templates (id, campos) VALUES ('00000000-0000-0000-0004-000000000001', '{}');
INSERT INTO agua_prazos_analise (parametro, prazo_horas) VALUES ('dbo', 48);
INSERT INTO agua_limites_conama VALUES ('classe_2','od','>=',5,NULL,NULL), ('classe_2','dbo','<=',5,NULL,NULL), ('classe_2','turbidez','<=',100,NULL,NULL),
  ('classe_2','coliformes_termotolerantes','<=',1000,NULL,NULL), ('classe_2','ph','entre',NULL,6,9), ('classe_2','fosforo_total','<=',0.1,NULL,NULL);
INSERT INTO agua_campanhas (ano, ordem, observacoes) VALUES (2016, 'primeira', 'série');
-- série histórica: sem uuid_cliente
INSERT INTO agua_coletas (id, ponto_id, campanha_id, data_coleta, ph, dbo, status) SELECT '00000000-0000-0000-0005-000000000001', '00000000-0000-0000-0001-000000000001', id, '2016-05-01', 7, 2, 'completo' FROM agua_campanhas;
CREATE TABLE lgpd_tratamentos (codigo text, tabelas text[]);
