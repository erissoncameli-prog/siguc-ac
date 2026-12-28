-- Mínimo do banco do Sigabio para testar a migration 447 num Postgres local e descartável.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
-- como em produção: tabela e função novas nascem abertas ao visitante; a migration é que fecha
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
CREATE TYPE perfil_usuario AS ENUM ('super_admin','gestor','tecnico','financeiro','visualizador','brigadista','biologo','secretario','diretor','chefe_departamento','gestor_uc','assistente_admin','pesquisador_externo','validador_brigada','validador_fauna');
CREATE TYPE nivel_acesso AS ENUM ('sem_acesso','visualizar','editar');
CREATE TABLE usuarios (id uuid PRIMARY KEY, nome_completo text, perfil perfil_usuario, ativo boolean DEFAULT true);
CREATE TABLE unidades_organizacionais (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sigla text, nome text, tipo text, ativo boolean DEFAULT true, pai_id uuid);
CREATE TABLE modulos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), chave text UNIQUE, nome text, grupo text, icone text, rota text, ordem int, ativo boolean DEFAULT true);
CREATE TABLE perfil_permissoes_padrao (perfil perfil_usuario, modulo_id uuid REFERENCES modulos(id), nivel nivel_acesso, PRIMARY KEY (perfil, modulo_id));
CREATE FUNCTION nivel_efetivo(p_usuario uuid, p_modulo_chave text) RETURNS nivel_acesso LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT p.nivel FROM usuarios u JOIN perfil_permissoes_padrao p ON p.perfil = u.perfil JOIN modulos m ON m.id = p.modulo_id WHERE u.id = p_usuario AND u.ativo AND m.chave = p_modulo_chave), 'sem_acesso') $$;
CREATE FUNCTION pode_ver(p_modulo_chave text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT nivel_efetivo(auth.uid(), p_modulo_chave) IN ('visualizar','editar') $$;
CREATE FUNCTION pode_editar(p_modulo_chave text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT nivel_efetivo(auth.uid(), p_modulo_chave) = 'editar' $$;
CREATE FUNCTION is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.perfil = 'super_admin' AND u.ativo) $$;
CREATE TYPE tipo_notificacao AS ENUM ('sistema'); CREATE TYPE status_notificacao AS ENUM ('gerada','enviada','lida','resolvida');
CREATE TABLE notificacoes (id uuid DEFAULT gen_random_uuid(), tipo tipo_notificacao, status status_notificacao DEFAULT 'gerada', titulo text NOT NULL, mensagem text NOT NULL, destinatario_id uuid REFERENCES usuarios(id), remetente_id uuid REFERENCES usuarios(id),
  uc_id uuid, projeto_id uuid, alerta_id uuid, ocorrencia_id uuid, meta jsonb DEFAULT '{}', criado_em timestamptz DEFAULT now());
-- cópia da de produção em 28/12/2026 (401b)
CREATE FUNCTION public.sino_resumo(p_limite integer DEFAULT 30) RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public' AS $function$
  WITH minhas AS (
    SELECT n.*, (n.status IN ('gerada', 'enviada')) AS nao_lida
      FROM notificacoes n
     WHERE n.destinatario_id = auth.uid()
       AND n.criado_em >= now() - interval '30 days'
  )
  SELECT jsonb_build_object(
    'dias', 30,
    'nao_lidas', (SELECT count(*) FROM minhas WHERE nao_lida),
    'itens', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', m.id, 'tipo', m.tipo, 'status', m.status, 'nao_lida', m.nao_lida,
               'titulo', m.titulo, 'mensagem', left(m.mensagem, 280),
               'criado_em', m.criado_em, 'uc_id', m.uc_id, 'projeto_id', m.projeto_id,
               'alerta_id', m.alerta_id, 'ocorrencia_id', m.ocorrencia_id,
               'subtipo', m.meta->>'subtipo', 'para', m.meta->>'para',
               'viagem_id', m.meta->>'viagem_id', 'ninho_id', m.meta->>'ninho_id',
               'demanda_id', m.meta->>'demanda_id', 'pesquisa_id', m.meta->>'pesquisa_id')
             ORDER BY m.nao_lida DESC, m.criado_em DESC)
        FROM (SELECT * FROM minhas
               ORDER BY nao_lida DESC, criado_em DESC
               LIMIT greatest(1, least(coalesce(p_limite, 30), 100))) m
    ), '[]'::jsonb)
  );
$function$;
CREATE TYPE lgpd_base_legal AS ENUM ('politica_publica','obrigacao_legal','execucao_contrato','exercicio_direitos','consentimento');
CREATE TYPE lgpd_origem_dado AS ENUM ('coleta_direta','coleta_terceiro','api_externa','geracao_automatica');
CREATE TABLE lgpd_tratamentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo text NOT NULL UNIQUE, nome text NOT NULL, modulo text, finalidade text NOT NULL, base_legal lgpd_base_legal NOT NULL, base_legal_detalhe text NOT NULL,
  categorias_titulares text[] NOT NULL DEFAULT '{}', categorias_dados text[] NOT NULL DEFAULT '{}', dado_sensivel boolean NOT NULL DEFAULT false, dado_de_menor boolean NOT NULL DEFAULT false, origem lgpd_origem_dado NOT NULL, origem_detalhe text,
  tabelas text[] NOT NULL DEFAULT '{}', retencao_meses int, retencao_criterio text NOT NULL, compartilhamento text, transferencia_internacional boolean NOT NULL DEFAULT false, alto_risco boolean NOT NULL DEFAULT false, observacoes text, ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(), atualizado_em timestamptz NOT NULL DEFAULT now());

-- pessoas: 1 gestora que cria · 2 técnico convidado · 3 super_admin · 4 gestor de fora · 5 brigadista · 6 visualizador · 7 conta desativada · 8 a 13 técnicos
INSERT INTO usuarios SELECT ('00000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'Pessoa ' || i,
  (ARRAY['gestor','tecnico','super_admin','gestor','brigadista','visualizador','gestor','tecnico','tecnico','tecnico','tecnico','tecnico','tecnico'])[i]::perfil_usuario, i <> 7 FROM generate_series(1, 13) i;
INSERT INTO unidades_organizacionais (sigla, nome, tipo, ativo) VALUES ('SECRETARIA', 'Gabinete', 'secretaria', true), ('DIMA', 'Diretoria de Meio Ambiente', 'diretoria', true), ('DEUC', 'Departamento de UCs', 'departamento', true),
  ('DEBIO', 'Departamento de Biodiversidade', 'departamento', true), ('DERHQA', 'Departamento de Recursos Hídricos', 'departamento', true), ('DIVBIO', 'Divisão', 'divisao', true), ('VELHO', 'Extinto', 'departamento', false), ('UC-001', 'Chandless', 'setor', true);
