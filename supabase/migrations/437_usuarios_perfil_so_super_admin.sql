-- 437: só o Super Admin cadastra usuário e muda o perfil de alguém (decisão do dono, 28/12/2026).
-- A tela esconde o botão e trava o campo; quem decide é o banco. Rotina do servidor (sem pessoa logada) segue sem trava: é por ela que
-- nascem o acesso do brigadista e o do motorista. Teste: supabase/tests/usuarios/10_perfil.sql.
ALTER POLICY usuarios_admin_insert ON public.usuarios WITH CHECK (is_super_admin());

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
  -- Na própria conta, só o Gestor ativo mexe nestes campos (ele já os muda nas contas dos outros)
  IF NEW.id = auth.uid() AND NOT (OLD.perfil = 'gestor' AND OLD.ativo) THEN
    NEW.ativo := OLD.ativo;
    NEW.uc_id := OLD.uc_id;
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END;
$function$;
