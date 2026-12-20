-- 374b — a visita ao projeto é gravada com a hora do relógio (clock_timestamp), como o histórico
-- (projeto_eventos.criado_em). Com now() (hora do início da transação), alteração feita na mesma
-- transação ficava "depois" da visita e contava como novidade. Achado pelo teste 20_acompanhamento.sql.
CREATE OR REPLACE FUNCTION public.projeto_marcar_visto(p_projeto uuid)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antes timestamptz;
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  SELECT visto_em INTO v_antes FROM projeto_visitas WHERE projeto_id = p_projeto AND usuario_id = auth.uid();
  INSERT INTO projeto_visitas (projeto_id, usuario_id, visto_em) VALUES (p_projeto, auth.uid(), clock_timestamp())
  ON CONFLICT (projeto_id, usuario_id) DO UPDATE SET visto_em = clock_timestamp();
  UPDATE notificacoes SET status = 'visualizada'
   WHERE destinatario_id = auth.uid() AND projeto_id = p_projeto
     AND meta->>'subtipo' LIKE 'projeto\_%' AND status IN ('gerada','enviada');
  RETURN v_antes;
END $$;
REVOKE ALL ON FUNCTION public.projeto_marcar_visto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projeto_marcar_visto(uuid) TO authenticated, service_role;
