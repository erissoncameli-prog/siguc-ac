-- Gestor(a) da UC: só a chefia troca (migration 394). Produção, transação desfeita no fim (RAISE).
DO $$
DECLARE v_chefe uuid; v_gest uuid; v_uc uuid; v_novo uuid; n int;
BEGIN
  SELECT u.id INTO v_chefe FROM usuarios u WHERE u.ativo AND imac_chefia(u.id) AND nivel_efetivo(u.id,'unidades') = 'editar' LIMIT 1;
  SELECT u.id INTO v_gest FROM usuarios u WHERE u.ativo AND NOT imac_chefia(u.id) AND nivel_efetivo(u.id,'unidades') = 'editar' LIMIT 1;
  SELECT id INTO v_uc FROM unidades_conservacao WHERE gestor_id IS NOT NULL AND gestor_id <> v_gest LIMIT 1;
  SELECT id INTO v_novo FROM usuarios WHERE ativo AND id NOT IN (v_gest, v_chefe) LIMIT 1;
  IF v_chefe IS NULL OR v_gest IS NULL OR v_uc IS NULL THEN RAISE EXCEPTION 'falhou 0: sem pessoas para o teste'; END IF;
  PERFORM set_config('role', 'authenticated', true);

  -- 1. gestor que não é chefia: não troca o gestor, mas edita o resto da UC
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_gest, 'role', 'authenticated')::text, true);
  BEGIN UPDATE unidades_conservacao SET gestor_id = v_gest WHERE id = v_uc; RAISE EXCEPTION 'falhou 1a';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE unidades_conservacao SET observacoes = 'teste' WHERE id = v_uc; GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'falhou 1b'; END IF;

  -- 2. chefia troca e limpa
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  UPDATE unidades_conservacao SET gestor_id = v_novo WHERE id = v_uc; GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'falhou 2a'; END IF;
  UPDATE unidades_conservacao SET gestor_id = NULL WHERE id = v_uc;

  -- 3. rotina do servidor passa; conta desativada é recusada
  PERFORM set_config('role', 'postgres', true); PERFORM set_config('request.jwt.claims', '', true);
  UPDATE unidades_conservacao SET gestor_id = v_novo WHERE id = v_uc;
  UPDATE usuarios SET ativo = false WHERE id = v_gest;
  BEGIN UPDATE unidades_conservacao SET gestor_id = v_gest WHERE id = v_uc; RAISE EXCEPTION 'falhou 3';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  RAISE EXCEPTION 'PASSOU (nada gravado)';
END $$;
