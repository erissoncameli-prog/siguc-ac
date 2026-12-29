-- O que o Painel de Tarefas usa além do que o Pulso já montou: organograma com chefia, credenciamento, assuntos e arquivos.
ALTER TABLE usuarios ADD COLUMN email text, ADD COLUMN telefone text;   -- a lista de presença já vem preenchida com eles
CREATE TABLE usuario_lotacoes (usuario_id uuid, unidade_org_id uuid, principal boolean DEFAULT true);
CREATE TABLE cargos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unidade_org_id uuid, ativo boolean DEFAULT true);
CREATE TABLE cargo_ocupacoes (cargo_id uuid, usuario_id uuid, data_inicio date DEFAULT current_date - 30, data_fim date);
CREATE TABLE delegacoes_temporarias (cargo_id uuid, delegado_id uuid, ativa boolean DEFAULT true, data_inicio date DEFAULT current_date - 1, data_fim date);
CREATE FUNCTION usuario_unidades(p_usuario uuid) RETURNS TABLE (unidade_org_id uuid, origem text, principal boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.unidade_org_id, 'lotacao', l.principal FROM usuario_lotacoes l WHERE l.usuario_id = p_usuario
  UNION SELECT c.unidade_org_id, 'cargo', false FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id WHERE o.usuario_id = p_usuario AND c.ativo AND (o.data_fim IS NULL OR o.data_fim >= current_date) $$;
CREATE FUNCTION unidade_ancestrais(p_unidade uuid) RETURNS TABLE (unidade_org_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE s AS (SELECT pai_id FROM unidades_organizacionais WHERE id = p_unidade UNION ALL SELECT u.pai_id FROM unidades_organizacionais u JOIN s ON u.id = s.pai_id) SELECT pai_id FROM s WHERE pai_id IS NOT NULL $$;
-- quem o Super Admin credenciou; o resto segue o padrão do perfil, e sem linha própria vale "visualizar" do grupo Principal (menos quem é de campo ou de fora)
CREATE TABLE credenciados (usuario_id uuid PRIMARY KEY, nivel nivel_acesso);
CREATE OR REPLACE FUNCTION nivel_efetivo(p_usuario uuid, p_modulo_chave text) RETURNS nivel_acesso LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN NOT coalesce((SELECT ativo FROM usuarios WHERE id = p_usuario), false) THEN 'sem_acesso' ELSE coalesce((SELECT nivel FROM credenciados WHERE usuario_id = p_usuario),
    (SELECT p.nivel FROM usuarios u JOIN perfil_permissoes_padrao p ON p.perfil = u.perfil JOIN modulos m ON m.id = p.modulo_id WHERE u.id = p_usuario AND m.chave = p_modulo_chave), CASE WHEN (SELECT perfil FROM usuarios WHERE id = p_usuario) IN ('brigadista', 'pesquisador_externo') THEN 'sem_acesso'::nivel_acesso ELSE 'visualizar' END) END $$;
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
