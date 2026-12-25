-- Demandas ao IMAC por UC (migration 389): gestor vê só as das suas UCs; secretário, diretor e chefe do DEUC veem todas.
-- Roda em PRODUÇÃO numa transação que termina com RAISE — nada fica gravado. Usa os cargos reais do organograma.
DO $$
DECLARE v_sec uuid; v_dir uuid; v_chefe uuid; v_gest uuid; v_uc_gest uuid; v_uc_outra uuid; v_d1 uuid; v_d2 uuid; v_n int; v_j jsonb;
BEGIN
  SELECT o.usuario_id INTO v_sec FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id WHERE c.nivel = 'secretario' AND (o.data_fim IS NULL OR o.data_fim >= current_date) LIMIT 1;
  SELECT o.usuario_id INTO v_dir FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id WHERE c.nivel = 'diretor' AND (o.data_fim IS NULL OR o.data_fim >= current_date) LIMIT 1;
  SELECT o.usuario_id INTO v_chefe FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id WHERE c.nivel = 'chefe_deuc' AND (o.data_fim IS NULL OR o.data_fim >= current_date) LIMIT 1;
  -- um gestor de UC que não é chefia, e uma UC que ele NÃO gere
  SELECT uc.gestor_id, uc.id INTO v_gest, v_uc_gest FROM unidades_conservacao uc JOIN usuarios u ON u.id = uc.gestor_id
   WHERE u.perfil <> 'super_admin' AND uc.gestor_id <> v_chefe AND u.ativo ORDER BY uc.nome LIMIT 1;
  SELECT id INTO v_uc_outra FROM unidades_conservacao WHERE gestor_id IS DISTINCT FROM v_gest ORDER BY nome LIMIT 1;
  IF v_gest IS NULL OR v_uc_outra IS NULL THEN RAISE EXCEPTION 'falhou 0: sem dados'; END IF;

  -- 1. quem vê tudo
  IF NOT imac_ve_tudo(v_sec) OR NOT imac_ve_tudo(v_dir) OR NOT imac_ve_tudo(v_chefe) THEN RAISE EXCEPTION 'falhou 1: chefia sem visão geral'; END IF;
  IF imac_ve_tudo(v_gest) THEN RAISE EXCEPTION 'falhou 1: gestor com visão geral'; END IF;

  -- 2. a chefia cria uma demanda na UC do gestor e outra numa UC que ele não gere
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  v_d1 := imac_demanda_salvar(jsonb_build_object('assunto','outro','tipo_documento','oficio','titulo','Teste UC do gestor','uc_id', v_uc_gest, 'responsavel_id', v_chefe));
  v_d2 := imac_demanda_salvar(jsonb_build_object('assunto','outro','tipo_documento','oficio','titulo','Teste outra UC','uc_id', v_uc_outra, 'responsavel_id', v_chefe));
  SELECT count(*) INTO v_n FROM imac_demandas WHERE id IN (v_d1, v_d2);
  IF v_n <> 2 THEN RAISE EXCEPTION 'falhou 2: chefe vê %', v_n; END IF;

  -- 3. o gestor vê só a da sua UC (tabela, view, linha do tempo e ficha)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_gest, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_n FROM imac_demandas WHERE id IN (v_d1, v_d2);
  IF v_n <> 1 OR NOT EXISTS (SELECT 1 FROM vw_imac_demandas WHERE id = v_d1) THEN RAISE EXCEPTION 'falhou 3: gestor vê %', v_n; END IF;
  IF EXISTS (SELECT 1 FROM imac_demanda_eventos WHERE demanda_id = v_d2) THEN RAISE EXCEPTION 'falhou 3: eventos de outra UC'; END IF;
  IF imac_demanda_detalhe(v_d2) IS NOT NULL THEN RAISE EXCEPTION 'falhou 3: ficha de outra UC'; END IF;
  IF imac_demanda_detalhe(v_d1) IS NULL THEN RAISE EXCEPTION 'falhou 3: ficha da própria UC'; END IF;

  -- 4. não age nem registra em UC alheia
  BEGIN
    PERFORM imac_demanda_acao(v_d2, 'nota', '{"texto":"tentativa"}');
    RAISE EXCEPTION 'falhou 4a';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM imac_demanda_salvar(jsonb_build_object('assunto','outro','tipo_documento','oficio','titulo','Tentativa em UC alheia','uc_id', v_uc_outra));
    RAISE EXCEPTION 'falhou 4b';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;
  -- mas age na sua e cria sem UC (e vê o que criou)
  PERFORM imac_demanda_acao(v_d1, 'nota', '{"texto":"anotação do gestor"}');
  v_d2 := imac_demanda_salvar(jsonb_build_object('assunto','outro','tipo_documento','oficio','titulo','Sem UC, do gestor'));
  IF NOT EXISTS (SELECT 1 FROM imac_demandas WHERE id = v_d2) THEN RAISE EXCEPTION 'falhou 4c'; END IF;

  -- 5. secretário e diretor veem tudo, inclusive o que o gestor criou sem UC
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sec, 'role', 'authenticated')::text, true);
  IF NOT EXISTS (SELECT 1 FROM imac_demandas WHERE id = v_d2) THEN RAISE EXCEPTION 'falhou 5a'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_dir, 'role', 'authenticated')::text, true);
  IF NOT EXISTS (SELECT 1 FROM imac_demandas WHERE id = v_d2) THEN RAISE EXCEPTION 'falhou 5b'; END IF;

  -- 6. dossiês do CAR na UC seguem a mesma regra
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_gest, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_n FROM car_solicitacoes_imac s
   WHERE NOT imac_gere_uc(s.uc_id, v_gest) AND s.emitido_por IS DISTINCT FROM v_gest;
  IF v_n <> 0 THEN RAISE EXCEPTION 'falhou 6: gestor vê % dossiê(s) de outra UC', v_n; END IF;

  PERFORM set_config('role', 'postgres', true);
  IF has_function_privilege('anon', 'imac_ve_tudo(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 7: anon'; END IF;
  RAISE EXCEPTION 'TESTE OK — transação desfeita';
END $$;
