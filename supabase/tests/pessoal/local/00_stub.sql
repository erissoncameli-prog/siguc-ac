-- O que o Quadro de pessoal usa além do que Pulso, Tarefas e Organograma já montam. Tudo inventado.
ALTER TABLE cargos ADD COLUMN nivel text, ADD COLUMN simbolo varchar, ADD COLUMN denominacao text;
ALTER TABLE cargo_ocupacoes ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ADD COLUMN portaria text;
ALTER TABLE modulos ADD COLUMN respeita_escopo_uc boolean DEFAULT false;
CREATE TABLE modulo_unidades (modulo_id uuid, unidade_org_id uuid, nivel_concedido nivel_acesso);
CREATE VIEW minhas_permissoes WITH (security_invoker = on) AS SELECT chave, nome, grupo, icone, rota, ordem, respeita_escopo_uc, nivel_efetivo(auth.uid(), chave) AS nivel FROM modulos m WHERE ativo;
GRANT DELETE ON storage.objects TO authenticated;
-- cópia da de produção (350)
CREATE FUNCTION car_mascarar_documento(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN p IS NULL OR btrim(p) = '' THEN NULL WHEN length(d) = 11 THEN '***.' || substr(d,4,3) || '.' || substr(d,7,3) || '-**' ELSE '***' END FROM (SELECT regexp_replace(coalesce(p,''), '\D', '', 'g') AS d) s $$;
CREATE TABLE projetos_institucionais (codigo text PRIMARY KEY, nome text NOT NULL, ordem int DEFAULT 100, ativo boolean DEFAULT true);
INSERT INTO projetos_institucionais VALUES ('projeto-a', 'Projeto A');
CREATE TABLE equipe_servidores (id uuid DEFAULT gen_random_uuid(), nome text, cargo text, matricula varchar, tipo_vinculo text, data_entrada date, data_saida date, ativo boolean DEFAULT true);
ALTER TABLE equipe_servidores ENABLE ROW LEVEL SECURITY;
CREATE POLICY equipe_select ON equipe_servidores FOR SELECT USING (auth.uid() IS NOT NULL);
INSERT INTO equipe_servidores (nome, cargo, tipo_vinculo) VALUES ('TIAGO  MELO', 'Gestor da unidade', 'comissionado'), ('Bia Castro', 'Bióloga', 'efetivo'), ('Ninguém Conhecido', 'Técnico', 'efetivo');
-- o passo dos Primeiros cadastros, só com o trecho que a 481 muda
CREATE FUNCTION _rot_conta(p_passo text) RETURNS int LANGUAGE plpgsql STABLE AS $$ DECLARE falta int; BEGIN
  CASE p_passo WHEN 'servidores' THEN falta := (NOT EXISTS (SELECT 1 FROM servidores WHERE ativo))::int; ELSE falta := 0; END CASE; RETURN falta; END $$;
-- a gestão de pessoas, abaixo da DAF, e quem trabalha nela: 13 e 14 (e a 15, conta desativada)
INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5('DIGEP')::uuid, 'DIGEP', 'Divisão de Gestão de Pessoas', 'divisao', id FROM unidades_organizacionais WHERE sigla = 'DAF';
INSERT INTO cargos (unidade_org_id) SELECT id FROM unidades_organizacionais WHERE sigla = 'DIGEP';
INSERT INTO usuarios (id, nome_completo, perfil, ativo) VALUES ('00000000-0000-0000-0000-000000000013', 'Paula Digep', 'tecnico', true), ('00000000-0000-0000-0000-000000000014', 'Otto Digep', 'tecnico', true), ('00000000-0000-0000-0000-000000000015', 'Rui Digep', 'tecnico', false), ('00000000-0000-0000-0000-000000000016', 'Bruno Brigada', 'brigadista', true);
INSERT INTO usuario_lotacoes SELECT ('00000000-0000-0000-0000-0000000000' || n)::uuid, md5('DIGEP')::uuid FROM generate_series(13, 15) n;
UPDATE cargos c SET nivel = CASE u.sigla WHEN 'SECRETARIA' THEN 'secretario' WHEN 'DIMA' THEN 'diretor' WHEN 'DAF' THEN 'diretor' ELSE 'chefe' END, simbolo = CASE u.sigla WHEN 'DIMA' THEN 'X-3' WHEN 'DAF' THEN 'X-9' END FROM unidades_organizacionais u WHERE u.id = c.unidade_org_id;
-- uma portaria que já estava no lugar aberto
UPDATE cargo_ocupacoes o SET portaria = 'Portaria nº 7/2025' FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE c.id = o.cargo_id AND u.sigla = 'DIMA';
