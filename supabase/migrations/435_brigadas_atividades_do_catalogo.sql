-- 435 · Brigadas: o registro de campo aceita toda atividade cadastrada (27/12/2026)
--
-- A 054 criou o catálogo `atividades_campo_catalogo` ("slug = valor salvo em registros_campo.atividade"), mas a coluna continuou presa ao tipo
-- `atividade_campo`, de oito valores. O app oferecia "Fiscalização" e "Avaliação de dano", e a mesa deixa criar atividade nova; o banco recusava
-- o registro, que ficava parado na fila do celular (o app tenta de novo, então nada se perdeu).
--
-- O tipo passa a acompanhar o catálogo: quem cadastra a atividade na mesa já a libera. Trocar a coluna para texto exigiria apagar e refazer a
-- `vw_registros_validacao`. Valor de tipo não sai: registro feito com atividade desativada depois continua entrando.

CREATE OR REPLACE FUNCTION public.trg_ativ_cat_liberar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF octet_length(NEW.slug) > 63 THEN
    RAISE EXCEPTION 'O código da atividade pode ter até 63 letras.' USING ERRCODE = '22001';
  END IF;
  EXECUTE format('ALTER TYPE public.atividade_campo ADD VALUE IF NOT EXISTS %L', NEW.slug);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trg_ativ_cat_liberar() FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.trg_ativ_cat_liberar() IS 'Libera em registros_campo.atividade o código da atividade cadastrada (435).';

CREATE OR REPLACE TRIGGER trg_ativ_cat_liberar
  BEFORE INSERT OR UPDATE OF slug ON public.atividades_campo_catalogo
  FOR EACH ROW EXECUTE FUNCTION public.trg_ativ_cat_liberar();

-- As que já estão no catálogo.
DO $$
DECLARE v text;
BEGIN
  FOR v IN SELECT slug FROM atividades_campo_catalogo ORDER BY ordem LOOP
    EXECUTE format('ALTER TYPE public.atividade_campo ADD VALUE IF NOT EXISTS %L', v);
  END LOOP;
END $$;
