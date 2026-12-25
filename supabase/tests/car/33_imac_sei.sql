-- Registro no SEI das demandas ao IMAC (migration 393). Produção, transação desfeita no fim.
DO $$
DECLARE v_chefe uuid; v_gest uuid; v_uc uuid; v_uc_outra uuid; v_d uuid; v_d2 uuid; r record;
BEGIN
  SELECT o.usuario_id INTO v_chefe FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id
   WHERE c.nivel = 'chefe_deuc' AND (o.data_fim IS NULL OR o.data_fim >= current_date) LIMIT 1;
  SELECT uc.gestor_id, uc.id INTO v_gest, v_uc FROM unidades_conservacao uc JOIN usuarios u ON u.id = uc.gestor_id
   WHERE u.ativo AND NOT imac_chefia(u.id) ORDER BY uc.nome LIMIT 1;
  SELECT id INTO v_uc_outra FROM unidades_conservacao WHERE gestor_id IS DISTINCT FROM v_gest ORDER BY nome LIMIT 1;
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  v_d  := imac_demanda_salvar(jsonb_build_object('assunto','outro','tipo_documento','oficio','titulo','Teste SEI','uc_id', v_uc));
  v_d2 := imac_demanda_salvar(jsonb_build_object('assunto','outro','tipo_documento','oficio','titulo','Teste SEI outra','uc_id', v_uc_outra));

  -- 1. formato: processo e documento recusados quando fora do padrão
  BEGIN PERFORM imac_demanda_sei(v_d, 'abc', NULL); RAISE EXCEPTION 'falhou 1a';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;
  BEGIN PERFORM imac_demanda_sei(v_d, NULL, '12a45'); RAISE EXCEPTION 'falhou 1b';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;

  -- 2. registrar (com espaço e ponto que somem) grava, carimba e vira evento
  PERFORM imac_demanda_sei(v_d, ' 0820.013140.00049/2026-46 ', '10.094.128');
  SELECT * INTO r FROM vw_imac_demandas WHERE id = v_d;
  IF r.sei_processo <> '0820.013140.00049/2026-46' OR r.sei_documento <> '10094128' OR r.sei_registrado_em IS NULL THEN
    RAISE EXCEPTION 'falhou 2a: % %', r.sei_processo, r.sei_documento; END IF;
  IF NOT EXISTS (SELECT 1 FROM imac_demanda_eventos WHERE demanda_id = v_d AND descricao LIKE 'Registrada no SEI%') THEN RAISE EXCEPTION 'falhou 2b'; END IF;
  -- formato federal também passa
  PERFORM imac_demanda_sei(v_d, '00000.000000/2026-00', '10094128');
  IF NOT EXISTS (SELECT 1 FROM imac_demanda_eventos WHERE demanda_id = v_d AND descricao LIKE 'Registro no SEI corrigido%') THEN RAISE EXCEPTION 'falhou 2c'; END IF;

  -- 3. o gestor de outra UC não registra na demanda alheia
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_gest, 'role', 'authenticated')::text, true);
  BEGIN PERFORM imac_demanda_sei(v_d2, '0000.000000/2026-00', NULL); RAISE EXCEPTION 'falhou 3';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;

  -- 4. limpar apaga o carimbo
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  PERFORM imac_demanda_sei(v_d, '', '');
  SELECT * INTO r FROM imac_demandas WHERE id = v_d;
  IF r.sei_processo IS NOT NULL OR r.sei_registrado_em IS NOT NULL THEN RAISE EXCEPTION 'falhou 4'; END IF;

  PERFORM set_config('role', 'postgres', true);
  IF has_function_privilege('anon', 'imac_demanda_sei(uuid,text,text)', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 5'; END IF;
  RAISE EXCEPTION 'TESTE OK — transação desfeita';
END $$;
