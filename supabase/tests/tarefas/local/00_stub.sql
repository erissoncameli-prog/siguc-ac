-- O que o Painel de Tarefas usa além do que o Pulso já montou: organograma com chefia, credenciamento, assuntos e arquivos.
TRUNCATE unidades_organizacionais, usuarios CASCADE;
CREATE TABLE usuario_lotacoes (usuario_id uuid, unidade_org_id uuid, principal boolean DEFAULT true);
CREATE TABLE cargos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unidade_org_id uuid, ativo boolean DEFAULT true);
CREATE TABLE cargo_ocupacoes (cargo_id uuid, usuario_id uuid, data_inicio date DEFAULT current_date - 30, data_fim date);
CREATE TABLE delegacoes_temporarias (cargo_id uuid, delegado_id uuid, ativa boolean DEFAULT true, data_inicio date DEFAULT current_date - 1, data_fim date);
CREATE FUNCTION usuario_unidades(p_usuario uuid) RETURNS TABLE (unidade_org_id uuid, origem text, principal boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.unidade_org_id, 'lotacao', l.principal FROM usuario_lotacoes l WHERE l.usuario_id = p_usuario
  UNION SELECT c.unidade_org_id, 'cargo', false FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id WHERE o.usuario_id = p_usuario AND c.ativo AND (o.data_fim IS NULL OR o.data_fim >= current_date) $$;
CREATE FUNCTION unidade_ancestrais(p_unidade uuid) RETURNS TABLE (unidade_org_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE s AS (SELECT pai_id FROM unidades_organizacionais WHERE id = p_unidade UNION ALL SELECT u.pai_id FROM unidades_organizacionais u JOIN s ON u.id = s.pai_id) SELECT pai_id FROM s WHERE pai_id IS NOT NULL $$;
-- quem o Super Admin credenciou; o resto segue o padrão do perfil, e sem linha própria vale "visualizar" do grupo Principal
CREATE TABLE credenciados (usuario_id uuid PRIMARY KEY, nivel nivel_acesso);
CREATE OR REPLACE FUNCTION nivel_efetivo(p_usuario uuid, p_modulo_chave text) RETURNS nivel_acesso LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN NOT coalesce((SELECT ativo FROM usuarios WHERE id = p_usuario), false) THEN 'sem_acesso' ELSE coalesce((SELECT nivel FROM credenciados WHERE usuario_id = p_usuario),
    (SELECT p.nivel FROM usuarios u JOIN perfil_permissoes_padrao p ON p.perfil = u.perfil JOIN modulos m ON m.id = p.modulo_id WHERE u.id = p_usuario AND m.chave = p_modulo_chave), 'visualizar') END $$;
CREATE TABLE unidades_conservacao (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text, ativo boolean DEFAULT true);
CREATE TABLE imac_demandas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), protocolo text, titulo text, uc_id uuid, criado_em timestamptz DEFAULT now(), dono uuid);
CREATE TABLE ocorrencias (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), titulo text, uc_id uuid, criado_em timestamptz DEFAULT now());
CREATE TABLE pesquisas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), numero_processo text, titulo text, uc_id uuid, criado_em timestamptz DEFAULT now());
CREATE TABLE projetos_analise (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), titulo text, uc_id uuid, criado_em timestamptz DEFAULT now());
-- como a regra de verdade: cada demanda só aparece a quem pode vê-la
ALTER TABLE imac_demandas ENABLE ROW LEVEL SECURITY; CREATE POLICY v ON imac_demandas FOR SELECT TO authenticated USING (dono = auth.uid());
CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO anon, authenticated;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects (id uuid DEFAULT gen_random_uuid(), bucket_id text, name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT SELECT, INSERT ON storage.objects TO authenticated;

-- Organograma: SEMA > DIMA > (DEUC > DUC > UC-009, DEBIO); SEMA > DAF
INSERT INTO unidades_organizacionais (sigla, nome, tipo) VALUES ('SECRETARIA', 'Secretaria', 'secretaria'), ('DIMA', 'Diretoria de Meio Ambiente', 'diretoria'), ('DAF', 'Diretoria de Administração', 'diretoria'),
  ('DEUC', 'Departamento de UCs', 'departamento'), ('DEBIO', 'Departamento de Biodiversidade', 'departamento'), ('DUC', 'Divisão de UCs', 'divisao'), ('UC-009', 'Núcleo Lago do Amapá', 'nucleo');
UPDATE unidades_organizacionais u SET pai_id = p.id FROM unidades_organizacionais p WHERE (u.sigla, p.sigla) IN (('DIMA', 'SECRETARIA'), ('DAF', 'SECRETARIA'), ('DEUC', 'DIMA'), ('DEBIO', 'DIMA'), ('DUC', 'DEUC'), ('UC-009', 'DUC'));
INSERT INTO cargos (unidade_org_id) SELECT id FROM unidades_organizacionais;
-- 1 diretora DIMA · 2 chefe DEUC · 3 técnico DEUC · 4 gestor da UC-009 (núcleo do DEUC) · 5 chefe DEBIO · 6 técnica DEBIO · 7 super admin sem setor · 8 técnico DEUC sem acesso ao painel
-- 9 conta desativada DEUC · 10 pessoa sem setor · 11 técnico DAF · 12 substituta da chefia do DEBIO, lotada no DAF
INSERT INTO usuarios SELECT ('00000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid,
  (ARRAY['Diana Prado', 'Carlos Lima', 'Tiago Melo', 'Gilda Rocha', 'Beto Nunes', 'Bia Castro', 'Sofia Reis', 'Nilo Sem Acesso', 'Dario Saiu', 'Lia Sem Setor', 'Davi Alves', 'Sara Dias'])[i],
  (ARRAY['diretor', 'chefe_departamento', 'tecnico', 'gestor_uc', 'chefe_departamento', 'tecnico', 'super_admin', 'tecnico', 'tecnico', 'tecnico', 'tecnico', 'tecnico'])[i]::perfil_usuario, i <> 9 FROM generate_series(1, 12) i;
INSERT INTO credenciados SELECT id, 'editar' FROM usuarios WHERE nome_completo NOT IN ('Sofia Reis', 'Nilo Sem Acesso');
INSERT INTO usuario_lotacoes SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, (SELECT id FROM unidades_organizacionais WHERE sigla = s) FROM (VALUES (3, 'DUC'), (6, 'DEBIO'), (8, 'DEUC'), (9, 'DEUC'), (11, 'DAF'), (12, 'DAF')) z(n, s);
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT c.id, ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid FROM (VALUES (1, 'DIMA'), (2, 'DEUC'), (4, 'UC-009'), (5, 'DEBIO')) z(n, s)
  JOIN unidades_organizacionais u ON u.sigla = z.s JOIN cargos c ON c.unidade_org_id = u.id;
INSERT INTO delegacoes_temporarias (cargo_id, delegado_id, data_fim) SELECT c.id, '00000000-0000-0000-0000-000000000012', current_date + 5 FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = 'DEBIO';
INSERT INTO unidades_conservacao (nome) VALUES ('APA Lago do Amapá'), ('Parque Estadual Chandless');
