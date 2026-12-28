-- 438: o menu Sistema inteiro é só do Super Admin (decisão do dono, 28/12/2026): Usuários, Histórico de acessos, Estrutura Organizacional,
-- Configurações e Saúde do Sistema. A tela esconde; quem decide é o banco. Continuam como estavam: a leitura de nome, cargo e setor (outras telas
-- dependem dela), a própria pessoa no próprio cadastro e a foto trocada pelos cadastros de campo (admin_atualizar_foto_usuario).
-- Teste: supabase/tests/usuarios/20_menu_sistema.sql.

-- Usuários
ALTER POLICY usuarios_admin_update ON public.usuarios USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Na própria conta, ninguém além do Super Admin mexe em situação, UC e e-mail (o Gestor podia enquanto editava as contas dos outros)
CREATE OR REPLACE FUNCTION public.usuarios_travar_campos_sensiveis()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR is_super_admin() THEN RETURN NEW; END IF;
  IF NEW.perfil IS DISTINCT FROM OLD.perfil THEN
    RAISE EXCEPTION 'Só o Super Admin muda o perfil de uma pessoa.' USING ERRCODE = '42501';
  END IF;
  IF NEW.id = auth.uid() THEN
    NEW.ativo := OLD.ativo;
    NEW.uc_id := OLD.uc_id;
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END;
$function$;

-- Histórico de acessos (cada pessoa segue vendo o próprio: auditoria_self_select)
ALTER POLICY auditoria_admin_select ON public.auditoria_acessos USING (is_super_admin());

-- Estrutura Organizacional: quem chefia, substituições e lotação
ALTER POLICY ocupacoes_gestor_insert ON public.cargo_ocupacoes WITH CHECK (is_super_admin());
ALTER POLICY ocupacoes_gestor_update ON public.cargo_ocupacoes USING (is_super_admin()) WITH CHECK (is_super_admin());
ALTER POLICY ocupacoes_gestor_insert ON public.cargo_ocupacoes RENAME TO ocupacoes_insert;
ALTER POLICY ocupacoes_gestor_update ON public.cargo_ocupacoes RENAME TO ocupacoes_update;
ALTER POLICY delegacoes_gestor_insert ON public.delegacoes_temporarias WITH CHECK (is_super_admin());
ALTER POLICY delegacoes_gestor_update ON public.delegacoes_temporarias USING (is_super_admin()) WITH CHECK (is_super_admin());
ALTER POLICY delegacoes_gestor_insert ON public.delegacoes_temporarias RENAME TO delegacoes_insert;
ALTER POLICY delegacoes_gestor_update ON public.delegacoes_temporarias RENAME TO delegacoes_update;
ALTER POLICY lotacoes_write ON public.usuario_lotacoes USING (is_super_admin()) WITH CHECK (is_super_admin());
ALTER POLICY lotacoes_select ON public.usuario_lotacoes USING (usuario_id = auth.uid() OR is_super_admin());

-- O catálogo de permissões passa a dizer a mesma coisa
UPDATE public.perfil_permissoes_padrao p SET nivel = 'sem_acesso'
  FROM public.modulos m
 WHERE m.id = p.modulo_id AND m.chave IN ('usuarios', 'estrutura-organizacional') AND p.perfil <> 'super_admin' AND p.nivel <> 'sem_acesso';
UPDATE public.grupo_permissoes_padrao SET nivel = 'sem_acesso' WHERE grupo = 'Administração' AND perfil <> 'super_admin' AND nivel <> 'sem_acesso';
