-- Acompanhante das demandas ao IMAC (migration 390): a chefia designa técnicos do DEUC que passam a ver e agir
-- em todas as demandas. Roda em PRODUÇÃO numa transação que termina com RAISE — nada fica gravado.
-- (A troca de usuário fica FORA dos blocos BEGIN…EXCEPTION: o erro desfaria o set_config.)
DO $$
DECLARE v_chefe uuid; v_tec uuid; v_fora uuid; v_gest uuid; v_uc uuid; v_d uuid; v_a uuid; v_n int; v_j jsonb;
BEGIN
  SELECT o.usuario_id INTO v_chefe FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id
   WHERE c.nivel = 'chefe_deuc' AND (o.data_fim IS NULL OR o.data_fim >= current_date) LIMIT 1;
  -- técnico do DEUC: lotado, sem UC, sem cargo de chefia
  SELECT u.id INTO v_tec FROM usuarios u
   WHERE u.ativo AND _imac_no_deuc(u.id) AND NOT imac_chefia(u.id)
     AND NOT EXISTS (SELECT 1 FROM unidades_conservacao c WHERE c.gestor_id = u.id) ORDER BY u.id LIMIT 1;
  -- servidor ativo fora do DEUC
  SELECT u.id INTO v_fora FROM usuarios u WHERE u.ativo AND NOT _imac_no_deuc(u.id) AND NOT imac_chefia(u.id) ORDER BY u.id LIMIT 1;
  -- gestor de UC que não é chefia (não pode designar)
  SELECT uc.gestor_id, uc.id INTO v_gest, v_uc FROM unidades_conservacao uc JOIN usuarios u ON u.id = uc.gestor_id
   WHERE u.ativo AND NOT imac_chefia(u.id) ORDER BY uc.nome LIMIT 1;
  IF v_chefe IS NULL OR v_tec IS NULL OR v_fora IS NULL OR v_gest IS NULL THEN RAISE EXCEPTION 'falhou 0: sem dados'; END IF;

  -- 1. antes da designação o técnico não vê tudo
  IF imac_ve_tudo(v_tec) OR imac_acompanha(v_tec) THEN RAISE EXCEPTION 'falhou 1'; END IF;

  -- 2. a chefia cria uma demanda numa UC; o técnico não a vê
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  v_d := imac_demanda_salvar(jsonb_build_object('assunto','outro','tipo_documento','oficio','titulo','Teste acompanhante','uc_id', v_uc, 'responsavel_id', v_chefe));
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_tec, 'role', 'authenticated')::text, true);
  IF EXISTS (SELECT 1 FROM imac_demandas WHERE id = v_d) THEN RAISE EXCEPTION 'falhou 2: técnico vê antes de designado'; END IF;

  -- 3. quem não é chefia não designa nem lista
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_gest, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM imac_acompanhante_salvar(v_tec, 'tentativa de designar sem ser chefia');
    RAISE EXCEPTION 'falhou 3a';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM imac_acompanhantes_lista();
    RAISE EXCEPTION 'falhou 3b';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- 4. a chefia lista e designa; recusa quem está fora do DEUC, motivo curto e prazo no passado
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  v_j := imac_acompanhantes_lista();
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_j) e WHERE e->>'usuario_id' = v_tec::text) THEN RAISE EXCEPTION 'falhou 4a: técnico fora da lista'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_j) e WHERE e->>'usuario_id' = v_fora::text) THEN RAISE EXCEPTION 'falhou 4b: servidor de fora na lista'; END IF;
  BEGIN PERFORM imac_acompanhante_salvar(v_fora, 'servidor de outro departamento'); RAISE EXCEPTION 'falhou 4c';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;
  BEGIN PERFORM imac_acompanhante_salvar(v_tec, 'curto'); RAISE EXCEPTION 'falhou 4d';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;
  BEGIN PERFORM imac_acompanhante_salvar(v_tec, 'prazo no passado não vale', current_date - 10); RAISE EXCEPTION 'falhou 4e';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;
  BEGIN PERFORM imac_acompanhante_salvar(v_chefe, 'a própria chefia já vê tudo'); RAISE EXCEPTION 'falhou 4f';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;
  v_a := imac_acompanhante_salvar(v_tec, 'Técnico do DEUC que acompanha os ofícios ao IMAC', current_date + 30);
  IF NOT EXISTS (SELECT 1 FROM notificacoes WHERE destinatario_id = v_tec AND meta->>'ref' = 'imac_acomp:' || v_a) THEN RAISE EXCEPTION 'falhou 4g: sem aviso'; END IF;
  -- designar de novo atualiza a mesma linha
  IF imac_acompanhante_salvar(v_tec, 'Técnico do DEUC — sem prazo agora') <> v_a THEN RAISE EXCEPTION 'falhou 4h'; END IF;

  -- 5. o técnico agora vê e age na demanda, mas não designa ninguém
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_tec, 'role', 'authenticated')::text, true);
  IF NOT imac_ve_tudo() OR NOT EXISTS (SELECT 1 FROM imac_demandas WHERE id = v_d) THEN RAISE EXCEPTION 'falhou 5a'; END IF;
  IF imac_demanda_detalhe(v_d) IS NULL THEN RAISE EXCEPTION 'falhou 5b'; END IF;
  PERFORM imac_demanda_acao(v_d, 'nota', '{"texto":"anotação do técnico"}');
  v_j := imac_minha_visao();
  IF (v_j->>'acompanha')::boolean IS NOT TRUE OR (v_j->>'chefia')::boolean THEN RAISE EXCEPTION 'falhou 5c: %', v_j; END IF;
  SELECT count(*) INTO v_n FROM imac_acompanhantes;
  IF v_n <> 1 THEN RAISE EXCEPTION 'falhou 5d: técnico lê % designações', v_n; END IF;
  BEGIN PERFORM imac_acompanhante_salvar(v_tec, 'repassar para si mesmo'); RAISE EXCEPTION 'falhou 5e';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- 6. prazo vencido corta o acesso
  PERFORM set_config('role', 'postgres', true);
  UPDATE imac_acompanhantes SET valido_ate = current_date - 1 WHERE id = v_a;
  IF imac_acompanha(v_tec) THEN RAISE EXCEPTION 'falhou 6: prazo vencido ainda vale'; END IF;
  UPDATE imac_acompanhantes SET valido_ate = NULL WHERE id = v_a;

  -- 7. revogar (com motivo) corta o acesso e a linha fica
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  BEGIN PERFORM imac_acompanhante_revogar(v_a, 'curto'); RAISE EXCEPTION 'falhou 7a';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;
  PERFORM imac_acompanhante_revogar(v_a, 'Mudou de função dentro do departamento');
  IF imac_acompanha(v_tec) THEN RAISE EXCEPTION 'falhou 7b'; END IF;
  IF NOT EXISTS (SELECT 1 FROM imac_acompanhantes WHERE id = v_a AND NOT ativo AND revogado_motivo IS NOT NULL) THEN RAISE EXCEPTION 'falhou 7c'; END IF;

  -- 8. nada exposto a anon
  PERFORM set_config('role', 'postgres', true);
  IF has_function_privilege('anon', 'imac_acompanhante_salvar(uuid,text,date)', 'EXECUTE')
     OR has_function_privilege('anon', 'imac_acompanhantes_lista()', 'EXECUTE')
     OR has_function_privilege('authenticated', '_imac_no_deuc(uuid)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'imac_acompanhantes', 'INSERT')
     OR has_table_privilege('anon', 'imac_acompanhantes', 'SELECT') THEN RAISE EXCEPTION 'falhou 8'; END IF;
  RAISE EXCEPTION 'TESTE OK — transação desfeita';
END $$;
