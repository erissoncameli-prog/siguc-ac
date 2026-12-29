-- O que o Patrimônio usa além do que o Painel de Tarefas já montou.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE FUNCTION touch_atualizado_em() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.atualizado_em := now(); RETURN NEW; END $$;
CREATE TABLE trilha (tabela text, op text, antes jsonb, depois jsonb);
CREATE FUNCTION trilha_auditoria_registrar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN
  INSERT INTO trilha VALUES (TG_TABLE_NAME, TG_OP, CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END, to_jsonb(NEW)); RETURN NULL; END $$;
CREATE TABLE modulo_unidades (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), modulo_id uuid, unidade_org_id uuid, nivel_concedido nivel_acesso, UNIQUE (modulo_id, unidade_org_id));
-- senha digitada agora há pouco: o teste liga e desliga
CREATE FUNCTION agua_reauth_valida(p_minutos int DEFAULT 480) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('t.senha', true), '') = 'ok' AND p_minutos = 5 $$;
-- credenciamento por módulo, como em produção: vence o padrão do perfil
CREATE TABLE cred (usuario_id uuid, modulo text, nivel nivel_acesso, PRIMARY KEY (usuario_id, modulo));
CREATE OR REPLACE FUNCTION nivel_efetivo(p_usuario uuid, p_modulo_chave text) RETURNS nivel_acesso LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN NOT coalesce((SELECT ativo FROM usuarios WHERE id = p_usuario), false) THEN 'sem_acesso' ELSE coalesce((SELECT nivel FROM cred WHERE usuario_id = p_usuario AND modulo = p_modulo_chave),
    (SELECT p.nivel FROM usuarios u JOIN perfil_permissoes_padrao p ON p.perfil = u.perfil JOIN modulos m ON m.id = p.modulo_id WHERE u.id = p_usuario AND m.chave = p_modulo_chave), 'sem_acesso') END $$;
