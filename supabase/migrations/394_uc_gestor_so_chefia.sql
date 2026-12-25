-- 394 · Gestor(a) da UC editado em Unidades: só a chefia troca
-- unidades_conservacao.gestor_id decide quem vê as demandas ao IMAC da UC (389) e quem recebe o aviso de CAR novo (379).
-- A policy uc_admin_all deixa todo perfil com 'editar' em Unidades gravar a linha inteira: sem esta trava, um gestor
-- poderia se pôr como gestor de qualquer UC. Trocar o gestor = imac_chefia() (secretário, diretor, chefe do DEUC, super_admin).
-- Rotina do servidor (sem usuário) passa. Os outros campos da UC seguem como estavam.
CREATE OR REPLACE FUNCTION public.uc_gestor_so_chefia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.gestor_id IS NOT DISTINCT FROM OLD.gestor_id THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' AND NEW.gestor_id IS NULL THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND NOT imac_chefia(auth.uid()) THEN
    RAISE EXCEPTION 'Só a chefia (secretário, diretor ou chefe do DEUC) pode trocar o gestor da UC.' USING ERRCODE = '42501';
  END IF;
  IF NEW.gestor_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id = NEW.gestor_id AND ativo) THEN
    RAISE EXCEPTION 'O gestor da UC precisa ser um usuário ativo.' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.uc_gestor_so_chefia() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_uc_gestor_so_chefia
  BEFORE INSERT OR UPDATE OF gestor_id ON public.unidades_conservacao
  FOR EACH ROW EXECUTE FUNCTION public.uc_gestor_so_chefia();
