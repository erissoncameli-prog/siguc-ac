-- 397: conta sem linha ativa em usuarios dá perfil NULL, e "NULL NOT IN (...)" não barra. Duas funções das Brigadas.
-- Troca pontual no corpo que está em produção (aborta se o trecho não aparecer exatamente uma vez).
DO $$
DECLARE f regprocedure; d text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.zerar_registros_campo()'::regprocedure,
                           'public.confirmar_fauna_especie(uuid,uuid,text,text)'::regprocedure] LOOP
    d := pg_get_functiondef(f);
    IF (length(d) - length(replace(d, 'IF v_perfil NOT IN (', ''))) / length('IF v_perfil NOT IN (') <> 1 THEN
      RAISE EXCEPTION 'trecho não encontrado em %', f;
    END IF;
    EXECUTE replace(d, 'IF v_perfil NOT IN (', 'IF v_perfil IS NULL OR v_perfil NOT IN (');
  END LOOP;
END $$;

-- Carga única das fotos do Fundo Amazônia: já vencida pela data, agora fechada de vez.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'fa_evidencias_carga_tmp') THEN
    ALTER POLICY fa_evidencias_carga_tmp ON storage.objects WITH CHECK (false);
  END IF;
END $$;
