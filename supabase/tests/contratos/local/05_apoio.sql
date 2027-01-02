-- O que o organograma (465), os servidores (468) e o Quadro de pessoal (482) usam além do que Projetos já montou. Tudo inventado.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cargo text, ADD COLUMN IF NOT EXISTS foto_url text;
ALTER TABLE cargos ADD COLUMN IF NOT EXISTS nivel text, ADD COLUMN IF NOT EXISTS simbolo varchar, ADD COLUMN IF NOT EXISTS denominacao text;
ALTER TABLE cargo_ocupacoes ADD COLUMN IF NOT EXISTS portaria text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cargo_ocupacoes' AND column_name = 'id') THEN ALTER TABLE cargo_ocupacoes ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(); END IF;
  IF to_regclass('minhas_permissoes') IS NULL THEN
    ALTER TABLE modulos ADD COLUMN IF NOT EXISTS respeita_escopo_uc boolean DEFAULT false;
    EXECUTE 'CREATE VIEW minhas_permissoes WITH (security_invoker = on) AS SELECT chave, nome, grupo, icone, rota, ordem, respeita_escopo_uc, nivel_efetivo(auth.uid(), chave) AS nivel FROM modulos m WHERE ativo'; END IF;
  IF to_regprocedure('car_mascarar_documento(text)') IS NULL THEN EXECUTE 'CREATE FUNCTION car_mascarar_documento(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$ SELECT ''***''::text $f$'; END IF;
  IF to_regprocedure('_rot_conta(text)') IS NULL THEN EXECUTE 'CREATE FUNCTION _rot_conta(p_passo text) RETURNS int LANGUAGE plpgsql STABLE AS $f$ DECLARE falta int; BEGIN
  CASE p_passo WHEN ''servidores'' THEN falta := (NOT EXISTS (SELECT 1 FROM servidores WHERE ativo))::int; ELSE falta := 0; END CASE; RETURN falta; END $f$'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS equipe_servidores (id uuid DEFAULT gen_random_uuid(), nome text, cargo text, matricula varchar, tipo_vinculo text, data_entrada date, data_saida date, ativo boolean DEFAULT true);
ALTER TABLE equipe_servidores ENABLE ROW LEVEL SECURITY;
CREATE POLICY equipe_select ON equipe_servidores FOR SELECT USING (auth.uid() IS NOT NULL);
-- A área de contratos e a de pessoas, abaixo da DAF. 30 cuida dos contratos · 31 diretor da DAF · 32 cuida do pessoal
INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5(s)::uuid, s, n, 'divisao', id FROM unidades_organizacionais, (VALUES ('DILIC', 'Divisão de Licitações e Contratos'), ('DIGEP', 'Divisão de Gestão de Pessoas')) z(s, n) WHERE sigla = 'DAF';
INSERT INTO usuarios (id, nome_completo, perfil, ativo) VALUES ('00000000-0000-0000-0000-000000000030', 'Lia Contratos', 'tecnico', true), ('00000000-0000-0000-0000-000000000031', 'Davi Diretor', 'diretor', true), ('00000000-0000-0000-0000-000000000032', 'Paula Pessoal', 'tecnico', true);
INSERT INTO usuario_lotacoes SELECT '00000000-0000-0000-0000-000000000030'::uuid, md5('DILIC')::uuid UNION ALL SELECT '00000000-0000-0000-0000-000000000032'::uuid, md5('DIGEP')::uuid;
INSERT INTO cargos (unidade_org_id) SELECT id FROM unidades_organizacionais u WHERE sigla = 'DAF' AND NOT EXISTS (SELECT 1 FROM cargos c WHERE c.unidade_org_id = u.id);
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT c.id, '00000000-0000-0000-0000-000000000031' FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = 'DAF';
UPDATE cargos c SET nivel = CASE u.sigla WHEN 'SECRETARIA' THEN 'secretario' WHEN 'DIMA' THEN 'diretor' WHEN 'DAF' THEN 'diretor' ELSE 'chefe' END FROM unidades_organizacionais u WHERE u.id = c.unidade_org_id;
